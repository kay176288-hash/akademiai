import {
  ImagePlus,
  Loader2,
  Maximize2,
  Minus,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MarkdownView } from '../../components/MarkdownView';
import { answerChatAiMention } from '../../services/aiEngine';
import {
  sendChatMessage,
  subscribeChatMessages,
  toMillis,
} from '../../services/firestoreService';
import { uploadSparkSafeImage } from '../../services/mediaService';
import { useCampusStore } from '../../store/useCampusStore';
import type { ChatMessage, ChatRoom } from '../../types';

interface FloatingMiniChatProps {
  room: ChatRoom;
  onClose: () => void;
  onExpandFull: () => void;
}

export function FloatingMiniChat({ room, onClose, onExpandFull }: FloatingMiniChatProps) {
  const { authUid, userProfile, aiSettings, tripGroqCircuitBreaker, pushToast } = useCampusStore();

  const [minimized, setMinimized] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<{ file: File; previewUrl: string } | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsub = subscribeChatMessages(room.id, setMessages);
    return () => unsub();
  }, [room.id]);

  useEffect(() => {
    if (!minimized) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, aiThinking, minimized]);

  useEffect(() => {
    return () => {
      if (pendingPhoto?.previewUrl) URL.revokeObjectURL(pendingPhoto.previewUrl);
    };
  }, [pendingPhoto]);

  const roomName =
    room.type === 'study_group'
      ? room.name
      : room.participantsMeta.find((p) => p.uid !== authUid)?.name || room.name;

  const stagePhoto = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const previewUrl = URL.createObjectURL(file);
    setPendingPhoto((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return { file, previewUrl };
    });
  };

  const clearPhoto = () => {
    setPendingPhoto((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !userProfile) return;
    const text = draft.trim();
    const photo = pendingPhoto?.file ?? null;
    if (!text && !photo) return;

    setDraft('');
    clearPhoto();
    setSending(true);
    try {
      let imageUrl: string | null = null;
      if (photo) {
        const safeName = photo.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const up = await uploadSparkSafeImage(photo, `chat/${room.id}/${Date.now()}_${safeName}`);
        imageUrl = up.url;
      }

      await sendChatMessage({
        chatId: room.id,
        senderUid: authUid,
        senderName: userProfile.name,
        content: text,
        imageUrl,
      });

      if (text.toLowerCase().startsWith('@ai ')) {
        const q = text.slice(4).trim();
        if (q) {
          setAiThinking(true);
          try {
            const aiRes = await answerChatAiMention({
              roomName,
              recentMessages: messages,
              userQuestion: q,
              settings: aiSettings,
              onCircuitTrip: tripGroqCircuitBreaker,
            });
            await sendChatMessage({
              chatId: room.id,
              senderUid: authUid,
              senderName: 'akademiai AI',
              isAi: true,
              content: aiRes.data,
            });
          } finally {
            setAiThinking(false);
          }
        }
      }
    } catch (err) {
      pushToast({
        title: 'Message failed',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="no-print fixed bottom-0 right-5 z-40 w-[340px] max-w-[calc(100vw-24px)] overflow-hidden rounded-t-2xl border border-b-0 border-strong bg-surface shadow-2xl">
      {/* Messenger Dock Header */}
      <div
        onClick={() => setMinimized((m) => !m)}
        className="axiom-sidebar flex cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5"
      >
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
            <Users className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[13px] font-bold text-white">{roomName}</div>
            <div className="text-[10.5px] text-white/70">
              {room.participantUids.length} member{room.participantUids.length === 1 ? '' : 's'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={onExpandFull}
            className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white"
            title="Open Full Messenger"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white"
            title={minimized ? 'Restore' : 'Minimize'}
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white"
            title="Close chat"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <>
          <div className="h-[300px] space-y-2.5 overflow-y-auto bg-canvas p-3">
            {messages.length === 0 ? (
              <div className="py-12 text-center text-[12px] text-muted">
                Send a message, drop a photo, or type <span className="font-mono">@ai</span>!
              </div>
            ) : (
              messages.slice(-30).map((m) => {
                const isMine = m.senderUid === authUid && !m.isAi;
                return (
                  <div key={m.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3 py-2 text-[12.5px] ${
                        m.isAi
                          ? 'border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)] text-primary'
                          : isMine
                            ? 'bg-[var(--accent-cobalt)] text-white'
                            : 'border border-subtle bg-surface text-primary'
                      }`}
                    >
                      {!isMine && (
                        <div className="mb-0.5 flex items-center gap-1 text-[10px] font-bold opacity-75">
                          {m.isAi && <Sparkles className="h-2.5 w-2.5" />}
                          <span>{m.isAi ? 'akademiai AI' : m.senderName}</span>
                        </div>
                      )}
                      {m.imageUrl && (
                        <img
                          src={m.imageUrl}
                          alt="Attachment"
                          className="mb-1.5 max-h-40 rounded-lg object-cover"
                        />
                      )}
                      {m.content &&
                        (m.isAi ? (
                          <MarkdownView content={m.content} className="text-[12px]" />
                        ) : (
                          <p className="whitespace-pre-wrap leading-snug">{m.content}</p>
                        ))}
                      <div className="mt-0.5 text-right font-mono text-[9px] opacity-65">
                        {new Date(toMillis(m.createdAt)).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            {aiThinking && (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-cobalt)]">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>@ai is replying...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {pendingPhoto && (
            <div className="flex items-center gap-2 border-t border-subtle bg-canvas px-3 py-1.5">
              <img
                src={pendingPhoto.previewUrl}
                alt=""
                className="h-9 w-9 rounded-md object-cover"
              />
              <span className="flex-1 truncate text-[11px] text-secondary">
                {pendingPhoto.file.name || 'Photo attached'}
              </span>
              <button onClick={clearPhoto} className="text-muted hover:text-primary">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={handleSend}
            className="flex items-center gap-1.5 border-t border-subtle bg-surface p-2"
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) stagePhoto(f);
                e.target.value = '';
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-secondary hover:bg-elevated hover:text-[var(--accent-cobalt)]"
              title="Attach photo"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onPaste={(e) => {
                const img = Array.from(e.clipboardData?.items || []).find((i) =>
                  i.type.startsWith('image/')
                );
                const f = img?.getAsFile();
                if (f) {
                  e.preventDefault();
                  stagePhoto(f);
                }
              }}
              disabled={sending}
              placeholder="Write a message..."
              className="flex-1 rounded-full border border-subtle bg-canvas px-3 py-1.5 text-[12.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || (!draft.trim() && !pendingPhoto)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-cobalt)] text-white disabled:opacity-40"
              title="Send"
            >
              {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
