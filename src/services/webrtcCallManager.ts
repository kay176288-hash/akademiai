import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import type { CallPeerDoc, CallSignalDoc, CampusUser } from '../types';
import { fetchEdgeTurnIceServers } from './edgeApi';
import { db } from './firebase';

function buildRtcConfig(dynamicIceServers?: RTCIceServer[] | null): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
  ];
  if (dynamicIceServers && dynamicIceServers.length > 0) {
    iceServers.push(...dynamicIceServers);
  }
  const turnUrl = import.meta.env.VITE_TURN_URL as string | undefined;
  const turnUser = import.meta.env.VITE_TURN_USERNAME as string | undefined;
  const turnPass = import.meta.env.VITE_TURN_CREDENTIAL as string | undefined;
  if (turnUrl && turnUrl.trim()) {
    iceServers.push({
      urls: turnUrl.split(',').map((u) => u.trim()).filter(Boolean),
      username: turnUser,
      credential: turnPass,
    });
  }
  return {
    iceServers,
    iceCandidatePoolSize: 6,
  };
}

const HEARTBEAT_INTERVAL_MS = 10_000;
const STALE_PEER_THRESHOLD_MS = 35_000; // Strictly > 30s Firestore rule threshold
const SIGNAL_MAX_AGE_MS = 35_000;

function tsToMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export interface IncomingCallReaction {
  id: string;
  emoji: string;
  senderName: string;
  fromUid: string;
}

export interface WebRtcCallCallbacks {
  onPeersChange: (peers: CallPeerDoc[]) => void;
  onRemoteStreamsChange: (streams: Record<string, MediaStream>) => void;
  onLocalStreamChange: (stream: MediaStream | null) => void;
  onLocalSpeakingChange: (speaking: boolean) => void;
  onReaction?: (reaction: IncomingCallReaction) => void;
  onError: (message: string) => void;
}

interface PeerEntry {
  pc: RTCPeerConnection;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  pendingIce: RTCIceCandidateInit[];
  remoteStream: MediaStream;
  disconnectTimer: number | null;
}

/**
 * Multi-peer WebRTC Voice / Video / Screen-Share call engine using Cloud Firestore
 * (`chats/{chatId}/callPeers` + `chats/{chatId}/callSignals`) with:
 * - Perfect Negotiation (polite/impolite rollback) for glare-free camera & screen toggles
 * - Per-peer ICE candidate buffering until remoteDescription is ready
 * - Persistent per-peer MediaStream accumulation + fresh snapshots on track unmute/end
 * - 10s heartbeat + stale ghost-peer pruning (>35s) + pagehide/beforeunload cleanup
 * - Live synced call emoji/sticker reactions via callPeers/{uid}.lastReaction
 */
export class WebRtcCallSession {
  private chatId: string;
  private me: CampusUser;
  private callbacks: WebRtcCallCallbacks;
  private sessionId: string;

  private localStream: MediaStream | null = null;
  private cameraTrack: MediaStreamTrack | null = null;
  private screenTrack: MediaStreamTrack | null = null;
  private audioTrack: MediaStreamTrack | null = null;

  private peerEntries = new Map<string, PeerEntry>();
  private peerSessions = new Map<string, string>();
  private peers: CallPeerDoc[] = [];

  private unsubPeers: Unsubscribe | null = null;
  private unsubSignals: Unsubscribe | null = null;
  private processedSignalIds = new Set<string>();
  private seenReactionIds = new Set<string>();
  private joinedAtClientMs = Date.now();

  private heartbeatTimer: number | null = null;
  private staleSweepTimer: number | null = null;
  private unloadHandler: (() => void) | null = null;

  private audioCtx: AudioContext | null = null;
  private speakingRaf: number | null = null;

  private micMuted = false;
  private cameraOn = false;
  private screenSharing = false;
  private destroyed = false;
  private rtcConfig: RTCConfiguration = buildRtcConfig();

  constructor(chatId: string, me: CampusUser, callbacks: WebRtcCallCallbacks) {
    this.chatId = chatId;
    this.me = me;
    this.callbacks = callbacks;
    this.sessionId = `${me.uid.slice(0, 8)}_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 6)}`;
  }

  private emitRemoteStreams(): void {
    const snapshot: Record<string, MediaStream> = {};
    for (const [uid, entry] of this.peerEntries.entries()) {
      const liveTracks = entry.remoteStream.getTracks().filter((t) => t.readyState === 'live');
      snapshot[uid] = new MediaStream(liveTracks);
    }
    this.callbacks.onRemoteStreamsChange(snapshot);
  }

  private isPeerStale(peer: CallPeerDoc, nowMs: number): boolean {
    if (peer.uid === this.me.uid) return false;
    const pingMs = tsToMillis(peer.lastPingAt);
    const joinedMs = tsToMillis(peer.joinedAt);
    const referenceMs = pingMs > 0 ? pingMs : joinedMs;
    if (referenceMs === 0) return false; // freshly written pending serverTimestamp
    return nowMs - referenceMs > STALE_PEER_THRESHOLD_MS;
  }

  private cleanupPeerEntry(remoteUid: string): void {
    const entry = this.peerEntries.get(remoteUid);
    if (!entry) return;
    if (entry.disconnectTimer) {
      window.clearTimeout(entry.disconnectTimer);
      entry.disconnectTimer = null;
    }
    try {
      entry.pc.onicecandidate = null;
      entry.pc.ontrack = null;
      entry.pc.onnegotiationneeded = null;
      entry.pc.oniceconnectionstatechange = null;
      entry.pc.onconnectionstatechange = null;
      entry.pc.close();
    } catch {
      // ignore close error
    }
    this.peerEntries.delete(remoteUid);
    this.peerSessions.delete(remoteUid);
    this.emitRemoteStreams();
  }

  private sweepStalePeers(): void {
    if (this.destroyed) return;
    const now = Date.now();
    const liveList: CallPeerDoc[] = [];

    for (const peer of this.peers) {
      if (this.isPeerStale(peer, now)) {
        this.cleanupPeerEntry(peer.uid);
        void deleteDoc(doc(db, 'chats', this.chatId, 'callPeers', peer.uid)).catch(() => {});
      } else {
        liveList.push(peer);
      }
    }

    if (liveList.length !== this.peers.length) {
      this.peers = liveList;
      this.callbacks.onPeersChange(liveList);
    }
  }

  async join(opts: { initialVideo: boolean; initialMuted: boolean }): Promise<void> {
    this.micMuted = opts.initialMuted;
    this.cameraOn = opts.initialVideo;
    this.joinedAtClientMs = Date.now();

    // Fetch short-lived Cloudflare Realtime TURN relay servers in parallel with local media capture
    const turnPromise = fetchEdgeTurnIceServers().then((servers) => {
      if (servers && servers.length > 0) {
        this.rtcConfig = buildRtcConfig(servers);
      }
    }).catch(() => {});

    const stream = new MediaStream();
    try {
      const audioOnly = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const track = audioOnly.getAudioTracks()[0];
      if (track) {
        track.enabled = !this.micMuted;
        this.audioTrack = track;
        stream.addTrack(track);
        this.startSpeakingDetector(audioOnly);
      }
    } catch {
      this.micMuted = true;
      this.callbacks.onError('Microphone unavailable — joined in listen-only mode.');
    }

    if (opts.initialVideo) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        });
        const vTrack = camStream.getVideoTracks()[0];
        if (vTrack) {
          this.cameraTrack = vTrack;
          stream.addTrack(vTrack);
          this.cameraOn = true;
        }
      } catch {
        this.cameraOn = false;
        this.callbacks.onError('Camera unavailable — continuing with voice only.');
      }
    }

    this.localStream = stream;
    this.callbacks.onLocalStreamChange(new MediaStream(stream.getTracks()));

    // Ensure Cloudflare Realtime TURN credentials are ready before opening any RTCPeerConnection
    await turnPromise;

    // Announce presence with sessionId + server heartbeat timestamp
    await setDoc(doc(db, 'chats', this.chatId, 'callPeers', this.me.uid), {
      uid: this.me.uid,
      name: this.me.name,
      handle: this.me.handle,
      avatarUrl: this.me.avatarUrl ?? null,
      micMuted: this.micMuted,
      cameraOn: this.cameraOn,
      screenSharing: false,
      sessionId: this.sessionId,
      lastReaction: null,
      joinedAt: serverTimestamp(),
      lastPingAt: serverTimestamp(),
    });

    // Heartbeat every 10s so active peers stay fresh and crashed tabs expire cleanly
    this.heartbeatTimer = window.setInterval(() => {
      if (this.destroyed) return;
      void updateDoc(doc(db, 'chats', this.chatId, 'callPeers', this.me.uid), {
        lastPingAt: serverTimestamp(),
      }).catch(() => {});
    }, HEARTBEAT_INTERVAL_MS);

    // Periodic sweep every 12s to purge ghost peers whose tabs closed abruptly
    this.staleSweepTimer = window.setInterval(() => {
      this.sweepStalePeers();
    }, 12_000);

    // Best-effort cleanup on browser tab close or reload
    this.unloadHandler = () => {
      void deleteDoc(doc(db, 'chats', this.chatId, 'callPeers', this.me.uid)).catch(() => {});
    };
    window.addEventListener('pagehide', this.unloadHandler);
    window.addEventListener('beforeunload', this.unloadHandler);

    // Subscribe to all call peers in this room
    this.unsubPeers = onSnapshot(collection(db, 'chats', this.chatId, 'callPeers'), (snap) => {
      if (this.destroyed) return;
      const now = Date.now();
      const rawList = snap.docs.map((d) => d.data() as CallPeerDoc);
      const liveList: CallPeerDoc[] = [];

      for (const peer of rawList) {
        if (this.isPeerStale(peer, now)) {
          this.cleanupPeerEntry(peer.uid);
          void deleteDoc(doc(db, 'chats', this.chatId, 'callPeers', peer.uid)).catch(() => {});
          continue;
        }
        liveList.push(peer);

        // Emit live synced reactions from remote peers (and self)
        if (peer.lastReaction?.id && !this.seenReactionIds.has(peer.lastReaction.id)) {
          this.seenReactionIds.add(peer.lastReaction.id);
          const ageMs = now - (peer.lastReaction.createdAtMs || 0);
          if (ageMs < 9000 && peer.lastReaction.createdAtMs >= this.joinedAtClientMs - 2000) {
            this.callbacks.onReaction?.({
              id: peer.lastReaction.id,
              emoji: peer.lastReaction.emoji,
              senderName: peer.lastReaction.senderName || peer.name,
              fromUid: peer.uid,
            });
          }
        }
      }

      this.peers = liveList;
      this.callbacks.onPeersChange(liveList);

      const activeUids = new Set(liveList.map((p) => p.uid));

      // Tear down connections for peers who left
      for (const remoteUid of Array.from(this.peerEntries.keys())) {
        if (!activeUids.has(remoteUid)) {
          this.cleanupPeerEntry(remoteUid);
        }
      }

      // Connect to active peers (and rebuild cleanly if a peer rejoined with a brand new sessionId)
      for (const peer of liveList) {
        if (peer.uid === this.me.uid) continue;
        const prevSession = this.peerSessions.get(peer.uid);
        if (prevSession && peer.sessionId && prevSession !== peer.sessionId) {
          this.cleanupPeerEntry(peer.uid);
        }
        if (peer.sessionId) {
          this.peerSessions.set(peer.uid, peer.sessionId);
        }

        if (!this.peerEntries.has(peer.uid)) {
          // Impolite peer (lexicographically smaller UID) initiates first offer cleanly
          const isOfferer = this.me.uid < peer.uid;
          this.ensurePeerConnection(peer.uid, isOfferer);
        }
      }
    });

    // Subscribe to WebRTC signaling messages addressed to me
    this.unsubSignals = onSnapshot(
      collection(db, 'chats', this.chatId, 'callSignals'),
      (snap) => {
        if (this.destroyed) return;
        const now = Date.now();
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const sig = { id: change.doc.id, ...(change.doc.data() as Omit<CallSignalDoc, 'id'>) };
          if (sig.toUid !== this.me.uid) return;
          if (this.processedSignalIds.has(sig.id)) return;
          this.processedSignalIds.add(sig.id);

          const sigMs = tsToMillis(sig.createdAt);
          if (sigMs > 0 && now - sigMs > SIGNAL_MAX_AGE_MS) {
            void deleteDoc(doc(db, 'chats', this.chatId, 'callSignals', sig.id)).catch(() => {});
            return;
          }

          void this.handleIncomingSignal(sig);
        });
      }
    );
  }

  private startSpeakingDetector(audioStream: MediaStream) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.audioCtx = ctx;
      const source = ctx.createMediaStreamSource(audioStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      let lastSpeaking = false;
      const loop = () => {
        if (this.destroyed || !this.audioCtx) return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const speaking = !this.micMuted && avg > 18;
        if (speaking !== lastSpeaking) {
          lastSpeaking = speaking;
          this.callbacks.onLocalSpeakingChange(speaking);
        }
        this.speakingRaf = requestAnimationFrame(loop);
      };
      this.speakingRaf = requestAnimationFrame(loop);
    } catch {
      // ignore speaking detector error
    }
  }

  private async sendSignal(
    toUid: string,
    kind: 'offer' | 'answer' | 'ice',
    payloadObj: unknown
  ): Promise<void> {
    if (this.destroyed) return;
    await addDoc(collection(db, 'chats', this.chatId, 'callSignals'), {
      fromUid: this.me.uid,
      toUid,
      kind,
      sessionId: this.sessionId,
      payload: JSON.stringify(payloadObj),
      createdAt: serverTimestamp(),
    });
  }

  private ensurePeerConnection(remoteUid: string, initiateOffer: boolean): PeerEntry {
    const existing = this.peerEntries.get(remoteUid);
    if (existing) return existing;

    const pc = new RTCPeerConnection(this.rtcConfig);
    const polite = this.me.uid > remoteUid;
    const entry: PeerEntry = {
      pc,
      polite,
      makingOffer: false,
      ignoreOffer: false,
      isSettingRemoteAnswerPending: false,
      pendingIce: [],
      remoteStream: new MediaStream(),
      disconnectTimer: null,
    };
    this.peerEntries.set(remoteUid, entry);

    // Pre-register BOTH audio and video sendrecv transceivers so mid-call camera / screen toggles
    // always replaceTrack cleanly on an established m-line without broken duplicate senders!
    const currentVideoTrack = this.screenTrack || this.cameraTrack || null;

    if (this.audioTrack && this.localStream) {
      pc.addTransceiver(this.audioTrack, {
        direction: 'sendrecv',
        streams: [this.localStream],
      });
    } else {
      pc.addTransceiver('audio', { direction: 'sendrecv' });
    }

    if (currentVideoTrack && this.localStream) {
      pc.addTransceiver(currentVideoTrack, {
        direction: 'sendrecv',
        streams: [this.localStream],
      });
    } else {
      pc.addTransceiver('video', { direction: 'sendrecv' });
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        void this.sendSignal(remoteUid, 'ice', ev.candidate.toJSON()).catch(() => {});
      }
    };

    pc.ontrack = (ev) => {
      const incomingTrack = ev.track;
      // Remove any dead/previous tracks of the same kind before adding the fresh track
      entry.remoteStream
        .getTracks()
        .filter((t) => t.kind === incomingTrack.kind && t.id !== incomingTrack.id)
        .forEach((old) => entry.remoteStream.removeTrack(old));

      if (!entry.remoteStream.getTracks().some((t) => t.id === incomingTrack.id)) {
        entry.remoteStream.addTrack(incomingTrack);
      }

      incomingTrack.onunmute = () => this.emitRemoteStreams();
      incomingTrack.onmute = () => this.emitRemoteStreams();
      incomingTrack.onended = () => {
        entry.remoteStream.removeTrack(incomingTrack);
        this.emitRemoteStreams();
      };

      this.emitRemoteStreams();
    };

    pc.onnegotiationneeded = () => {
      if (this.destroyed || !this.peerEntries.has(remoteUid)) return;
      void this.makeAndSendOffer(remoteUid, entry, false);
    };

    const scheduleIceRecovery = () => {
      if (entry.disconnectTimer) window.clearTimeout(entry.disconnectTimer);
      entry.disconnectTimer = window.setTimeout(() => {
        entry.disconnectTimer = null;
        if (this.destroyed || !this.peerEntries.has(remoteUid)) return;
        if (
          pc.iceConnectionState === 'failed' ||
          pc.iceConnectionState === 'disconnected' ||
          pc.connectionState === 'failed'
        ) {
          if (!entry.polite) {
            void this.makeAndSendOffer(remoteUid, entry, true);
          }
        }
      }, 3500);
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        if (entry.disconnectTimer) {
          window.clearTimeout(entry.disconnectTimer);
          entry.disconnectTimer = null;
        }
      } else if (pc.iceConnectionState === 'failed') {
        if (!entry.polite) {
          void this.makeAndSendOffer(remoteUid, entry, true);
        }
      } else if (pc.iceConnectionState === 'disconnected') {
        scheduleIceRecovery();
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' && !entry.polite) {
        void this.makeAndSendOffer(remoteUid, entry, true);
      }
    };

    if (initiateOffer) {
      void this.makeAndSendOffer(remoteUid, entry, false);
    }

    return entry;
  }

  private async makeAndSendOffer(
    remoteUid: string,
    entry: PeerEntry,
    iceRestart: boolean
  ): Promise<void> {
    if (this.destroyed || entry.makingOffer) return;
    if (entry.pc.signalingState === 'closed') return;
    try {
      entry.makingOffer = true;
      const offer = await entry.pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
      if (entry.pc.signalingState !== 'stable') return;
      await entry.pc.setLocalDescription(offer);
      if (entry.pc.localDescription) {
        await this.sendSignal(remoteUid, 'offer', entry.pc.localDescription.toJSON());
      }
    } catch {
      // ignore transient renegotiation race
    } finally {
      entry.makingOffer = false;
    }
  }

  private async flushPendingIce(entry: PeerEntry): Promise<void> {
    if (!entry.pc.remoteDescription || entry.pendingIce.length === 0) return;
    const queued = entry.pendingIce.splice(0, entry.pendingIce.length);
    for (const candidate of queued) {
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE candidate
      }
    }
  }

  private async handleIncomingSignal(sig: CallSignalDoc): Promise<void> {
    try {
      const parsed = JSON.parse(sig.payload);
      const entry = this.ensurePeerConnection(sig.fromUid, false);
      const pc = entry.pc;

      if (sig.kind === 'offer' || sig.kind === 'answer') {
        const description = new RTCSessionDescription(parsed);
        const isOffer = description.type === 'offer';
        const readyForOffer =
          !entry.makingOffer &&
          (pc.signalingState === 'stable' || entry.isSettingRemoteAnswerPending);
        const offerCollision = isOffer && !readyForOffer;

        entry.ignoreOffer = !entry.polite && offerCollision;
        if (entry.ignoreOffer) {
          return;
        }

        if (offerCollision && pc.signalingState === 'have-local-offer') {
          await pc.setLocalDescription({ type: 'rollback' });
        }

        entry.isSettingRemoteAnswerPending = description.type === 'answer';
        await pc.setRemoteDescription(description);
        entry.isSettingRemoteAnswerPending = false;

        await this.flushPendingIce(entry);

        if (isOffer) {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (pc.localDescription) {
            await this.sendSignal(sig.fromUid, 'answer', pc.localDescription.toJSON());
          }
        }
      } else if (sig.kind === 'ice') {
        if (!entry.ignoreOffer) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(parsed));
          } else {
            // Queue ICE candidate until remoteDescription arrives (never drop!)
            entry.pendingIce.push(parsed);
          }
        }
      }
    } catch {
      // ignore transient SDP/ICE race
    } finally {
      void deleteDoc(doc(db, 'chats', this.chatId, 'callSignals', sig.id)).catch(() => {});
    }
  }

  private async syncMyPeerMeta(): Promise<void> {
    if (this.destroyed) return;
    await updateDoc(doc(db, 'chats', this.chatId, 'callPeers', this.me.uid), {
      micMuted: this.micMuted,
      cameraOn: this.cameraOn,
      screenSharing: this.screenSharing,
      lastPingAt: serverTimestamp(),
    }).catch(() => {});
  }

  async sendReaction(emoji: string): Promise<void> {
    if (this.destroyed) return;
    const id = `rx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const reaction = {
      id,
      emoji,
      senderName: this.me.name,
      createdAtMs: Date.now(),
    };
    this.seenReactionIds.add(id);
    this.callbacks.onReaction?.({
      id,
      emoji,
      senderName: this.me.name,
      fromUid: this.me.uid,
    });
    await updateDoc(doc(db, 'chats', this.chatId, 'callPeers', this.me.uid), {
      lastReaction: reaction,
      lastPingAt: serverTimestamp(),
    }).catch(() => {});
  }

  private async swapVideoTrack(nextTrack: MediaStreamTrack | null): Promise<void> {
    if (!this.localStream) return;
    this.localStream.getVideoTracks().forEach((t) => {
      this.localStream!.removeTrack(t);
    });
    if (nextTrack) {
      this.localStream.addTrack(nextTrack);
    }

    for (const [remoteUid, entry] of this.peerEntries.entries()) {
      const pc = entry.pc;
      const videoTransceiver = pc
        .getTransceivers()
        .find((tr) => tr.receiver.track?.kind === 'video' || tr.sender.track?.kind === 'video');

      if (videoTransceiver) {
        await videoTransceiver.sender.replaceTrack(nextTrack);
        if (nextTrack && videoTransceiver.direction !== 'sendrecv') {
          videoTransceiver.direction = 'sendrecv';
          void this.makeAndSendOffer(remoteUid, entry, false);
        }
      } else if (nextTrack) {
        pc.addTransceiver(nextTrack, { direction: 'sendrecv', streams: [this.localStream] });
        void this.makeAndSendOffer(remoteUid, entry, false);
      }
    }

    // Emit fresh MediaStream reference so local <video> updates instantaneously
    this.callbacks.onLocalStreamChange(new MediaStream(this.localStream.getTracks()));
  }

  async setMicMuted(muted: boolean): Promise<void> {
    this.micMuted = muted;
    if (this.audioTrack) {
      this.audioTrack.enabled = !muted;
    }
    if (muted) this.callbacks.onLocalSpeakingChange(false);
    await this.syncMyPeerMeta();
  }

  async toggleCamera(): Promise<boolean> {
    if (this.cameraOn && this.cameraTrack) {
      this.cameraTrack.stop();
      this.cameraTrack = null;
      this.cameraOn = false;
      if (!this.screenSharing) {
        await this.swapVideoTrack(null);
      }
      await this.syncMyPeerMeta();
      return false;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      });
      const vTrack = camStream.getVideoTracks()[0];
      if (!vTrack) return false;
      this.cameraTrack = vTrack;
      this.cameraOn = true;
      if (!this.screenSharing) {
        await this.swapVideoTrack(vTrack);
      }
      await this.syncMyPeerMeta();
      return true;
    } catch {
      this.callbacks.onError('Could not access camera. Check browser permissions.');
      return false;
    }
  }

  async toggleScreenShare(): Promise<boolean> {
    if (this.screenSharing && this.screenTrack) {
      this.screenTrack.stop();
      this.screenTrack = null;
      this.screenSharing = false;
      await this.swapVideoTrack(this.cameraOn ? this.cameraTrack : null);
      await this.syncMyPeerMeta();
      return false;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      this.callbacks.onError('Screen sharing is not supported in this browser.');
      return false;
    }

    try {
      const disp = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const sTrack = disp.getVideoTracks()[0];
      if (!sTrack) return false;
      this.screenTrack = sTrack;
      this.screenSharing = true;
      sTrack.onended = () => {
        if (this.screenSharing) {
          this.screenTrack = null;
          this.screenSharing = false;
          void this.swapVideoTrack(this.cameraOn ? this.cameraTrack : null);
          void this.syncMyPeerMeta();
        }
      };
      await this.swapVideoTrack(sTrack);
      await this.syncMyPeerMeta();
      return true;
    } catch {
      return false;
    }
  }

  getRemainingPeerUids(): string[] {
    const now = Date.now();
    return this.peers
      .filter((p) => p.uid !== this.me.uid && !this.isPeerStale(p, now))
      .map((p) => p.uid);
  }

  async leave(): Promise<void> {
    if (this.destroyed) return;
    this.destroyed = true;

    if (this.heartbeatTimer) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.staleSweepTimer) {
      window.clearInterval(this.staleSweepTimer);
      this.staleSweepTimer = null;
    }
    if (this.unloadHandler) {
      window.removeEventListener('pagehide', this.unloadHandler);
      window.removeEventListener('beforeunload', this.unloadHandler);
      this.unloadHandler = null;
    }
    if (this.speakingRaf) {
      cancelAnimationFrame(this.speakingRaf);
      this.speakingRaf = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    if (this.unsubPeers) {
      this.unsubPeers();
      this.unsubPeers = null;
    }
    if (this.unsubSignals) {
      this.unsubSignals();
      this.unsubSignals = null;
    }

    for (const remoteUid of Array.from(this.peerEntries.keys())) {
      this.cleanupPeerEntry(remoteUid);
    }
    this.peerEntries.clear();

    this.audioTrack?.stop();
    this.cameraTrack?.stop();
    this.screenTrack?.stop();
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    this.callbacks.onLocalStreamChange(null);
    this.callbacks.onLocalSpeakingChange(false);

    await deleteDoc(doc(db, 'chats', this.chatId, 'callPeers', this.me.uid)).catch(() => {});
  }
}
