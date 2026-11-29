import { AnimatePresence, motion } from 'framer-motion';
import {
  CameraOff,
  ChevronDown,
  Circle,
  LayoutGrid,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Smile,
  Square,
  UserPlus,
  Video,
  VideoOff,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useCampusStore } from '../../store/useCampusStore';
import type { CallPeerDoc } from '../../types';
import { translate } from '../../utils/i18n';

export interface CallReactionBurst {
  id: string;
  emoji: string;
  senderName: string;
  x: number;
}

interface RoomCallStageProps {
  roomTitle: string;
  myUid: string;
  myName: string;
  myAvatarUrl: string | null;
  peers: CallPeerDoc[];
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  reactionBursts: CallReactionBurst[];
  micMuted: boolean;
  deafened: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
  localSpeaking: boolean;
  callStartedAtMs: number;
  expanded: boolean;
  onToggleExpanded: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onSendReaction: (emoji: string) => void;
  onInviteClick?: () => void;
  onHangUp: () => void;
  onCollapseToggle?: () => void;
}

const BURST_EMOJIS = ['🎉', '👏', '🔥', '💡', '💯', '🚀', '❤️', '😂'];

function getInitials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'U';
}

function StreamMediaTile({
  stream,
  isLocal,
  muted,
  hasVideo,
  name,
  avatarUrl,
  micMuted,
  speaking,
  screenSharing,
  expanded,
  youLabel,
  screenLabel,
}: {
  stream: MediaStream | null;
  isLocal: boolean;
  muted: boolean;
  hasVideo: boolean;
  name: string;
  avatarUrl: string | null;
  micMuted: boolean;
  speaking: boolean;
  screenSharing: boolean;
  expanded: boolean;
  youLabel: string;
  screenLabel: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const vEl = videoRef.current;
    if (vEl) {
      if (stream && hasVideo) {
        if (vEl.srcObject !== stream) {
          vEl.srcObject = stream;
        }
        void vEl.play().catch(() => {});
      } else {
        vEl.srcObject = null;
      }
    }

    const aEl = audioRef.current;
    if (!isLocal && aEl) {
      if (aEl.srcObject !== stream) {
        aEl.srcObject = stream;
      }
      aEl.muted = muted;
      if (stream && !muted) {
        void aEl.play().catch(() => {});
      }
    }
  }, [stream, hasVideo, isLocal, muted]);

  return (
    <div
      className={`relative flex h-full w-full min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-2xl bg-[#0B0D12] transition-all duration-200 ${
        speaking
          ? 'ring-2 ring-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.28)]'
          : 'ring-1 ring-white/10'
      }`}
    >
      {/* Hidden audio output for remote peers (honors Deafen state) */}
      {!isLocal && <audio ref={audioRef} autoPlay playsInline muted={muted} />}

      {hasVideo && stream ? (
        <video
          ref={videoRef}
          data-call-video="true"
          data-peer-name={name}
          data-is-local={isLocal && !screenSharing ? 'true' : 'false'}
          autoPlay
          playsInline
          muted={isLocal || muted}
          onLoadedMetadata={() => {
            void videoRef.current?.play().catch(() => {});
          }}
          className={`h-full w-full ${
            screenSharing ? 'bg-black object-contain' : 'object-cover'
          } ${isLocal && !screenSharing ? 'scale-x-[-1]' : ''}`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 p-4 text-center">
          {avatarUrl ? (
            <div className="relative">
              <img
                src={avatarUrl}
                alt={name}
                className={`${
                  expanded ? 'h-24 w-24' : 'h-16 w-16'
                } rounded-full border-2 object-cover transition-transform ${
                  speaking ? 'scale-105 border-emerald-400' : 'border-white/20'
                }`}
              />
              <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-zinc-900 text-zinc-400 ring-1 ring-white/15">
                <CameraOff className="h-3.5 w-3.5" />
              </span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <CameraOff
                className={`${expanded ? 'h-16 w-16' : 'h-11 w-11'} stroke-[1.6] text-white/80`}
              />
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/12 font-display text-[12px] font-bold text-white">
                {getInitials(name)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom-left Name & Status Pill */}
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 flex items-center gap-1.5 rounded-lg bg-[#090B10]/90 px-2.5 py-1 text-[11.5px] font-semibold text-white ring-1 ring-white/10">
        {speaking && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
        <span className="max-w-[150px] truncate">
          {name} {isLocal ? `(${youLabel})` : ''}
        </span>
        {screenSharing && (
          <span className="rounded bg-[var(--accent-cobalt)] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide">
            {screenLabel}
          </span>
        )}
        {micMuted && <MicOff className="h-3 w-3 text-rose-400" />}
      </div>
    </div>
  );
}

export function RoomCallStage({
  roomTitle,
  myUid,
  myName,
  myAvatarUrl,
  peers,
  localStream,
  remoteStreams,
  reactionBursts,
  micMuted,
  deafened,
  cameraOn,
  screenSharing,
  localSpeaking,
  callStartedAtMs,
  expanded,
  onToggleExpanded,
  onToggleMic,
  onToggleCamera,
  onToggleScreenShare,
  onSendReaction,
  onInviteClick,
  onHangUp,
  onCollapseToggle,
}: RoomCallStageProps) {
  const { language, pushToast } = useCampusStore();
  const [gridCompact, setGridCompact] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  // FaceTime / Call Recording state & refs
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const [recording, setRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const drawTimerRef = useRef<number | null>(null);
  const recordingStartRef = useRef<number>(0);

  useEffect(() => {
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - callStartedAtMs) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [callStartedAtMs]);

  useEffect(() => {
    if (!recording) {
      setRecordingSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setRecordingSec(Math.max(0, Math.floor((Date.now() - recordingStartRef.current) / 1000)));
    }, 500);
    return () => window.clearInterval(id);
  }, [recording]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onToggleExpanded();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded, onToggleExpanded]);

  const stopCallRecording = useCallback(() => {
    if (drawTimerRef.current) {
      window.clearInterval(drawTimerRef.current);
      drawTimerRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore stop errors
      }
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setRecording(false);
  }, []);

  // Ensure any active recording saves cleanly if the call ends or unmounts
  useEffect(() => {
    return () => {
      if (drawTimerRef.current) window.clearInterval(drawTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const startCallRecording = useCallback(() => {
    if (typeof MediaRecorder === 'undefined') {
      pushToast({
        title: 'Recording not supported',
        detail: 'Your browser does not support MediaRecorder for call capture.',
        tone: 'warning',
      });
      return;
    }

    try {
      // 1) Mix local + all remote audio tracks via Web Audio API
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioCtxRef.current = audioCtx;
      const audioDest = audioCtx.createMediaStreamDestination();

      const allAudioStreams: MediaStream[] = [];
      if (localStream && localStream.getAudioTracks().some((t) => t.readyState === 'live')) {
        allAudioStreams.push(localStream);
      }
      Object.values(remoteStreams).forEach((rs) => {
        if (rs && rs.getAudioTracks().some((t) => t.readyState === 'live')) {
          allAudioStreams.push(rs);
        }
      });

      allAudioStreams.forEach((stream) => {
        try {
          const src = audioCtx.createMediaStreamSource(
            new MediaStream(stream.getAudioTracks())
          );
          src.connect(audioDest);
        } catch {
          // ignore track connect errors
        }
      });

      // 2) Composite active call video tiles onto a crisp 1280x720 offscreen canvas
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');

      const renderFrame = () => {
        if (!ctx) return;
        ctx.fillStyle = '#090C14';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const videoEls = Array.from(
          stageContainerRef.current?.querySelectorAll<HTMLVideoElement>('video[data-call-video="true"]') || []
        ).filter((v) => v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0);

        if (videoEls.length === 0) {
          // Audio-only call slate
          ctx.fillStyle = '#151D36';
          ctx.fillRect(60, 60, canvas.width - 120, canvas.height - 120);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 40px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(roomTitle, canvas.width / 2, canvas.height / 2 - 14);
          ctx.fillStyle = '#94A3B8';
          ctx.font = '22px sans-serif';
          ctx.fillText('Voice Call Recording', canvas.width / 2, canvas.height / 2 + 30);
        } else {
          const count = videoEls.length;
          const cols = count === 1 ? 1 : count <= 4 ? 2 : 3;
          const rows = Math.ceil(count / cols);
          const pad = 16;
          const cellW = (canvas.width - pad * (cols + 1)) / cols;
          const cellH = (canvas.height - pad * (rows + 1)) / rows;

          videoEls.forEach((v, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const x = pad + col * (cellW + pad);
            const y = pad + row * (cellH + pad);

            // Aspect-fit / cover draw
            const vw = v.videoWidth;
            const vh = v.videoHeight;
            const scale = Math.min(cellW / vw, cellH / vh);
            const drawW = vw * scale;
            const drawH = vh * scale;
            const dx = x + (cellW - drawW) / 2;
            const dy = y + (cellH - drawH) / 2;

            ctx.fillStyle = '#101420';
            ctx.fillRect(x, y, cellW, cellH);

            ctx.save();
            if (v.dataset.isLocal === 'true') {
              ctx.translate(dx + drawW, dy);
              ctx.scale(-1, 1);
              ctx.drawImage(v, 0, 0, drawW, drawH);
            } else {
              ctx.drawImage(v, dx, dy, drawW, drawH);
            }
            ctx.restore();

            const peerName = v.dataset.peerName || '';
            if (peerName) {
              ctx.fillStyle = 'rgba(9, 11, 16, 0.78)';
              ctx.fillRect(x + 12, y + cellH - 40, Math.min(240, cellW - 24), 28);
              ctx.fillStyle = '#FFFFFF';
              ctx.font = '600 15px sans-serif';
              ctx.textAlign = 'left';
              ctx.fillText(peerName, x + 22, y + cellH - 21);
            }
          });
        }
      };

      renderFrame();
      drawTimerRef.current = window.setInterval(renderFrame, 42); // ~24 fps

      const combinedStream = new MediaStream();
      const canvasStream = canvas.captureStream(24);
      canvasStream.getVideoTracks().forEach((t) => combinedStream.addTrack(t));
      audioDest.stream.getAudioTracks().forEach((t) => combinedStream.addTrack(t));

      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'audio/webm',
      ];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(
        combinedStream,
        mimeType ? { mimeType } : undefined
      );
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        canvasStream.getTracks().forEach((t) => t.stop());
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        if (chunks.length === 0) return;

        const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
        const safeTitle = roomTitle.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 32) || 'call';
        const a = document.createElement('a');
        a.href = url;
        a.download = `akademiai-${safeTitle}-${stamp}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);

        pushToast({
          title: translate(language, 'call.recordingSaved'),
          detail: `${a.download} (${(blob.size / (1024 * 1024)).toFixed(2)} MB)`,
          tone: 'success',
        });
      };

      recorder.start(1000);
      recordingStartRef.current = Date.now();
      setRecording(true);
      pushToast({
        title: translate(language, 'call.recordingStarted'),
        detail: translate(language, 'call.recordingHint'),
        tone: 'info',
      });
    } catch (err) {
      stopCallRecording();
      pushToast({
        title: 'Could not start recording',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    }
  }, [localStream, remoteStreams, roomTitle, language, pushToast, stopCallRecording]);

  const handleHangUpWithSave = () => {
    if (recording) stopCallRecording();
    onHangUp();
  };

  const remotePeers = peers.filter((p) => p.uid !== myUid);
  const totalTiles = 1 + remotePeers.length;
  const formatClock = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const localHasVideo = Boolean(
    localStream &&
      localStream.getVideoTracks().some((t) => t.readyState === 'live') &&
      (cameraOn || screenSharing)
  );

  return (
    <div
      ref={stageContainerRef}
      className={
        expanded
          ? 'absolute inset-0 z-40 isolate flex h-full w-full flex-col justify-between overflow-hidden bg-[#06070A] text-white'
          : 'relative z-10 isolate mx-3 mt-3 flex h-[300px] w-[calc(100%-24px)] max-w-full shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#06070A] text-white shadow-md'
      }
    >
      {/* Top Floating Status Bar inside Call Stage */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-[#06070A]/95 to-transparent px-4 py-2.5">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-400" />
          <span className="truncate text-[12.5px] font-semibold text-white">{roomTitle}</span>
          <span className="shrink-0 rounded-full bg-white/12 px-2 py-0.5 font-mono text-[10.5px] text-white/80">
            {formatClock(elapsedSec)}
          </span>
          {recording && (
            <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-rose-600/90 px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-white shadow-sm">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
              REC {formatClock(recordingSec)}
            </span>
          )}
          {deafened && (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-rose-300">
              <VolumeX className="h-3 w-3" />
              {translate(language, 'call.deafened')}
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-2 text-[11px] text-white/75">
          <span>
            {totalTiles} {translate(language, 'call.inCall')}
          </span>
          {expanded && (
            <button
              type="button"
              onClick={onToggleExpanded}
              className="flex items-center gap-1 rounded-lg bg-white/12 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/22"
            >
              <Minimize2 className="h-3 w-3" />
              <span>{translate(language, 'rooms.exitFullScreen')} [Esc]</span>
            </button>
          )}
        </div>
      </div>

      {/* Synced Live Floating Emoji Burst Overlay */}
      <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
        <AnimatePresence>
          {reactionBursts.map((b) => (
            <motion.div
              key={b.id}
              initial={{ opacity: 0, y: 170, scale: 0.7 }}
              animate={{ opacity: 1, y: 24, scale: 1.2 }}
              exit={{ opacity: 0, y: -24, scale: 0.9 }}
              transition={{ duration: 1.7, ease: 'easeOut' }}
              style={{ left: `${b.x}%` }}
              className="absolute bottom-10 flex -translate-x-1/2 flex-col items-center gap-1"
            >
              <span className="text-3xl drop-shadow-md">{b.emoji}</span>
              <span className="whitespace-nowrap rounded-full bg-[#090B10]/90 px-2 py-0.5 text-[10px] font-semibold text-white ring-1 ring-white/15">
                {b.senderName}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Participant Grid */}
      <div
        className={`grid min-h-0 flex-1 gap-2.5 p-3 pt-11 pb-16 ${
          totalTiles === 1
            ? 'grid-cols-1'
            : totalTiles === 2
              ? 'grid-cols-2'
              : gridCompact
                ? 'grid-cols-3'
                : 'grid-cols-2 lg:grid-cols-3'
        }`}
      >
        <StreamMediaTile
          stream={localStream}
          isLocal
          muted
          hasVideo={localHasVideo}
          name={myName}
          avatarUrl={myAvatarUrl}
          micMuted={micMuted}
          speaking={localSpeaking}
          screenSharing={screenSharing}
          expanded={expanded}
          youLabel={translate(language, 'call.you')}
          screenLabel={translate(language, 'call.screen')}
        />

        {remotePeers.map((peer) => {
          const rStream = remoteStreams[peer.uid] ?? null;
          const rHasVideo = Boolean(
            rStream &&
              rStream.getVideoTracks().some((t) => t.readyState === 'live') &&
              (peer.cameraOn || peer.screenSharing)
          );
          return (
            <StreamMediaTile
              key={peer.uid}
              stream={rStream}
              isLocal={false}
              muted={deafened}
              hasVideo={rHasVideo}
              name={peer.name}
              avatarUrl={peer.avatarUrl}
              micMuted={peer.micMuted}
              speaking={false}
              screenSharing={peer.screenSharing}
              expanded={expanded}
              youLabel={translate(language, 'call.you')}
              screenLabel={translate(language, 'call.screen')}
            />
          );
        })}
      </div>

      {/* Bottom Floating Call Control Dock */}
      <div className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between bg-gradient-to-t from-[#06070A]/95 via-[#06070A]/55 to-transparent px-4 py-3">
        <div>
          {onCollapseToggle && !expanded && (
            <button
              type="button"
              onClick={onCollapseToggle}
              title={translate(language, 'call.minimize')}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-white/85 transition-colors hover:bg-white/24 hover:text-white"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Center Main Control Pills */}
        <div className="relative flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-2xl border border-white/12 bg-[#14161D] p-1 shadow-lg">
            <button
              type="button"
              onClick={onToggleMic}
              title={micMuted ? translate(language, 'call.unmute') : translate(language, 'call.mute')}
              className={`flex h-9 w-10 items-center justify-center rounded-xl transition-all ${
                micMuted
                  ? 'bg-rose-500/20 text-rose-400 hover:bg-rose-500/30'
                  : 'text-white/90 hover:bg-white/14'
              }`}
            >
              {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleCamera}
              title={
                cameraOn
                  ? translate(language, 'call.cameraOff')
                  : translate(language, 'call.cameraOn')
              }
              className={`flex h-9 w-10 items-center justify-center rounded-xl transition-all ${
                cameraOn
                  ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                  : 'text-white/90 hover:bg-white/14'
              }`}
            >
              {cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-2xl border border-white/12 bg-[#14161D] p-1 shadow-lg">
            {/* Record FaceTime / Call Button */}
            <button
              type="button"
              onClick={recording ? stopCallRecording : startCallRecording}
              title={
                recording
                  ? translate(language, 'call.stopRecord')
                  : translate(language, 'call.record')
              }
              aria-label={
                recording
                  ? translate(language, 'call.stopRecord')
                  : translate(language, 'call.record')
              }
              className={`flex h-9 items-center justify-center gap-1.5 rounded-xl px-2.5 text-[11.5px] font-bold transition-all ${
                recording
                  ? 'bg-rose-600 text-white shadow-[0_0_16px_rgba(225,29,72,0.55)] hover:bg-rose-500'
                  : 'text-rose-400 hover:bg-rose-500/20 hover:text-rose-300'
              }`}
            >
              {recording ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span className="hidden sm:inline">{translate(language, 'call.stop')}</span>
                </>
              ) : (
                <>
                  <Circle className="h-3.5 w-3.5 fill-current" />
                  <span className="hidden sm:inline">{translate(language, 'call.rec')}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleScreenShare}
              title={
                screenSharing
                  ? translate(language, 'call.stopShare')
                  : translate(language, 'call.shareScreen')
              }
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all ${
                screenSharing
                  ? 'bg-[var(--accent-cobalt)] text-white'
                  : 'text-white/85 hover:bg-white/14 hover:text-white'
              }`}
            >
              {screenSharing ? (
                <MonitorOff className="h-4 w-4" />
              ) : (
                <MonitorUp className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setGridCompact((g) => !g)}
              title={translate(language, 'call.toggleGrid')}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all ${
                gridCompact
                  ? 'bg-white/18 text-white'
                  : 'text-white/85 hover:bg-white/14 hover:text-white'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setReactionsOpen((o) => !o)}
              title={translate(language, 'call.reactions')}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all ${
                reactionsOpen
                  ? 'bg-white/20 text-white'
                  : 'text-white/85 hover:bg-white/14 hover:text-white'
              }`}
            >
              <Smile className="h-4 w-4" />
            </button>
            {onInviteClick && (
              <button
                type="button"
                onClick={onInviteClick}
                title={translate(language, 'call.invite')}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-white/85 transition-all hover:bg-white/14 hover:text-white"
              >
                <UserPlus className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleHangUpWithSave}
            title={translate(language, 'call.disconnect')}
            className="flex h-11 w-14 items-center justify-center rounded-2xl bg-[#E53935] text-white shadow-lg transition-all hover:bg-[#D32F2F] active:scale-95"
          >
            <PhoneOff className="h-4 w-4" />
          </button>

          {reactionsOpen && (
            <div className="absolute -top-12 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-[#14161D] px-2.5 py-1.5 shadow-xl">
              {BURST_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    onSendReaction(em);
                    setReactionsOpen(false);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-base transition-transform hover:scale-125 hover:bg-white/12"
                >
                  {em}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Fullscreen Expand Button */}
        <div>
          <button
            type="button"
            onClick={onToggleExpanded}
            title={
              expanded
                ? translate(language, 'rooms.exitFullScreen')
                : translate(language, 'rooms.fullScreen')
            }
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-white/85 transition-colors hover:bg-white/24 hover:text-white"
          >
            {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
