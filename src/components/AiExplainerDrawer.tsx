import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  BookMarked,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Send,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { generateConceptDiagram } from '../services/aiEngine';
import { runCopilotTurn, type CopilotTurnMessage } from '../services/copilotAgent';
import { createNote } from '../services/firestoreService';
import { useCampusStore } from '../store/useCampusStore';
import { extractStudyMaterialFromFile } from '../utils/fileExtractor';
import { getLanguageSpec, translate } from '../utils/i18n';
import { MarkdownView } from './MarkdownView';

interface WebSpeechRecognitionEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
interface WebSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: WebSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const ROUTE_LABELS: Record<string, string> = {
  command: 'Dashboard',
  studio: 'Visual Study Studio',
  calendar: 'Calendar & Timetable',
  notes: 'Subjects & Notes',
  library: 'My Library',
  projects: 'Project Vault',
  rooms: 'Rooms & Study Calls',
  community: 'Rooms & Study Calls',
  profile: 'My Portfolio & Profile',
};

export function AiExplainerDrawer() {
  const {
    aiDrawerOpen,
    aiDrawerPayload,
    closeAiDrawer,
    openAiDrawer,
    activeRoute,
    navigate,
    setCalendarSubView,
    authUid,
    subjects,
    aiSettings,
    language,
    pushToast,
  } = useCampusStore();

  const [messages, setMessages] = useState<CopilotTurnMessage[]>([]);
  const [input, setInput] = useState('');
  const [contextTitle, setContextTitle] = useState('');
  const [contextText, setContextText] = useState('');

  // Unified file attachment (Images, PDFs, DOCX, PPTX, TXT/MD/CSV/JSON/Code)
  const [attachedFile, setAttachedFile] = useState<{
    name: string;
    kind: 'image' | 'pdf' | 'docx' | 'pptx' | 'text';
    previewDataUrl?: string;
    mimeType?: string;
    base64Data?: string;
    extractedText?: string;
  } | null>(null);
  const [extractingFile, setExtractingFile] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Voice recording
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<WebSpeechRecognition | null>(null);
  const recTimerRef = useRef<number | null>(null);

  // Busy states
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [diagramBusyId, setDiagramBusyId] = useState<string | null>(null);

  // Cmd/Ctrl + J global shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        if (aiDrawerOpen) closeAiDrawer();
        else openAiDrawer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aiDrawerOpen, closeAiDrawer, openAiDrawer]);

  // Hydrate incoming context/prompt when opened from Note highlight, Help button, or Timetable Import
  useEffect(() => {
    if (!aiDrawerOpen || !aiDrawerPayload) return;
    if (aiDrawerPayload.contextTitle) setContextTitle(aiDrawerPayload.contextTitle);
    if (aiDrawerPayload.contextText) setContextText(aiDrawerPayload.contextText);
    if (aiDrawerPayload.presetPrompt) setInput(aiDrawerPayload.presetPrompt);
    if (aiDrawerPayload.mode === 'vision') {
      // Gently prompt user to drop or choose an image
      window.setTimeout(() => fileRef.current?.click(), 180);
    }
  }, [aiDrawerOpen, aiDrawerPayload]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const attachAnyFile = async (file: File) => {
    setExtractingFile(true);
    try {
      const extracted = await extractStudyMaterialFromFile(file, {
        aiSettings,
        extractTextWithAi: false,
        maxChars: 9000,
      });
      setAttachedFile({
        name: extracted.title,
        kind: extracted.kind,
        previewDataUrl: extracted.imagePreviewDataUrl,
        mimeType: extracted.rawMediaPart?.mimeType,
        base64Data: extracted.rawMediaPart?.data,
        extractedText:
          extracted.kind === 'text' || extracted.kind === 'docx' || extracted.kind === 'pptx'
            ? extracted.text
            : undefined,
      });
    } catch (err) {
      pushToast({
        title: 'Could not attach file',
        detail: err instanceof Error ? err.message : 'Try PDF, DOCX, image, TXT, MD, or code.',
        tone: 'error',
      });
    } finally {
      setExtractingFile(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const f = items[i].getAsFile();
        if (f) {
          e.preventDefault();
          void attachAnyFile(f);
        }
        break;
      }
    }
  };

  const submitTurn = async (opts?: {
    overrideText?: string;
    audio?: { base64: string; mimeType: string };
  }) => {
    const text = (opts?.overrideText ?? input).trim();
    if (sending) return;
    if (!text && !attachedFile && !opts?.audio && !contextText) return;

    const currentFile = attachedFile;
    const userMsg: CopilotTurnMessage = {
      id: `u_${Date.now().toString(36)}`,
      role: 'user',
      text:
        text ||
        (opts?.audio
          ? 'Voice message'
          : currentFile
            ? `Attached file: ${currentFile.name}`
            : 'Help me with the attached context.'),
      imagePreview: currentFile?.previewDataUrl,
      fileBadge: currentFile && !currentFile.previewDataUrl ? currentFile.name : undefined,
      isVoice: Boolean(opts?.audio),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setAttachedFile(null);
    setSending(true);

    try {
      const mergedContextTitle = currentFile?.extractedText
        ? currentFile.name
        : contextTitle || (currentFile?.kind === 'pdf' ? currentFile.name : undefined);
      const mergedContextText = currentFile?.extractedText
        ? [contextText, currentFile.extractedText].filter(Boolean).join('\n\n')
        : contextText || undefined;

      const result = await runCopilotTurn({
        userMessage: text,
        history: messages,
        contextTitle: mergedContextTitle,
        contextText: mergedContextText,
        imageBase64: currentFile?.kind === 'image' ? currentFile.base64Data : undefined,
        imageMimeType: currentFile?.kind === 'image' ? currentFile.mimeType : undefined,
        documentBase64: currentFile?.kind === 'pdf' ? currentFile.base64Data : undefined,
        documentMimeType: currentFile?.kind === 'pdf' ? currentFile.mimeType : undefined,
        audioBase64: opts?.audio?.base64,
        audioMimeType: opts?.audio?.mimeType,
      });

      const assistantMsg: CopilotTurnMessage = {
        id: `a_${Date.now().toString(36)}`,
        role: 'assistant',
        text: result.reply,
        receipts: result.receipts,
        suggestedFollowUps: result.suggestedFollowUps,
      };

      setMessages((prev) => [...prev, assistantMsg]);

      const okReceipts = result.receipts.filter((r) => r.ok);
      if (okReceipts.length > 0) {
        pushToast({
          title: `Co-Pilot applied ${okReceipts.length} change${okReceipts.length === 1 ? '' : 's'}`,
          detail: okReceipts.map((r) => r.label).join(' · '),
          tone: 'success',
        });
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Something went wrong.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now().toString(36)}`,
          role: 'assistant',
          text: `I couldn't complete that right now (${errMsg}). Please try again in a moment.`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const startVoice = async () => {
    if (recording || sending) return;
    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
        const recorder = mime
          ? new MediaRecorder(stream, { mimeType: mime })
          : new MediaRecorder(stream);
        audioChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          if (recTimerRef.current) window.clearInterval(recTimerRef.current);
          setRecording(false);
          const blob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          if (blob.size < 250) {
            pushToast({ title: 'Hold slightly longer while speaking', tone: 'warning' });
            return;
          }
          const reader = new FileReader();
          reader.onloadend = () => {
            const url = String(reader.result || '');
            const base64 = url.includes(',') ? url.split(',')[1] : url;
            const cleanMime = (blob.type || 'audio/webm').split(';')[0].trim() || 'audio/webm';
            void submitTurn({ audio: { base64, mimeType: cleanMime } });
          };
          reader.readAsDataURL(blob);
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
        setRecording(true);
        setRecSec(0);
        recTimerRef.current = window.setInterval(() => setRecSec((s) => s + 1), 1000);
        return;
      } catch {
        // Fallback to Web Speech API
      }
    }

    const Ctor =
      (window as unknown as { SpeechRecognition?: new () => WebSpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => WebSpeechRecognition })
        .webkitSpeechRecognition;

    if (Ctor) {
      const rec = new Ctor();
      rec.lang = getLanguageSpec(language).speechLocale || 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript) void submitTurn({ overrideText: transcript });
      };
      rec.onerror = () => setRecording(false);
      rec.onend = () => setRecording(false);
      speechRecRef.current = rec;
      rec.start();
      setRecording(true);
    } else {
      pushToast({ title: 'Microphone unavailable in this browser', tone: 'warning' });
    }
  };

  const stopVoice = () => {
    if (!recording) return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else if (speechRecRef.current) {
      speechRecRef.current.stop();
      setRecording(false);
    }
  };

  const handleSaveMessageToNotes = async (msg: CopilotTurnMessage) => {
    if (!authUid) return;
    setSavingNoteId(msg.id);
    try {
      const firstLine = msg.text.replace(/[#*`]/g, '').split('\n')[0]?.slice(0, 56) || 'Co-Pilot Note';
      await createNote(authUid, {
        subjectId: subjects[0]?.id || '',
        title: firstLine,
        contentMarkdown: msg.text,
        tags: ['copilot'],
      });
      pushToast({ title: 'Saved to Subjects & Notes', detail: firstLine, tone: 'success' });
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleAttachDiagram = async (msg: CopilotTurnMessage) => {
    setDiagramBusyId(msg.id);
    try {
      const topic = msg.text.replace(/[#*`]/g, '').slice(0, 100);
      const res = await generateConceptDiagram(topic, aiSettings);
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, diagram: res.data } : m))
      );
    } catch (err) {
      pushToast({
        title: 'Diagram unavailable',
        detail: err instanceof Error ? err.message : 'Try again later.',
        tone: 'warning',
      });
    } finally {
      setDiagramBusyId(null);
    }
  };

  const pageLabel = ROUTE_LABELS[activeRoute] || 'Workspace';

  return (
    <AnimatePresence>
      {aiDrawerOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="no-print fixed inset-0 z-[60] flex justify-end bg-black/50"
          onClick={closeAiDrawer}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) void attachAnyFile(f);
            }}
            className="flex h-full w-full max-w-xl flex-col border-l border-subtle bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-subtle px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[var(--accent-cobalt)] text-white shadow-xs">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-[15px] font-extrabold text-primary">
                      akademiai Co-Pilot
                    </h2>
                    <span className="rounded bg-[var(--accent-emerald-soft)] px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-[var(--accent-emerald)]">
                      Full Workspace Control
                    </span>
                  </div>
                  <p className="font-mono text-[10.5px] text-muted">
                    Viewing: {pageLabel} · Can edit, import photos & explain anything
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <button
                    onClick={() => setMessages([])}
                    className="rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-primary"
                    title="Clear conversation"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  onClick={closeAiDrawer}
                  className="rounded-lg p-1.5 text-secondary hover:bg-elevated"
                  aria-label="Close Co-Pilot"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Attached Context Bar (from Highlight-to-Explain in Notes) */}
            {contextText && (
              <div className="border-b border-subtle bg-[var(--accent-cobalt-soft)]/70 px-5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase text-[var(--accent-cobalt)]">
                    Attached Context {contextTitle ? `· ${contextTitle}` : ''}
                  </span>
                  <button
                    onClick={() => {
                      setContextText('');
                      setContextTitle('');
                    }}
                    className="text-[11px] font-semibold text-secondary hover:text-primary"
                  >
                    Remove
                  </button>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[12px] text-primary">{contextText}</p>
              </div>
            )}

            {/* Conversation Feed */}
            <div className="flex-1 space-y-4 overflow-y-auto bg-canvas/60 p-5">
              {messages.length === 0 ? (
                <div className="space-y-5 py-4">
                  <div className="text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--accent-cobalt)]/30 bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                      <Sparkles className="h-6 w-6" />
                    </div>
                    <h3 className="mt-3 font-display text-[17px] font-extrabold text-primary">
                      Ask me anything—or tell me what to update
                    </h3>
                    <p className="mx-auto mt-1 max-w-md text-[12.5px] leading-relaxed text-secondary">
                      I can import your school timetable from a screenshot, create tasks & notes, manage deadlines, explain homework, or explain what any button in akademiai does.
                    </p>
                  </div>

                  {/* Quick Smart Starter Cards */}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      onClick={() => {
                        setInput('Here is my school weekly timetable—please import all my classes into my Class Timetable and add my subjects.');
                        fileRef.current?.click();
                      }}
                      className="axiom-card flex items-start gap-2.5 p-3 text-left transition-colors hover:border-[var(--accent-cobalt)]"
                    >
                      <CalendarPlus className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-cobalt)]" />
                      <div>
                        <div className="text-[12.5px] font-bold text-primary">
                          Import Timetable from Photo
                        </div>
                        <div className="text-[11px] text-secondary">
                          Upload a schedule screenshot & auto-fill your calendar
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() =>
                        void submitTurn({
                          overrideText: `Explain how the "${pageLabel}" page works and what every button here does in simple terms.`,
                        })
                      }
                      className="axiom-card flex items-start gap-2.5 p-3 text-left transition-colors hover:border-[var(--accent-cobalt)]"
                    >
                      <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-emerald)]" />
                      <div>
                        <div className="text-[12.5px] font-bold text-primary">
                          Explain This Page ({pageLabel})
                        </div>
                        <div className="text-[11px] text-secondary">
                          Plain-English walkthrough of buttons & features
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() =>
                        setInput(
                          'Add 3 high-priority study tasks for this week and start a 25-minute focus timer.'
                        )
                      }
                      className="axiom-card flex items-start gap-2.5 p-3 text-left transition-colors hover:border-[var(--accent-cobalt)]"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-orange)]" />
                      <div>
                        <div className="text-[12.5px] font-bold text-primary">
                          Manage Tasks & Deadlines
                        </div>
                        <div className="text-[11px] text-secondary">
                          Add, update, or organize tasks, events & targets
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => setInput('Help me understand ')}
                      className="axiom-card flex items-start gap-2.5 p-3 text-left transition-colors hover:border-[var(--accent-cobalt)]"
                    >
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
                      <div>
                        <div className="text-[12.5px] font-bold text-primary">
                          Study, Solve or Review Essays
                        </div>
                        <div className="text-[11px] text-secondary">
                          Ask by text, screenshot photo, or hold-to-speak voice
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[92%] rounded-[13px] px-4 py-3 ${
                        msg.role === 'user'
                          ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                          : 'border border-subtle bg-surface text-primary shadow-xs'
                      }`}
                    >
                      {msg.imagePreview && (
                        <img
                          src={msg.imagePreview}
                          alt="Attached screenshot"
                          className="mb-2.5 max-h-48 rounded-lg border border-white/15 object-contain"
                        />
                      )}
                      {msg.fileBadge && (
                        <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-[11.5px] font-semibold">
                          <FileText className="h-3.5 w-3.5" />
                          <span className="truncate max-w-[260px]">{msg.fileBadge}</span>
                        </div>
                      )}

                      {msg.role === 'user' ? (
                        <p className="whitespace-pre-wrap text-[13px] leading-relaxed">
                          {msg.isVoice && '🎙️ '}
                          {msg.text}
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {/* Live Executed Workspace Action Receipts */}
                          {msg.receipts && msg.receipts.length > 0 && (
                            <div className="space-y-1.5">
                              {msg.receipts.map((rec, i) => (
                                <div
                                  key={i}
                                  className={`flex items-center justify-between gap-2 rounded-[9px] border px-3 py-2 text-[12px] ${
                                    rec.ok
                                      ? 'border-[var(--accent-emerald)]/35 bg-[var(--accent-emerald-soft)] text-primary'
                                      : 'border-[var(--accent-rose)]/35 bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                                  }`}
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    {rec.ok ? (
                                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-emerald)]" />
                                    ) : (
                                      <XCircle className="h-4 w-4 shrink-0 text-[var(--accent-rose)]" />
                                    )}
                                    <div className="min-w-0">
                                      <div className="font-semibold">{rec.label}</div>
                                      {rec.detail && (
                                        <div className="truncate font-mono text-[10.5px] text-secondary">
                                          {rec.detail}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  {rec.navigateTo && (
                                    <button
                                      onClick={() => {
                                        if (rec.calendarSubView) {
                                          setCalendarSubView(rec.calendarSubView);
                                        }
                                        navigate(rec.navigateTo!);
                                        closeAiDrawer();
                                      }}
                                      className="flex shrink-0 items-center gap-0.5 rounded-md bg-surface px-2 py-1 font-mono text-[10.5px] font-bold text-[var(--accent-cobalt)] hover:underline"
                                    >
                                      <span>View</span>
                                      <ArrowUpRight className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          <MarkdownView content={msg.text} />

                          {/* Optional Visual Diagram */}
                          {msg.diagram && (
                            <div className="rounded-lg border border-subtle bg-canvas p-2.5">
                              {msg.diagram.kind === 'image' ? (
                                <img
                                  src={msg.diagram.data}
                                  alt={msg.diagram.caption}
                                  className="mx-auto max-h-60 rounded object-contain"
                                />
                              ) : (
                                <div
                                  className="w-full overflow-hidden rounded"
                                  dangerouslySetInnerHTML={{ __html: msg.diagram.data }}
                                />
                              )}
                              <div className="mt-1 font-mono text-[10px] text-muted">
                                {msg.diagram.caption}
                              </div>
                            </div>
                          )}

                          {/* Message Actions */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-2">
                            <span className="text-[10.5px] font-medium text-muted">
                              akademiai Co-Pilot
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => {
                                  void navigator.clipboard?.writeText(msg.text);
                                  setCopiedId(msg.id);
                                  window.setTimeout(() => setCopiedId(null), 1500);
                                }}
                                className="flex items-center gap-1 rounded border border-subtle bg-canvas px-2 py-0.5 text-[10.5px] font-medium text-secondary hover:text-primary"
                              >
                                {copiedId === msg.id ? (
                                  <Check className="h-3 w-3 text-[var(--accent-emerald)]" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                                <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                              </button>
                              <button
                                onClick={() => void handleAttachDiagram(msg)}
                                disabled={diagramBusyId === msg.id}
                                className="flex items-center gap-1 rounded border border-subtle bg-canvas px-2 py-0.5 text-[10.5px] font-medium text-secondary hover:text-primary disabled:opacity-50"
                              >
                                {diagramBusyId === msg.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <ImageIcon className="h-3 w-3" />
                                )}
                                <span>Diagram</span>
                              </button>
                              <button
                                onClick={() => void handleSaveMessageToNotes(msg)}
                                disabled={savingNoteId === msg.id}
                                className="flex items-center gap-1 rounded border border-[var(--accent-emerald)]/40 bg-[var(--accent-emerald-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent-emerald)]"
                              >
                                <BookMarked className="h-3 w-3" />
                                <span>Save Note</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Smart Suggested Follow-up Chips */}
                    {msg.role === 'assistant' &&
                      msg.suggestedFollowUps &&
                      msg.suggestedFollowUps.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {msg.suggestedFollowUps.map((chip, idx) => (
                            <button
                              key={idx}
                              onClick={() => void submitTurn({ overrideText: chip })}
                              disabled={sending}
                              className="rounded-full border border-subtle bg-surface px-2.5 py-1 text-[11px] font-medium text-secondary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                ))
              )}

              {sending && (
                <div className="flex items-center gap-2 rounded-[11px] border border-subtle bg-surface px-3.5 py-2.5 text-[12.5px] text-secondary">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-cobalt)]" />
                  <span>Co-Pilot is reading your request & updating your workspace...</span>
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Unified All-In-One Composer (Text + Any File Drop/Paste + Voice Mic) */}
            <div className="border-t border-subtle bg-surface p-4">
              {attachedFile && (
                <div className="mb-2.5 flex items-center justify-between gap-2 rounded-[10px] border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)]/50 p-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {attachedFile.previewDataUrl ? (
                      <img
                        src={attachedFile.previewDataUrl}
                        alt="Attachment preview"
                        className="h-11 w-14 shrink-0 rounded-md border border-subtle object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-subtle bg-surface text-[var(--accent-cobalt)]">
                        <FileText className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-semibold text-primary">
                        {attachedFile.name}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--accent-cobalt)]">
                        {attachedFile.kind === 'image'
                          ? 'High-clarity Vision ready · Ask me to import, read, or solve it'
                          : attachedFile.kind === 'pdf'
                            ? 'PDF attached · Ask me to summarize, quiz, or create notes'
                            : 'Document text loaded · Ready for Co-Pilot'}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => setAttachedFile(null)}
                    className="rounded p-1 text-secondary hover:bg-surface hover:text-[var(--accent-rose)]"
                    title="Remove file"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <div className="rounded-[12px] border border-strong bg-canvas p-2 focus-within:border-[var(--accent-cobalt)]">
                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onPaste={handlePaste}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void submitTurn();
                    }
                  }}
                  disabled={sending || recording}
                  placeholder="Ask anything, attach a PDF/DOCX/image/code file, or tell me what to create..."
                  className="w-full resize-none bg-transparent px-2 py-1 text-[13px] leading-relaxed text-primary placeholder:text-muted focus:outline-none"
                />

                <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-subtle/70 pt-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      disabled={sending || extractingFile}
                      className="flex items-center gap-1.5 rounded-lg border border-subtle bg-surface px-2.5 py-1.5 text-[11.5px] font-semibold text-secondary transition-colors hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]/50 hover:text-[var(--accent-cobalt)]"
                      title="Attach PDF, Word doc, slides, screenshot, or text/code file"
                    >
                      {extractingFile ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-cobalt)]" />
                      ) : (
                        <Paperclip className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                      )}
                      <span>{extractingFile ? 'Reading...' : translate(language, 'copilot.file')}</span>
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*,.pdf,.docx,.pptx,.xlsx,.txt,.md,.markdown,.csv,.tsv,.json,.xml,.yaml,.yml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.cs,.sql,.tex,.rtf,.log"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void attachAnyFile(f);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />

                    <button
                      type="button"
                      onPointerDown={() => void startVoice()}
                      onPointerUp={stopVoice}
                      onPointerLeave={() => {
                        if (recording) stopVoice();
                      }}
                      disabled={sending}
                      className={`flex select-none items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-all ${
                        recording
                          ? 'border-[var(--accent-rose)] bg-[var(--accent-rose)] text-white'
                          : 'border-subtle bg-surface text-secondary hover:border-strong hover:text-primary'
                      }`}
                      title="Press and hold to talk to Co-Pilot"
                    >
                      {recording ? (
                        <>
                          <MicOff className="h-3.5 w-3.5 animate-pulse" />
                          <span>Release ({recSec}s)</span>
                        </>
                      ) : (
                        <>
                          <Mic className="h-3.5 w-3.5 text-[var(--accent-orange)]" />
                          <span>Hold Mic</span>
                        </>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={sending || (!input.trim() && !attachedFile && !contextText)}
                    onClick={() => void submitTurn()}
                    className="flex items-center gap-1.5 rounded-[9px] bg-[var(--accent-cobalt)] px-4 py-1.5 text-[12.5px] font-semibold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-40"
                  >
                    {sending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>{translate(language, 'common.send')}</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
