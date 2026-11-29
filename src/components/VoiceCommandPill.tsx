import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  Mic,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  runCopilotTurn,
  type CopilotTurnMessage,
  type ExecutedActionReceipt,
} from '../services/copilotAgent';
import { useCampusStore } from '../store/useCampusStore';
import { getLanguageSpec } from '../utils/i18n';
import { MarkdownView } from './MarkdownView';

interface WebSpeechRecognitionEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}

interface WebSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: WebSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type VoiceState = 'idle' | 'listening' | 'processing' | 'done' | 'error';

const BAR_COUNT = 11;
const BAR_ENVELOPE = [0.22, 0.38, 0.58, 0.78, 0.94, 1.0, 0.94, 0.78, 0.58, 0.38, 0.22];
const IDLE_BARS = BAR_ENVELOPE.map((w) => Math.max(4, Math.round(4 + w * 4)));

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio'));
    reader.readAsDataURL(blob);
  });
}

export function VoiceCommandPill() {
  const { navigate, setCalendarSubView, openAiDrawer } = useCampusStore();

  const [phase, setPhase] = useState<VoiceState>('idle');
  const [bars, setBars] = useState<number[]>(IDLE_BARS);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [holdHint, setHoldHint] = useState<'hold' | 'tap'>('hold');
  const [resultHeard, setResultHeard] = useState('');
  const [resultReply, setResultReply] = useState('');
  const [resultReceipts, setResultReceipts] = useState<ExecutedActionReceipt[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  // Mutable refs for zero-lag keyboard & audio lifecycle handling
  const phaseRef = useRef<VoiceState>('idle');
  phaseRef.current = phase;

  const historyRef = useRef<CopilotTurnMessage[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRef = useRef<WebSpeechRecognition | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const releaseDelayRef = useRef<number | null>(null);
  const transcriptRef = useRef('');
  const cancelledRef = useRef(false);

  const hotkeyHeldRef = useRef(false);
  const hotkeyPressedAtRef = useRef(0);

  const cleanupAudioHardware = useCallback(() => {
    if (releaseDelayRef.current) {
      window.clearTimeout(releaseDelayRef.current);
      releaseDelayRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (speechRef.current) {
      try {
        speechRef.current.stop();
      } catch {
        // ignore
      }
      speechRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setBars(IDLE_BARS);
  }, []);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    hotkeyHeldRef.current = false;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    chunksRef.current = [];
    cleanupAudioHardware();
    setLiveTranscript('');
    setPhase('idle');
  }, [cleanupAudioHardware]);

  const sendCapturedVoiceToAi = useCallback(async (audioBlob: Blob | null, spokenText: string) => {
    const cleanText = spokenText.trim();
    const hasAudio = Boolean(audioBlob && audioBlob.size > 600);

    if (!hasAudio && !cleanText) {
      setErrorMsg("Didn't catch any speech — hold Ctrl+Shift+G and try speaking again.");
      setPhase('error');
      return;
    }

    setPhase('processing');
    try {
      let audioBase64: string | undefined;
      let audioMimeType: string | undefined;
      if (hasAudio && audioBlob) {
        audioBase64 = await blobToBase64(audioBlob);
        // Strip ";codecs=opus" suffix — Gemini REST inlineData strictly rejects codec parameters
        audioMimeType = (audioBlob.type || 'audio/webm').split(';')[0].trim() || 'audio/webm';
      }

      const res = await runCopilotTurn({
        userMessage: cleanText,
        history: historyRef.current.slice(-6),
        audioBase64,
        audioMimeType,
      });

      const userEntry: CopilotTurnMessage = {
        id: `vu_${Date.now().toString(36)}`,
        role: 'user',
        text: res.heard || cleanText || 'Voice command',
        isVoice: true,
      };
      const aiEntry: CopilotTurnMessage = {
        id: `va_${Date.now().toString(36)}`,
        role: 'assistant',
        text: res.reply,
        receipts: res.receipts,
      };
      historyRef.current = [...historyRef.current.slice(-8), userEntry, aiEntry];

      setResultHeard(res.heard || cleanText);
      setResultReply(res.reply);
      setResultReceipts(res.receipts);
      setPhase('done');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not process voice command right now.'
      );
      setPhase('error');
    }
  }, []);

  const stopAndProcess = useCallback(() => {
    if (phaseRef.current !== 'listening') return;
    hotkeyHeldRef.current = false;
    cancelledRef.current = false;

    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        cleanupAudioHardware();
        void sendCapturedVoiceToAi(null, transcriptRef.current);
      }
    } else {
      cleanupAudioHardware();
      void sendCapturedVoiceToAi(null, transcriptRef.current);
    }
  }, [cleanupAudioHardware, sendCapturedVoiceToAi]);

  const startRecording = useCallback(
    async (trigger: 'hotkey' | 'button') => {
      if (phaseRef.current === 'listening' || phaseRef.current === 'processing') return;

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg('Microphone recording is not supported in this browser.');
        setPhase('error');
        return;
      }

      cancelledRef.current = false;
      transcriptRef.current = '';
      chunksRef.current = [];
      setLiveTranscript('');
      setResultReply('');
      setResultReceipts([]);
      setErrorMsg('');
      setElapsedSec(0);
      setHoldHint(trigger === 'hotkey' ? 'hold' : 'tap');
      setPhase('listening');

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelledRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        // Live Web Audio frequency visualizer driving the 11 symmetrical capsule bars
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.72;
          source.connect(analyser);

          const dataArr = new Uint8Array(analyser.frequencyBinCount);
          let tick = 0;

          const animateBars = () => {
            if (!audioCtxRef.current) return;
            analyser.getByteFrequencyData(dataArr);
            tick += 0.14;

            let sum = 0;
            for (let i = 0; i < dataArr.length; i++) sum += dataArr[i];
            const avgEnergy = sum / (dataArr.length * 255);

            const nextBars = Array.from({ length: BAR_COUNT }, (_, idx) => {
              const distFromCenter = Math.abs(idx - Math.floor(BAR_COUNT / 2));
              const binIdx = Math.min(dataArr.length - 1, distFromCenter * 2 + 1);
              const binVal = dataArr[binIdx] / 255;
              const energy = Math.max(binVal * 0.85, avgEnergy * 1.35);
              const subtleBreath = 0.08 * Math.sin(tick + idx * 0.7);
              const level = Math.min(1, Math.max(0, energy + subtleBreath));
              const height = 4 + BAR_ENVELOPE[idx] * (5 + level * 23);
              return Math.round(height);
            });

            setBars(nextBars);
            rafRef.current = requestAnimationFrame(animateBars);
          };
          rafRef.current = requestAnimationFrame(animateBars);
        }

        // MediaRecorder captures real audio for Gemini multimodal voice understanding
        const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';
        const recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);

        recorderRef.current = recorder;
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          const wasCancelled = cancelledRef.current;
          const capturedChunks = [...chunksRef.current];
          const mime = recorder.mimeType || 'audio/webm';
          const spoken = transcriptRef.current;
          chunksRef.current = [];
          recorderRef.current = null;
          cleanupAudioHardware();

          if (wasCancelled) return;
          const blob = capturedChunks.length > 0 ? new Blob(capturedChunks, { type: mime }) : null;
          void sendCapturedVoiceToAi(blob, spoken);
        };
        recorder.start(150);

        // Optional Web Speech API live caption preview while talking
        const SpeechApi =
          (window as unknown as { SpeechRecognition?: new () => WebSpeechRecognition })
            .SpeechRecognition ||
          (window as unknown as { webkitSpeechRecognition?: new () => WebSpeechRecognition })
            .webkitSpeechRecognition;
        if (SpeechApi) {
          try {
            const rec = new SpeechApi();
            rec.lang =
              getLanguageSpec(useCampusStore.getState().language).speechLocale ||
              navigator.language ||
              'en-US';
            rec.continuous = true;
            rec.interimResults = true;
            rec.maxAlternatives = 1;
            rec.onresult = (ev) => {
              let full = '';
              for (let i = 0; i < ev.results.length; i++) {
                full += ev.results[i][0]?.transcript || '';
              }
              transcriptRef.current = full.trim();
              setLiveTranscript(full.trim());
            };
            rec.onerror = () => {};
            rec.onend = () => {};
            rec.start();
            speechRef.current = rec;
          } catch {
            // Audio blob still goes straight to Gemini multimodal
          }
        }

        timerRef.current = window.setInterval(() => {
          setElapsedSec((s) => s + 1);
        }, 1000);
      } catch {
        cleanupAudioHardware();
        hotkeyHeldRef.current = false;
        setErrorMsg('Microphone permission denied. Allow microphone access in your browser bar.');
        setPhase('error');
      }
    },
    [cleanupAudioHardware, sendCapturedVoiceToAi]
  );

  // Global Push-to-Talk Keyboard Binding: Hold Ctrl + Shift + G (or Cmd + Shift + G on Mac)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'KeyG') {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;

        if (phaseRef.current === 'listening') {
          stopAndProcess();
          return;
        }
        if (phaseRef.current === 'processing') return;

        hotkeyHeldRef.current = true;
        hotkeyPressedAtRef.current = Date.now();
        void startRecording('hotkey');
        return;
      }

      if (e.key === 'Escape') {
        if (phaseRef.current === 'listening') {
          e.preventDefault();
          cancelRecording();
        } else if (phaseRef.current === 'done' || phaseRef.current === 'error') {
          setPhase('idle');
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!hotkeyHeldRef.current) return;
      const releasedChordKey =
        e.code === 'KeyG' ||
        e.key === 'Control' ||
        e.key === 'Shift' ||
        e.key === 'Meta' ||
        !(e.ctrlKey || e.metaKey) ||
        !e.shiftKey;

      if (!releasedChordKey) return;

      hotkeyHeldRef.current = false;
      const heldMs = Date.now() - hotkeyPressedAtRef.current;

      // Held >= 320ms => Push-to-Talk: user finished speaking and released the shortcut -> process!
      if (heldMs >= 320) {
        if (releaseDelayRef.current) window.clearTimeout(releaseDelayRef.current);
        releaseDelayRef.current = window.setTimeout(() => {
          releaseDelayRef.current = null;
          stopAndProcess();
        }, 220);
      } else {
        // Quick tap => switch hint to tap-to-stop hands-free mode
        setHoldHint('tap');
      }
    };

    const onBlur = () => {
      if (hotkeyHeldRef.current && phaseRef.current === 'listening') {
        hotkeyHeldRef.current = false;
        stopAndProcess();
      }
    };

    const onCustomTrigger = () => {
      if (phaseRef.current === 'listening') {
        stopAndProcess();
      } else if (phaseRef.current !== 'processing') {
        void startRecording('button');
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('axiom:trigger-voice-pill', onCustomTrigger);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('axiom:trigger-voice-pill', onCustomTrigger);
    };
  }, [startRecording, stopAndProcess, cancelRecording]);

  useEffect(() => {
    return () => {
      cleanupAudioHardware();
    };
  }, [cleanupAudioHardware]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <AnimatePresence>
      {phase !== 'idle' && (
        <div className="no-print pointer-events-none fixed inset-x-0 bottom-5 z-[70] flex flex-col items-center gap-2.5 px-4">
          {/* Floating Live Transcript / AI Result / Error Panel directly above the capsule */}
          <AnimatePresence mode="wait">
            {phase === 'listening' && (
              <motion.div
                key="voice-caption"
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={{ duration: 0.16 }}
                className="pointer-events-auto max-w-md rounded-2xl border border-subtle bg-surface/95 px-4 py-2 text-center shadow-lg backdrop-blur-xl"
              >
                {liveTranscript ? (
                  <p className="line-clamp-2 text-[12.5px] font-medium text-primary">
                    “{liveTranscript}”
                  </p>
                ) : (
                  <p className="flex items-center justify-center gap-2 text-[12px] font-medium text-secondary">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--accent-rose)]" />
                    <span>
                      {holdHint === 'hold'
                        ? 'Listening… release Ctrl+Shift+G when done'
                        : 'Listening… click ■ or press Ctrl+Shift+G to send'}
                    </span>
                    <span className="font-mono text-[11px] text-muted">
                      {formatTimer(elapsedSec)}
                    </span>
                  </p>
                )}
              </motion.div>
            )}

            {phase === 'done' && (
              <motion.div
                key="voice-result"
                initial={{ opacity: 0, y: 14, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                className="axiom-panel pointer-events-auto w-full max-w-lg overflow-hidden border border-strong shadow-2xl"
              >
                <div className="axiom-sidebar flex items-center justify-between px-4 py-2.5">
                  <span className="flex items-center gap-2 text-[12.5px] font-bold text-white">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--sidebar-spark)]" />
                    <span>akademiai Voice Co-Pilot</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPhase('idle');
                        openAiDrawer();
                      }}
                      className="rounded-lg bg-white/12 px-2 py-1 text-[11px] font-semibold text-white/90 transition-colors hover:bg-white/22"
                    >
                      Open Co-Pilot
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhase('idle')}
                      className="rounded-lg p-1 text-white/75 transition-colors hover:bg-white/15 hover:text-white"
                      aria-label="Close voice response"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="max-h-[260px] space-y-2.5 overflow-y-auto p-4">
                  {resultHeard && (
                    <div className="rounded-xl border border-subtle bg-canvas px-3 py-1.5 text-[11.5px] text-secondary">
                      <span className="font-semibold text-muted">Heard: </span>
                      <span className="italic text-primary">“{resultHeard}”</span>
                    </div>
                  )}
                  {resultReceipts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {resultReceipts.map((r, idx) => (
                        <div
                          key={idx}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                            r.ok
                              ? 'border-[var(--accent-emerald)]/30 bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                              : 'border-[var(--accent-rose)]/30 bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                          }`}
                        >
                          {r.ok ? (
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                          ) : (
                            <XCircle className="h-3 w-3 shrink-0" />
                          )}
                          <span>{r.label}</span>
                          {r.navigateTo && (
                            <button
                              type="button"
                              onClick={() => {
                                if (r.calendarSubView) setCalendarSubView(r.calendarSubView);
                                navigate(r.navigateTo!);
                              }}
                              className="ml-0.5 inline-flex items-center underline"
                            >
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <MarkdownView content={resultReply} className="text-[13px]" />
                </div>

                <div className="flex items-center justify-between border-t border-subtle bg-canvas/80 px-4 py-2 text-[11px] text-muted">
                  <span>Hold Ctrl+Shift+G to speak again</span>
                  <button
                    type="button"
                    onClick={() => void startRecording('button')}
                    className="flex items-center gap-1 font-semibold text-[var(--accent-cobalt)] hover:underline"
                  >
                    <Mic className="h-3 w-3" />
                    <span>Speak again</span>
                  </button>
                </div>
              </motion.div>
            )}

            {phase === 'error' && (
              <motion.div
                key="voice-error"
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                className="pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl border border-[var(--accent-rose)]/35 bg-surface px-4 py-2.5 shadow-xl"
              >
                <XCircle className="h-4 w-4 shrink-0 text-[var(--accent-rose)]" />
                <span className="text-[12.5px] font-medium text-primary">{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => setPhase('idle')}
                  className="rounded-lg p-1 text-muted hover:bg-elevated hover:text-primary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Compact Palette-Matched Floating Voice Capsule Pill (Listening & Processing) */}
          {(phase === 'listening' || phase === 'processing') && (
            <motion.div
              key="voice-capsule"
              initial={{ opacity: 0, y: 20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className="axiom-sidebar pointer-events-auto flex h-[54px] items-center gap-3.5 rounded-full border border-white/18 px-2.5 shadow-[0_18px_48px_-10px_rgba(0,0,0,0.48)] ring-2 ring-[var(--accent-cobalt)]/35 backdrop-blur-xl"
            >
              {/* Left Circular Cancel Button (X) */}
              <button
                type="button"
                onClick={cancelRecording}
                disabled={phase === 'processing'}
                title="Cancel (Esc)"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/14 text-white/90 transition-all duration-150 hover:scale-105 hover:bg-white/24 hover:text-white active:scale-95 disabled:opacity-35"
              >
                <X className="h-4 w-4" />
              </button>

              {/* Center Live Audio Waveform Bars OR AI Processing Indicator */}
              {phase === 'listening' ? (
                <div
                  className="flex h-8 min-w-[116px] items-center justify-center gap-[5px] px-1"
                  aria-label="Live microphone waveform"
                >
                  {bars.map((h, idx) => {
                    const dist = Math.abs(idx - Math.floor(BAR_COUNT / 2));
                    const isCenter = dist <= 2;
                    return (
                      <span
                        key={idx}
                        style={{
                          height: `${h}px`,
                          backgroundColor: isCenter ? 'var(--sidebar-spark)' : 'rgba(255,255,255,0.52)',
                        }}
                        className="w-[3.5px] rounded-full transition-[height] duration-75 ease-out"
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="flex min-w-[164px] items-center justify-center gap-2 px-2 text-[12.5px] font-semibold text-white">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--sidebar-spark)]" />
                  <span>Processing request…</span>
                </div>
              )}

              {/* Right Circular Stop & Send Button (Palette Accent Square) */}
              <button
                type="button"
                onClick={stopAndProcess}
                disabled={phase === 'processing'}
                title="Finish speaking & run AI"
                className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-rose)] text-white shadow-md transition-all duration-150 hover:scale-105 hover:brightness-110 active:scale-95 disabled:opacity-45"
              >
                {phase === 'listening' && (
                  <span className="absolute inset-0 animate-ping rounded-full bg-[var(--accent-rose)] opacity-35" />
                )}
                <span className="relative h-3 w-3 rounded-[3px] bg-white" />
              </button>
            </motion.div>
          )}
        </div>
      )}
    </AnimatePresence>
  );
}
