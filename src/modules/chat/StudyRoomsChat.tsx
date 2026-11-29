import {
  BookMarked,
  BookOpen,
  CalendarDays,
  Download,
  FolderKanban,
  Hash,
  ImagePlus,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Send,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownView } from '../../components/MarkdownView';
import { answerChatAiMention } from '../../services/aiEngine';
import {
  createOrFindDirectMessage,
  createStudyGroupRoom,
  searchRegisteredStudents,
  sendChatMessage,
  subscribeChatMessages,
  toMillis,
} from '../../services/firestoreService';
import { uploadSparkSafeImage } from '../../services/mediaService';
import { useCampusStore } from '../../store/useCampusStore';
import type { CampusUser, ChatMessage, SharedCardPayload } from '../../types';

function readFileAsBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      const comma = str.indexOf(',');
      resolve({
        base64: comma >= 0 ? str.slice(comma + 1) : str,
        mimeType: file.type || 'image/jpeg',
      });
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

export function StudyRoomsChat({ embedded = false }: { embedded?: boolean }) {
  const {
    authUid,
    userProfile,
    chatRooms,
    activeChatId,
    setActiveChatId,
    myProjects,
    notes,
    myLibrary,
    events,
    aiSettings,
    tripGroqCircuitBreaker,
    navigate,
    setActiveNoteId,
    setActiveLibraryItemId,
    openPublicProfile,
    pushToast,
  } = useCampusStore();

  const [roomFilter, setRoomFilter] = useState<'all' | 'dm' | 'study_group'>('all');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);

  // Photo attachment state (file picker, paste, or drag-and-drop)
  const [pendingPhoto, setPendingPhoto] = useState<{ file: File; previewUrl: string } | null>(null);
  const [dragOverChat, setDragOverChat] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Attach Card Popover
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachTab, setAttachTab] = useState<'project' | 'note' | 'library' | 'event'>('project');

  // New Chat / Create Study Group Modal
  const [newRoomOpen, setNewRoomOpen] = useState(false);
  const [newRoomMode, setNewRoomMode] = useState<'dm' | 'study_group'>('dm');
  const [studentQuery, setStudentQuery] = useState('');
  const [studentResults, setStudentResults] = useState<CampusUser[]>([]);
  const [searchingStudents, setSearchingStudents] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupTopic, setGroupTopic] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<CampusUser[]>([]);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (pendingPhoto?.previewUrl) {
        URL.revokeObjectURL(pendingPhoto.previewUrl);
      }
    };
  }, [pendingPhoto]);

  // Close lightbox on Escape
  useEffect(() => {
    if (!lightboxImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxImage]);

  const filteredRooms = useMemo(() => {
    return chatRooms.filter((r) => (roomFilter === 'all' ? true : r.type === roomFilter));
  }, [chatRooms, roomFilter]);

  const activeRoom = useMemo(
    () => chatRooms.find((r) => r.id === activeChatId) ?? filteredRooms[0] ?? null,
    [chatRooms, activeChatId, filteredRooms]
  );

  // Live messages onSnapshot
  useEffect(() => {
    if (!activeRoom) {
      setMessages([]);
      return;
    }
    const unsub = subscribeChatMessages(activeRoom.id, setMessages);
    return () => unsub();
  }, [activeRoom?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, aiThinking]);

  // Search registered students when modal opens or query changes
  useEffect(() => {
    if (!newRoomOpen || !authUid) return;
    let cancelled = false;
    setSearchingStudents(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchRegisteredStudents(studentQuery, authUid);
        if (!cancelled) setStudentResults(res);
      } finally {
        if (!cancelled) setSearchingStudents(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [newRoomOpen, studentQuery, authUid]);

  const getRoomDisplayName = (room: (typeof chatRooms)[number]) => {
    if (room.type === 'study_group') return room.name;
    const other = room.participantsMeta.find((p) => p.uid !== authUid);
    return other ? other.name : room.name;
  };

  const stagePhotoFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      pushToast({ title: 'Only image files can be attached as photos', tone: 'warning' });
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setPendingPhoto((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return { file, previewUrl };
    });
    setAttachOpen(false);
  };

  const clearPendingPhoto = () => {
    setPendingPhoto((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((item) => item.type.startsWith('image/'));
    if (imgItem) {
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        stagePhotoFile(file);
      }
    }
  };

  const handleDropOnChat = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDragOverChat(false);
    const file = Array.from(e.dataTransfer.files || []).find((f) => f.type.startsWith('image/'));
    if (file) stagePhotoFile(file);
  };

  const handleStartDm = async (target: CampusUser) => {
    if (!userProfile) return;
    const chatId = await createOrFindDirectMessage(userProfile, target, chatRooms);
    setActiveChatId(chatId);
    setNewRoomOpen(false);
    pushToast({ title: `Opened DM with ${target.name}`, tone: 'success' });
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !groupName.trim()) return;
    const chatId = await createStudyGroupRoom({
      creator: userProfile,
      name: groupName.trim(),
      topic: groupTopic.trim(),
      members: selectedMembers,
    });
    setActiveChatId(chatId);
    setGroupName('');
    setGroupTopic('');
    setSelectedMembers([]);
    setNewRoomOpen(false);
    pushToast({ title: `Created Study Room "${groupName.trim()}"`, tone: 'success' });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !userProfile || !authUid) return;
    const text = draft.trim();
    const photoToUpload = pendingPhoto?.file ?? null;
    if (!text && !photoToUpload) return;

    setDraft('');
    clearPendingPhoto();
    setSending(true);

    try {
      let uploadedImageUrl: string | null = null;
      let aiImagePayload: { base64: string; mimeType: string } | null = null;

      if (photoToUpload) {
        const safeName = photoToUpload.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const uploaded = await uploadSparkSafeImage(
          photoToUpload,
          `chat/${activeRoom.id}/${Date.now()}_${safeName}`
        );
        uploadedImageUrl = uploaded.url;

        if (text.toLowerCase().startsWith('@ai')) {
          aiImagePayload = await readFileAsBase64(photoToUpload);
        }
      }

      await sendChatMessage({
        chatId: activeRoom.id,
        senderUid: authUid,
        senderName: userProfile.name,
        content: text,
        imageUrl: uploadedImageUrl,
      });

      // Check for @ai in-chat helper invocation (supports text + attached photo!)
      if (text.toLowerCase().startsWith('@ai ') || text.toLowerCase() === '@ai') {
        const aiQuestion = text.replace(/^@ai\s*/i, '').trim();
        if (aiQuestion || aiImagePayload) {
          setAiThinking(true);
          try {
            const aiRes = await answerChatAiMention({
              roomName: getRoomDisplayName(activeRoom),
              recentMessages: messages,
              userQuestion: aiQuestion,
              imageBase64: aiImagePayload?.base64,
              imageMimeType: aiImagePayload?.mimeType,
              settings: aiSettings,
              onCircuitTrip: tripGroqCircuitBreaker,
            });
            await sendChatMessage({
              chatId: activeRoom.id,
              senderUid: authUid,
              senderName: 'akademiai AI',
              isAi: true,
              content: aiRes.data,
            });
          } catch (err) {
            pushToast({
              title: '@ai could not respond',
              detail: err instanceof Error ? err.message : 'Please try again in a moment.',
              tone: 'warning',
            });
          } finally {
            setAiThinking(false);
          }
        }
      }
    } catch (err) {
      pushToast({
        title: 'Could not send message',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setSending(false);
    }
  };

  const handleShareCard = async (card: SharedCardPayload) => {
    if (!activeRoom || !userProfile || !authUid) return;
    await sendChatMessage({
      chatId: activeRoom.id,
      senderUid: authUid,
      senderName: userProfile.name,
      content: `Shared a ${card.type} card:`,
      sharedCard: card,
    });
    setAttachOpen(false);
  };

  const handleClickSharedCard = (card: SharedCardPayload) => {
    if (card.type === 'note') {
      setActiveNoteId(card.refId);
      navigate('notes');
    } else if (card.type === 'library') {
      setActiveLibraryItemId(card.refId);
      navigate('library');
    } else if (card.type === 'project') {
      navigate('projects');
    } else if (card.type === 'event') {
      navigate('calendar');
    }
  };

  return (
    <div
      className={`grid grid-cols-1 md:grid-cols-[288px_1fr] ${
        embedded
          ? 'h-[calc(100vh-126px)] overflow-hidden rounded-2xl border border-subtle shadow-sm'
          : 'h-[calc(100vh-64px)]'
      }`}
    >
      {/* Left Rail: Conversations */}
      <aside className="flex flex-col border-b border-subtle bg-surface md:border-b-0 md:border-r">
        <div className="space-y-2.5 border-b border-subtle p-3.5">
          <div className="flex items-center justify-between">
            <h1 className="font-display text-[15px] font-bold tracking-tight text-primary">
              Study Rooms & DMs
            </h1>
            <button
              onClick={() => setNewRoomOpen(true)}
              className="flex items-center gap-1 rounded-lg bg-[var(--accent-cobalt)] px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:opacity-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-lg border border-subtle bg-elevated p-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'dm', label: 'DMs' },
                { id: 'study_group', label: 'Groups' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setRoomFilter(f.id)}
                className={`rounded-md py-1 text-[11.5px] font-semibold transition-all duration-150 active:scale-[0.98] ${
                  roomFilter === f.id
                    ? 'bg-surface text-primary shadow-xs'
                    : 'text-secondary hover:bg-surface/75 hover:text-[var(--accent-cobalt)] hover:shadow-2xs'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2.5">
          {filteredRooms.length === 0 ? (
            <div className="px-3 py-12 text-center">
              <MessageSquare className="mx-auto h-7 w-7 text-muted" />
              <p className="mt-2 text-[13px] font-semibold text-primary">No rooms yet</p>
              <p className="mt-0.5 text-[11.5px] text-secondary">
                Create a Study Group or DM any classmate by @handle.
              </p>
              <button
                onClick={() => setNewRoomOpen(true)}
                className="mt-3 rounded-lg border border-strong bg-canvas px-3 py-1.5 text-[12px] font-semibold text-primary hover:bg-elevated"
              >
                + Start Chat / Study Room
              </button>
            </div>
          ) : (
            filteredRooms.map((room) => {
              const active = activeRoom?.id === room.id;
              return (
                <button
                  key={room.id}
                  onClick={() => setActiveChatId(room.id)}
                  className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                    active
                      ? 'border-[var(--accent-cobalt)]/50 bg-[var(--accent-cobalt-soft)]/70'
                      : 'border-transparent hover:bg-elevated'
                  }`}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-subtle bg-elevated text-[var(--accent-cobalt)]">
                    {room.type === 'study_group' ? (
                      <Hash className="h-4 w-4" />
                    ) : (
                      <Users className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[13px] font-semibold text-primary">
                        {getRoomDisplayName(room)}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-muted">
                        {room.participantUids.length}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11.5px] text-secondary">
                      {room.lastMessageText}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Pane: Active Real-Time Stream */}
      <section
        onDragOver={(e) => {
          if (!activeRoom) return;
          e.preventDefault();
          setDragOverChat(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragOverChat(false);
        }}
        onDrop={handleDropOnChat}
        className="relative flex flex-col overflow-hidden bg-canvas"
      >
        {dragOverChat && activeRoom && (
          <div className="pointer-events-none absolute inset-3 z-30 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]/85 backdrop-blur-[2px]">
            <ImagePlus className="h-9 w-9 text-[var(--accent-cobalt)]" />
            <p className="mt-2 font-display text-[15px] font-bold text-primary">
              Drop photo to attach to message
            </p>
          </div>
        )}

        {!activeRoom ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <Users className="h-10 w-10 text-muted" />
            <h2 className="mt-3 font-display text-[17px] font-bold text-primary">
              Real-Time Study Rooms & Peer DMs
            </h2>
            <p className="mt-1 max-w-md text-[13px] text-secondary">
              Create a solo or group Study Room, share photos or workspace cards, and type{' '}
              <code className="rounded bg-elevated px-1.5 py-0.5 font-mono text-primary">@ai </code>{' '}
              anytime for instant study help in the thread.
            </p>
            <button
              onClick={() => setNewRoomOpen(true)}
              className="mt-4 flex items-center gap-1.5 rounded-[10px] bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Create Study Group or DM</span>
            </button>
          </div>
        ) : (
          <>
            {/* Room Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle bg-surface px-5 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-[15px] font-bold text-primary">
                    {getRoomDisplayName(activeRoom)}
                  </h2>
                  <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted">
                    {activeRoom.type.replace('_', ' ')}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-secondary">
                  {activeRoom.topic && <span>{activeRoom.topic} ·</span>}
                  {activeRoom.participantsMeta.map((p) => (
                    <button
                      key={p.uid}
                      onClick={() => openPublicProfile(p.handle)}
                      className="font-mono text-[10.5px] text-[var(--accent-cobalt)] hover:underline"
                    >
                      @{p.handle}
                    </button>
                  ))}
                </div>
              </div>

              <span className="rounded-full border border-[var(--accent-cobalt)]/25 bg-[var(--accent-cobalt-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-cobalt)]">
                Tip: Type @ai to ask Co-Pilot · Paste or drop photos anytime
              </span>
            </div>

            {/* Messages Stream */}
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {messages.length === 0 ? (
                <div className="py-12 text-center text-[13px] text-secondary">
                  Say hello, share a photo or study card, or type{' '}
                  <code className="rounded bg-elevated px-1.5 py-0.5 font-mono text-primary">
                    @ai explain eigenvalues simply
                  </code>
                  !
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isMine = msg.senderUid === authUid && !msg.isAi;
                  const msgDate = new Date(toMillis(msg.createdAt));
                  const dateLabel = msgDate.toLocaleDateString();
                  const prevDateLabel =
                    idx > 0
                      ? new Date(toMillis(messages[idx - 1].createdAt)).toLocaleDateString()
                      : null;

                  return (
                    <div key={msg.id}>
                      {dateLabel !== prevDateLabel && (
                        <div className="my-3 flex items-center gap-3">
                          <span className="h-[1px] flex-1 bg-[var(--border-subtle)]" />
                          <span className="font-mono text-[10px] uppercase text-muted">
                            {dateLabel}
                          </span>
                          <span className="h-[1px] flex-1 bg-[var(--border-subtle)]" />
                        </div>
                      )}

                      <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-2.5 sm:max-w-[70%] ${
                            msg.isAi
                              ? 'border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)] text-primary'
                              : isMine
                                ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                                : 'border border-subtle bg-surface text-primary'
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between gap-3">
                            <span
                              className={`flex items-center gap-1 font-mono text-[10px] font-bold uppercase ${
                                msg.isAi
                                  ? 'text-[var(--accent-cobalt)]'
                                  : isMine
                                    ? 'opacity-75'
                                    : 'text-muted'
                              }`}
                            >
                              {msg.isAi && <Sparkles className="h-3 w-3" />}
                              {msg.isAi ? 'akademiai AI · Study Helper' : msg.senderName}
                            </span>
                            <span
                              className={`font-mono text-[9.5px] ${
                                isMine ? 'opacity-65' : 'text-muted'
                              }`}
                            >
                              {msgDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>

                          {/* Attached Photo */}
                          {msg.imageUrl && (
                            <button
                              type="button"
                              onClick={() => setLightboxImage(msg.imageUrl!)}
                              className="group relative mt-1 mb-1.5 block overflow-hidden rounded-xl border border-black/10 text-left"
                              title="Click to view full size"
                            >
                              <img
                                src={msg.imageUrl}
                                alt="Chat attachment"
                                className="max-h-72 max-w-full rounded-xl object-cover transition-transform duration-150 group-hover:scale-[1.01]"
                              />
                            </button>
                          )}

                          {/* Text Caption / Body */}
                          {msg.content &&
                            (msg.isAi ? (
                              <MarkdownView content={msg.content} className="text-[13px]" />
                            ) : (
                              <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">
                                {msg.content}
                              </p>
                            ))}

                          {/* Clickable Shared Workspace Card */}
                          {msg.sharedCard && (
                            <button
                              onClick={() => handleClickSharedCard(msg.sharedCard!)}
                              className="mt-2 flex w-full items-center gap-2.5 rounded-[10px] border border-subtle bg-surface p-2.5 text-left text-primary transition-colors hover:border-[var(--accent-cobalt)]"
                            >
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                                {msg.sharedCard.type === 'project' ? (
                                  <FolderKanban className="h-4 w-4" />
                                ) : msg.sharedCard.type === 'note' ? (
                                  <BookMarked className="h-4 w-4" />
                                ) : msg.sharedCard.type === 'library' ? (
                                  <BookOpen className="h-4 w-4" />
                                ) : (
                                  <CalendarDays className="h-4 w-4" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="font-mono text-[9.5px] uppercase text-[var(--accent-cobalt)]">
                                  Shared {msg.sharedCard.type}
                                </div>
                                <div className="truncate text-[12.5px] font-bold text-primary">
                                  {msg.sharedCard.title}
                                </div>
                                <div className="truncate text-[11px] text-secondary">
                                  {msg.sharedCard.subtitle}
                                </div>
                              </div>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {aiThinking && (
                <div className="flex items-center gap-2 font-mono text-[11.5px] text-[var(--accent-cobalt)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>@ai is drafting a response for the room...</span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Attach Card Popover + Staged Photo Preview + Message Bar */}
            <div className="relative border-t border-subtle bg-surface p-3.5">
              {attachOpen && (
                <div className="axiom-panel absolute bottom-16 left-3.5 z-20 w-80 space-y-2.5 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10.5px] font-bold uppercase text-primary">
                      Attach Workspace Card
                    </span>
                    <button onClick={() => setAttachOpen(false)}>
                      <X className="h-3.5 w-3.5 text-secondary" />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1 rounded-lg bg-elevated p-0.5 text-[11px] font-semibold">
                    {(['project', 'note', 'library', 'event'] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setAttachTab(t)}
                        className={`rounded py-1 capitalize ${
                          attachTab === t ? 'bg-surface text-primary shadow-xs' : 'text-secondary'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto">
                    {attachTab === 'project' &&
                      (myProjects.length === 0 ? (
                        <p className="py-3 text-center text-[11.5px] text-muted">No projects yet</p>
                      ) : (
                        myProjects.map((p) => (
                          <button
                            key={p.id}
                            onClick={() =>
                              void handleShareCard({
                                type: 'project',
                                refId: p.id,
                                title: p.title,
                                subtitle: p.tagline || p.category,
                              })
                            }
                            className="w-full rounded-lg border border-subtle bg-canvas p-2 text-left hover:border-[var(--accent-cobalt)]"
                          >
                            <div className="truncate text-[12px] font-bold text-primary">{p.title}</div>
                            <div className="truncate text-[10.5px] text-secondary">{p.tagline}</div>
                          </button>
                        ))
                      ))}
                    {attachTab === 'note' &&
                      (notes.length === 0 ? (
                        <p className="py-3 text-center text-[11.5px] text-muted">No notes yet</p>
                      ) : (
                        notes.map((n) => (
                          <button
                            key={n.id}
                            onClick={() =>
                              void handleShareCard({
                                type: 'note',
                                refId: n.id,
                                title: n.title,
                                subtitle: n.tags.map((t) => `#${t}`).join(' ') || 'Study Note',
                              })
                            }
                            className="w-full rounded-lg border border-subtle bg-canvas p-2 text-left hover:border-[var(--accent-cobalt)]"
                          >
                            <div className="truncate text-[12px] font-bold text-primary">{n.title}</div>
                          </button>
                        ))
                      ))}
                    {attachTab === 'library' &&
                      (myLibrary.length === 0 ? (
                        <p className="py-3 text-center text-[11.5px] text-muted">No library items yet</p>
                      ) : (
                        myLibrary.map((l) => (
                          <button
                            key={l.id}
                            onClick={() =>
                              void handleShareCard({
                                type: 'library',
                                refId: l.id,
                                title: l.title,
                                subtitle: `${l.category} · ${l.resourceType}`,
                              })
                            }
                            className="w-full rounded-lg border border-subtle bg-canvas p-2 text-left hover:border-[var(--accent-cobalt)]"
                          >
                            <div className="truncate text-[12px] font-bold text-primary">{l.title}</div>
                          </button>
                        ))
                      ))}
                    {attachTab === 'event' &&
                      (events.length === 0 ? (
                        <p className="py-3 text-center text-[11.5px] text-muted">No events yet</p>
                      ) : (
                        events.map((ev) => (
                          <button
                            key={ev.id}
                            onClick={() =>
                              void handleShareCard({
                                type: 'event',
                                refId: ev.id,
                                title: ev.title,
                                subtitle: `${ev.date} · ${ev.startTime}–${ev.endTime}`,
                              })
                            }
                            className="w-full rounded-lg border border-subtle bg-canvas p-2 text-left hover:border-[var(--accent-cobalt)]"
                          >
                            <div className="truncate text-[12px] font-bold text-primary">{ev.title}</div>
                            <div className="font-mono text-[10px] text-muted">{ev.date}</div>
                          </button>
                        ))
                      ))}
                  </div>
                </div>
              )}

              {/* Staged Photo Preview Strip */}
              {pendingPhoto && (
                <div className="mb-2.5 flex items-center gap-3 rounded-xl border border-subtle bg-canvas p-2">
                  <img
                    src={pendingPhoto.previewUrl}
                    alt="Ready to send"
                    className="h-14 w-14 shrink-0 rounded-lg border border-subtle object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] font-semibold text-primary">
                      {pendingPhoto.file.name || 'Attached image'}
                    </div>
                    <div className="text-[11px] text-muted">
                      Photo ready · Add an optional caption or type{' '}
                      <span className="font-mono text-secondary">@ai</span> to ask about it
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={clearPendingPhoto}
                    className="rounded-lg p-1.5 text-secondary hover:bg-elevated hover:text-primary"
                    title="Remove photo"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <form onSubmit={handleSend} className="flex items-center gap-2">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) stagePhotoFile(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  disabled={sending}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] border transition-colors ${
                    pendingPhoto
                      ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                      : 'border-subtle bg-elevated text-secondary hover:border-strong hover:text-primary'
                  }`}
                  title="Attach Photo"
                >
                  <ImagePlus className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setAttachOpen((v) => !v)}
                  disabled={sending}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] border border-subtle bg-elevated text-secondary hover:border-strong hover:text-primary"
                  title="Attach Project / Note / Library / Event Card"
                >
                  <Paperclip className="h-4 w-4" />
                </button>

                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onPaste={handlePaste}
                  disabled={sending}
                  placeholder={
                    pendingPhoto
                      ? 'Add a caption (optional) or press Enter to send photo...'
                      : "Message room, paste a screenshot, or type '@ai ' for Co-Pilot"
                  }
                  className="flex-1 rounded-[9px] border border-strong bg-canvas px-3.5 py-2 text-[13px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={sending || (!draft.trim() && !pendingPhoto)}
                  className="flex h-9 items-center gap-1.5 rounded-[9px] bg-[var(--accent-cobalt)] px-4 text-[12.5px] font-semibold text-white hover:opacity-95 disabled:opacity-45"
                >
                  {sending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">{sending ? 'Sending' : 'Send'}</span>
                </button>
              </form>
            </div>
          </>
        )}
      </section>

      {/* Full-Screen Photo Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxImage(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] max-w-[92vw] flex-col items-center"
          >
            <div className="mb-2.5 flex w-full items-center justify-end gap-2">
              <a
                href={lightboxImage}
                download={`akademiai_chat_photo_${Date.now()}.jpg`}
                className="flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-white/25"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </a>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
                title="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={lightboxImage}
              alt="Full-size attachment"
              className="max-h-[82vh] max-w-full rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* New Chat / Create Study Group Modal */}
      {newRoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setNewRoomOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel w-full max-w-lg space-y-4 p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-bold text-primary">
                New Conversation
              </h2>
              <button onClick={() => setNewRoomOpen(false)}>
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-subtle bg-elevated p-1">
              <button
                onClick={() => setNewRoomMode('dm')}
                className={`rounded-md py-1.5 text-[12.5px] font-semibold ${
                  newRoomMode === 'dm' ? 'bg-surface text-primary shadow-xs' : 'text-secondary'
                }`}
              >
                Direct Message
              </button>
              <button
                onClick={() => setNewRoomMode('study_group')}
                className={`rounded-md py-1.5 text-[12.5px] font-semibold ${
                  newRoomMode === 'study_group' ? 'bg-surface text-primary shadow-xs' : 'text-secondary'
                }`}
              >
                Create Study Group
              </button>
            </div>

            {newRoomMode === 'study_group' && (
              <div className="space-y-2.5">
                <input
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Study Group Name (e.g., AP Calculus Prep, Hackathon Team)"
                  className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary"
                />
                <input
                  value={groupTopic}
                  onChange={(e) => setGroupTopic(e.target.value)}
                  placeholder="Room Topic (optional)"
                  className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-[12.5px] text-primary"
                />
                {selectedMembers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedMembers.map((m) => (
                      <span
                        key={m.uid}
                        className="flex items-center gap-1 rounded-full bg-[var(--accent-cobalt-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-cobalt)]"
                      >
                        @{m.handle}
                        <button
                          onClick={() =>
                            setSelectedMembers((list) => list.filter((x) => x.uid !== m.uid))
                          }
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Student Directory Search */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="Search registered students by name or @handle..."
                  className="w-full rounded-lg border border-subtle bg-canvas py-2 pl-9 pr-3 text-[12.5px] text-primary"
                />
              </div>

              <div className="max-h-52 space-y-1.5 overflow-y-auto">
                {searchingStudents ? (
                  <div className="flex items-center justify-center py-6 text-muted">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                ) : studentResults.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-subtle py-5 text-center text-[12px] text-muted">
                    No other registered students found yet. You can still create a Study Group right now and invite peers later!
                  </div>
                ) : (
                  studentResults.map((stu) => {
                    const alreadyAdded = selectedMembers.some((m) => m.uid === stu.uid);
                    return (
                      <div
                        key={stu.uid}
                        className="flex items-center justify-between rounded-lg border border-subtle bg-canvas px-3 py-2"
                      >
                        <div>
                          <div className="text-[13px] font-bold text-primary">{stu.name}</div>
                          <div className="font-mono text-[10.5px] text-muted">
                            @{stu.handle} {stu.school ? `· ${stu.school}` : ''}
                          </div>
                        </div>
                        {newRoomMode === 'dm' ? (
                          <button
                            onClick={() => void handleStartDm(stu)}
                            className="rounded-md bg-[var(--accent-cobalt)] px-3 py-1 text-[11.5px] font-semibold text-white"
                          >
                            Message
                          </button>
                        ) : (
                          <button
                            onClick={() =>
                              setSelectedMembers((list) =>
                                alreadyAdded
                                  ? list.filter((x) => x.uid !== stu.uid)
                                  : [...list, stu]
                              )
                            }
                            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11.5px] font-semibold ${
                              alreadyAdded
                                ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                                : 'border border-subtle bg-surface text-primary'
                            }`}
                          >
                            <UserPlus className="h-3 w-3" />
                            <span>{alreadyAdded ? 'Added' : 'Invite'}</span>
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {newRoomMode === 'study_group' && (
              <div className="flex justify-end border-t border-subtle pt-3">
                <button
                  disabled={!groupName.trim()}
                  onClick={(e) => void handleCreateGroup(e)}
                  className="rounded-[9px] bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-45"
                >
                  Create Study Room
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
