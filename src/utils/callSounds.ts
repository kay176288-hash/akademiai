/**
 * Synthesized Web Audio API ringtones & call feedback tones (zero external audio files,
 * works offline, and respects browser autoplay unlocking).
 */

let sharedCtx: AudioContext | null = null;
let unlockWired = false;
let incomingInterval: number | null = null;
let outgoingInterval: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new Ctx();
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/**
 * Unlocks the shared Web Audio context on the very first user gesture anywhere in the app
 * so incoming call ringtones can play immediately when a classmate calls.
 */
export function unlockCallAudio(): void {
  if (typeof window === 'undefined' || unlockWired) return;
  unlockWired = true;
  const wake = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', wake, { passive: true });
  window.addEventListener('keydown', wake, { passive: true });
}

function playNote(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = 'sine'
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

function withRunningContext(fn: (ctx: AudioContext) => void): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'running') {
    fn(ctx);
  } else if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') fn(ctx);
      })
      .catch(() => {});
  }
}

/**
 * Plays a single warm FaceTime-inspired marimba/chime ring burst.
 */
function playIncomingRingBurst() {
  try {
    withRunningContext((ctx) => {
      // Warm ascending harmonic chime motif (C5 -> E5 -> G5 -> C6) + subtle octave shimmer
      const motif = [
        { f: 523.25, t: 0.0, d: 0.34, g: 0.12 },
        { f: 659.25, t: 0.13, d: 0.34, g: 0.12 },
        { f: 783.99, t: 0.26, d: 0.38, g: 0.13 },
        { f: 1046.5, t: 0.4, d: 0.55, g: 0.11 },
        // Soft second echo phrase
        { f: 659.25, t: 0.85, d: 0.3, g: 0.09 },
        { f: 783.99, t: 0.98, d: 0.32, g: 0.1 },
        { f: 1046.5, t: 1.12, d: 0.5, g: 0.09 },
      ];
      motif.forEach((n) => {
        playNote(ctx, n.f, n.t, n.d, n.g, 'sine');
        playNote(ctx, n.f * 2, n.t, n.d * 0.65, n.g * 0.18, 'triangle');
      });
    });
  } catch {
    // ignore audio errors
  }
}

export function startIncomingRingtone(): void {
  if (typeof window === 'undefined') return;
  if (incomingInterval !== null) return;
  playIncomingRingBurst();
  incomingInterval = window.setInterval(playIncomingRingBurst, 2500);
}

export function stopIncomingRingtone(): void {
  if (incomingInterval !== null) {
    window.clearInterval(incomingInterval);
    incomingInterval = null;
  }
}

/**
 * Plays a gentle dual-tone outgoing ringback pulse (classic calling sound while
 * waiting for the other user to pick up).
 */
function playOutgoingDialPulse() {
  try {
    withRunningContext((ctx) => {
      const now = ctx.currentTime;
      const duration = 1.05;

      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const gain = ctx.createGain();

      oscA.type = 'sine';
      oscB.type = 'sine';
      oscA.frequency.setValueAtTime(440, now);
      oscB.frequency.setValueAtTime(480, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.05);
      gain.gain.setValueAtTime(0.045, now + duration - 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      oscA.connect(gain);
      oscB.connect(gain);
      gain.connect(ctx.destination);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + duration + 0.02);
      oscB.stop(now + duration + 0.02);
    });
  } catch {
    // ignore audio errors
  }
}

export function startOutgoingDialTone(): void {
  if (typeof window === 'undefined') return;
  if (outgoingInterval !== null) return;
  playOutgoingDialPulse();
  outgoingInterval = window.setInterval(playOutgoingDialPulse, 3100);
}

export function stopOutgoingDialTone(): void {
  if (outgoingInterval !== null) {
    window.clearInterval(outgoingInterval);
    outgoingInterval = null;
  }
}

export function playCallConnectedChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    playNote(ctx, 587.33, 0, 0.16, 0.08, 'sine');
    playNote(ctx, 880, 0.1, 0.24, 0.09, 'sine');
  } catch {
    // ignore
  }
}

export function playCallEndedTone(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    playNote(ctx, 523.25, 0, 0.14, 0.07, 'sine');
    playNote(ctx, 392.0, 0.11, 0.22, 0.07, 'sine');
  } catch {
    // ignore
  }
}
