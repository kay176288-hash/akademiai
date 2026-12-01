import {
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Copy,
  FileText,
  FlaskConical,
  GitBranch,
  Layers,
  LayoutGrid,
  Lightbulb,
  Link2,
  Loader2,
  Mail,
  Maximize2,
  MessageSquare,
  Minimize2,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  PenTool,
  Plus,
  Search,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AxiomLogo } from '../../components/AxiomLogo';
import {
  acceptStudioInvite,
  cancelStudioInvite,
  createOrFindDirectMessage,
  createStudioWorkspace,
  declineStudioInvite,
  deleteStudioWorkspace,
  inviteStudioCollaborator,
  removeStudioCollaborator,
  searchRegisteredStudents,
  sendChatMessage,
  updateStudioWorkspace,
} from '../../services/firestoreService';
import {
  expandStudioMindmapNode,
  generateSimilarFlashcard,
  generateStudioFlashcards,
  generateStudioMindmap,
  generateWhiteboardExplanationCards,
  getFlashcardHint,
  layoutMindmapTree,
} from '../../services/studioAiService';
import { useCampusStore } from '../../store/useCampusStore';
import {
  extractStudyMaterialFromFile,
  extractStudyTextFromLibraryItem,
} from '../../utils/fileExtractor';
import { translate } from '../../utils/i18n';
import type {
  CampusUser,
  FlashcardMastery,
  MindmapNode,
  StudioCollaboratorMeta,
  StudioFlashcard,
  StudioMaterialRef,
  StudioWorkspace,
  WhiteboardItem,
  WhiteboardStroke,
} from '../../types';
import { FlashcardsDeckView } from './FlashcardsDeckView';
import { MindmapCanvas } from './MindmapCanvas';
import { WhiteboardCanvas } from './WhiteboardCanvas';

function getInitials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'U';
}

export function StudioHub() {
  const {
    authUid,
    authEmail,
    authDisplayName,
    userProfile,
    language,
    studios,
    pendingStudioInvites,
    activeStudioId,
    setActiveStudioId,
    studioMode,
    setStudioMode,
    subjects,
    notes,
    myLibrary,
    chatRooms,
    aiSettings,
    tripGroqCircuitBreaker,
    sidebarCollapsed,
    setSidebarCollapsed,
    toggleSidebarCollapsed,
    pendingQuickAction,
    clearPendingQuickAction,
    pushToast,
  } = useCampusStore();

  const currentUserProfile: CampusUser | null = useMemo(() => {
    if (userProfile) return userProfile;
    if (!authUid) return null;
    return {
      uid: authUid,
      name: authDisplayName || 'Student',
      handle: `student_${authUid.slice(0, 6)}`,
      email: authEmail || '',
      avatarUrl: null,
      headline: '',
      bio: '',
      school: '',
      graduationYear: new Date().getFullYear() + 2,
      gpa: '',
      testScores: [],
      honors: [],
      focusMinutesTotal: 0,
      streakDays: 0,
      lastFocusDate: null,
      onboardingCompleted: true,
    };
  }, [userProfile, authUid, authDisplayName, authEmail]);

  const [fullScreen, setFullScreen] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [fullScreenMenuOpen, setFullScreenMenuOpen] = useState(false);

  // Works Switcher Drawer / Gallery
  const [worksDrawerOpen, setWorksDrawerOpen] = useState(false);
  const [worksFilter, setWorksFilter] = useState<'all' | 'mine' | 'shared'>('all');
  const [worksSearch, setWorksSearch] = useState('');
  const [renamingStudioId, setRenamingStudioId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Create Studio Modal (clean blank creation — ZERO startup AI auto-generation)
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubjectId, setNewSubjectId] = useState('');
  const [creatingStudio, setCreatingStudio] = useState(false);

  // Add Materials Modal
  const [materialsModalOpen, setMaterialsModalOpen] = useState(false);
  const [matTab, setMatTab] = useState<'notes' | 'library' | 'custom'>('notes');
  const [customMatTitle, setCustomMatTitle] = useState('');
  const [customMatText, setCustomMatText] = useState('');
  const [extractingMatFile, setExtractingMatFile] = useState(false);

  // Share & Live Collaboration Modal
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [friendQuery, setFriendQuery] = useState('');
  const [friendResults, setFriendResults] = useState<CampusUser[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [invitingUid, setInvitingUid] = useState<string | null>(null);
  const [cancelingInviteUid, setCancelingInviteUid] = useState<string | null>(null);
  const [respondingInviteId, setRespondingInviteId] = useState<string | null>(null);
  const [removingUid, setRemovingUid] = useState<string | null>(null);
  const [notifyingUid, setNotifyingUid] = useState<string | null>(null);
  const [sendingRoomId, setSendingRoomId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Studio AI States
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiStatusNote, setAiStatusNote] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [activeFlashcardId, setActiveFlashcardId] = useState<string | null>(null);
  const [jumpToCardRequest, setJumpToCardRequest] = useState<{
    cardId: string;
    nonce: number;
  } | null>(null);
  const [cardHint, setCardHint] = useState<string | null>(null);

  // Active Studio Resolution
  const activeStudio: StudioWorkspace | null = useMemo(
    () => studios.find((s) => s.id === activeStudioId) ?? studios[0] ?? null,
    [studios, activeStudioId]
  );

  const isOwnerOfActive = useMemo(() => {
    if (!activeStudio || !authUid) return false;
    return activeStudio._legacyPath || !activeStudio.ownerUid || activeStudio.ownerUid === authUid;
  }, [activeStudio, authUid]);

  const activeCollaborators: StudioCollaboratorMeta[] = useMemo(() => {
    if (!activeStudio) return [];
    if (activeStudio.collaboratorsMeta && activeStudio.collaboratorsMeta.length > 0) {
      return activeStudio.collaboratorsMeta;
    }
    if (currentUserProfile) {
      return [
        {
          uid: currentUserProfile.uid,
          name: currentUserProfile.name,
          handle: currentUserProfile.handle,
          avatarUrl: currentUserProfile.avatarUrl ?? null,
        },
      ];
    }
    return [];
  }, [activeStudio, currentUserProfile]);

  const activePendingInvites: StudioCollaboratorMeta[] = useMemo(() => {
    if (!activeStudio) return [];
    return activeStudio.pendingInvitesMeta || [];
  }, [activeStudio]);

  // Local optimistic state for smooth 60fps canvas dragging + real-time collaborative Firestore sync
  const [localStrokes, setLocalStrokes] = useState<WhiteboardStroke[]>([]);
  const [localItems, setLocalItems] = useState<WhiteboardItem[]>([]);
  const [localNodes, setLocalNodes] = useState<MindmapNode[]>([]);
  const [localCards, setLocalCards] = useState<StudioFlashcard[]>([]);
  const saveTimerRef = useRef<number | null>(null);
  const localSavingRef = useRef(false);
  const loadedStudioIdRef = useRef<string | null>(null);

  // Sync Firestore snapshot into local canvas state when switching Studios OR receiving live collaborator updates
  useEffect(() => {
    if (!activeStudio) {
      loadedStudioIdRef.current = null;
      setLocalStrokes([]);
      setLocalItems([]);
      setLocalNodes([]);
      setLocalCards([]);
      return;
    }
    const switched = loadedStudioIdRef.current !== activeStudio.id;
    loadedStudioIdRef.current = activeStudio.id;

    if (switched) {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      localSavingRef.current = false;
      setLocalStrokes(activeStudio.strokes || []);
      setLocalItems(activeStudio.items || []);
      setLocalNodes(activeStudio.mindmapNodes || []);
      setLocalCards(activeStudio.flashcards || []);
      setSelectedNodeId(null);
      setActiveFlashcardId(null);
      setCardHint(null);
      setAiStatusNote(null);
      return;
    }

    // Live remote sync: apply updates from collaborators whenever not mid-local-drag/save
    if (!saveTimerRef.current && !localSavingRef.current) {
      setLocalStrokes(activeStudio.strokes || []);
      setLocalItems(activeStudio.items || []);
      setLocalNodes(activeStudio.mindmapNodes || []);
      setLocalCards(activeStudio.flashcards || []);
    }
  }, [activeStudio]);

  // Sync AXIOM main sidebar state with Studio Full Screen (closes main sidebar on fullscreen)
  useEffect(() => {
    setSidebarCollapsed(fullScreen);
  }, [fullScreen, setSidebarCollapsed]);

  useEffect(() => {
    return () => {
      setSidebarCollapsed(false);
    };
  }, [setSidebarCollapsed]);

  // Consume "+ New -> New Study Studio" quick action from Top Bar
  useEffect(() => {
    if (pendingQuickAction === 'new_studio') {
      setNewModalOpen(true);
      clearPendingQuickAction();
    }
  }, [pendingQuickAction, clearPendingQuickAction]);

  // Esc exits Full Screen cleanly
  useEffect(() => {
    if (!fullScreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !newModalOpen &&
        !materialsModalOpen &&
        !shareModalOpen &&
        !worksDrawerOpen
      ) {
        setFullScreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullScreen, newModalOpen, materialsModalOpen, shareModalOpen, worksDrawerOpen]);

  // Clear hint whenever active flashcard changes
  useEffect(() => {
    setCardHint(null);
  }, [activeFlashcardId]);

  // Search registered classmates whenever Share modal opens or query changes
  useEffect(() => {
    if (!shareModalOpen || !authUid) return;
    let active = true;
    setLoadingFriends(true);
    const timer = window.setTimeout(() => {
      void searchRegisteredStudents(friendQuery, authUid)
        .then((res) => {
          if (active) setFriendResults(res);
        })
        .catch(() => {
          if (active) setFriendResults([]);
        })
        .finally(() => {
          if (active) setLoadingFriends(false);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [shareModalOpen, friendQuery, authUid]);

  const schedulePersist = useCallback(
    (studio: StudioWorkspace, patch: Partial<StudioWorkspace>) => {
      if (!authUid) return;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        localSavingRef.current = true;
        void updateStudioWorkspace(authUid, studio, patch, currentUserProfile?.name)
          .catch(() => {})
          .finally(() => {
            window.setTimeout(() => {
              localSavingRef.current = false;
            }, 180);
          });
      }, 380);
    },
    [authUid, currentUserProfile?.name]
  );

  const persistImmediate = useCallback(
    async (studio: StudioWorkspace, patch: Partial<StudioWorkspace>) => {
      if (!authUid) return;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      localSavingRef.current = true;
      try {
        await updateStudioWorkspace(authUid, studio, patch, currentUserProfile?.name);
      } finally {
        window.setTimeout(() => {
          localSavingRef.current = false;
        }, 180);
      }
    },
    [authUid, currentUserProfile?.name]
  );

  /* ---- Create / Rename / Delete Studio Workspace (ZERO Startup AI Auto-Gen) ---- */
  const handleCreateStudio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserProfile || !newTitle.trim()) return;
    setCreatingStudio(true);
    try {
      const subj = subjects.find((s) => s.id === newSubjectId) ?? null;
      const subjectNotes = subj ? notes.filter((n) => n.subjectId === subj.id).slice(0, 3) : [];
      const initialMaterials: StudioMaterialRef[] = subjectNotes.map((n) => ({
        id: `mat_${n.id}`,
        kind: 'note',
        refId: n.id,
        title: `${n.title}.md`,
        excerpt: n.contentMarkdown.slice(0, 2000),
      }));

      const title = newTitle.trim().slice(0, 200);
      const id = await createStudioWorkspace(currentUserProfile, {
        title,
        subjectId: subj?.id ?? null,
        subjectName: (subj?.name || 'General Study').slice(0, 120),
        materials: initialMaterials,
        strokes: [],
        items: [],
        mindmapNodes: [],
        flashcards: [],
      });

      setActiveStudioId(id);
      setStudioMode('whiteboard');
      setNewTitle('');
      setNewSubjectId('');
      setNewModalOpen(false);
      setWorksDrawerOpen(false);
      pushToast({
        title: `Created Studio "${title}"`,
        detail: 'Clean canvas ready. Trigger AI Co-Pilot whenever you want inside your Studio.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not create Studio',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setCreatingStudio(false);
    }
  };

  const handleSaveRename = async (studio: StudioWorkspace) => {
    const trimmed = renameDraft.trim().slice(0, 200);
    setRenamingStudioId(null);
    if (!trimmed || trimmed === studio.title) return;
    try {
      await persistImmediate(studio, { title: trimmed });
      pushToast({ title: `Renamed to "${trimmed}"`, tone: 'success' });
    } catch {
      pushToast({ title: 'Could not rename Studio', tone: 'error' });
    }
  };

  const handleDeleteStudio = async (studio: StudioWorkspace) => {
    if (!authUid) return;
    try {
      await deleteStudioWorkspace(authUid, studio);
      if (activeStudioId === studio.id) {
        const next = studios.find((s) => s.id !== studio.id);
        setActiveStudioId(next?.id ?? null);
      }
      setFullScreenMenuOpen(false);
      pushToast({ title: `Deleted "${studio.title}"`, tone: 'info' });
    } catch {
      pushToast({ title: 'Only the Studio owner can delete this work', tone: 'error' });
    }
  };

  /* ---- Real-Time Friend Invitation (Accept / Decline) & Sharing ---- */
  const handleInviteFriend = async (friend: CampusUser) => {
    if (!currentUserProfile || !activeStudio) return;
    setInvitingUid(friend.uid);
    try {
      const resultingId = await inviteStudioCollaborator(currentUserProfile, activeStudio, friend);
      if (resultingId !== activeStudio.id) {
        setActiveStudioId(resultingId);
      }
      pushToast({
        title: `Invitation sent to ${friend.name}`,
        detail: 'They will join this Studio as soon as they accept your invite.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not send invitation',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setInvitingUid(null);
    }
  };

  const handleCancelInvite = async (targetUid: string, targetName: string) => {
    if (!currentUserProfile || !activeStudio) return;
    setCancelingInviteUid(targetUid);
    try {
      await cancelStudioInvite(currentUserProfile, activeStudio, targetUid);
      pushToast({ title: `Canceled invitation for ${targetName}`, tone: 'info' });
    } catch {
      pushToast({ title: 'Could not cancel invitation', tone: 'error' });
    } finally {
      setCancelingInviteUid(null);
    }
  };

  const handleAcceptInvite = async (inviteStudio: StudioWorkspace) => {
    if (!currentUserProfile) return;
    setRespondingInviteId(inviteStudio.id);
    try {
      await acceptStudioInvite(currentUserProfile, inviteStudio);
      setActiveStudioId(inviteStudio.id);
      pushToast({
        title: `Joined "${inviteStudio.title}"!`,
        detail: 'You can now edit this Studio together in real time.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not accept invitation',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setRespondingInviteId(null);
    }
  };

  const handleDeclineInvite = async (inviteStudio: StudioWorkspace) => {
    if (!authUid) return;
    setRespondingInviteId(inviteStudio.id);
    try {
      await declineStudioInvite(authUid, inviteStudio);
      pushToast({
        title: `Declined invitation to "${inviteStudio.title}"`,
        tone: 'info',
      });
    } catch {
      pushToast({ title: 'Could not decline invitation', tone: 'error' });
    } finally {
      setRespondingInviteId(null);
    }
  };

  const handleRemoveCollaborator = async (targetUid: string, targetName: string) => {
    if (!currentUserProfile || !activeStudio) return;
    setRemovingUid(targetUid);
    try {
      await removeStudioCollaborator(currentUserProfile, activeStudio, targetUid);
      pushToast({ title: `Removed ${targetName} from Studio`, tone: 'info' });
    } catch {
      pushToast({ title: 'Could not remove collaborator', tone: 'error' });
    } finally {
      setRemovingUid(null);
    }
  };

  const handleNotifyFriendInDM = async (collab: StudioCollaboratorMeta) => {
    if (!currentUserProfile || !activeStudio) return;
    setNotifyingUid(collab.uid);
    try {
      const otherUser: CampusUser = {
        uid: collab.uid,
        name: collab.name,
        handle: collab.handle,
        email: '',
        avatarUrl: collab.avatarUrl ?? null,
        headline: '',
        bio: '',
        school: '',
        graduationYear: new Date().getFullYear() + 2,
        gpa: '',
        testScores: [],
        honors: [],
        focusMinutesTotal: 0,
        streakDays: 0,
        lastFocusDate: null,
        onboardingCompleted: true,
      };
      const chatId = await createOrFindDirectMessage(currentUserProfile, otherUser, chatRooms);
      const url = `${window.location.origin}/studio/${activeStudio.id}`;
      await sendChatMessage({
        chatId,
        senderUid: currentUserProfile.uid,
        senderName: currentUserProfile.name,
        content: `Join my live Study Studio "${activeStudio.title}" (${activeStudio.subjectName}) — we can edit the Whiteboard, Mindmap & Flashcards together in real time!\n${url}`,
      });
      pushToast({
        title: `Sent Studio link to ${collab.name}`,
        detail: 'Delivered in Community Messages.',
        tone: 'success',
      });
    } catch {
      pushToast({ title: 'Could not send DM invite', tone: 'error' });
    } finally {
      setNotifyingUid(null);
    }
  };

  const handleSendToChatRoom = async (roomId: string, roomName: string) => {
    if (!currentUserProfile || !activeStudio) return;
    setSendingRoomId(roomId);
    try {
      const url = `${window.location.origin}/studio/${activeStudio.id}`;
      await sendChatMessage({
        chatId: roomId,
        senderUid: currentUserProfile.uid,
        senderName: currentUserProfile.name,
        content: `Shared Study Studio "${activeStudio.title}" (${activeStudio.subjectName}):\n${url}`,
      });
      pushToast({ title: `Shared link to ${roomName}`, tone: 'success' });
    } catch {
      pushToast({ title: 'Could not send to chat room', tone: 'error' });
    } finally {
      setSendingRoomId(null);
    }
  };

  const handleCopyStudioLink = () => {
    if (!activeStudio) return;
    const url = `${window.location.origin}/studio/${activeStudio.id}`;
    void navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
    pushToast({
      title: 'Direct Studio link copied!',
      detail: 'Collaborators who open this link jump straight into this live Studio.',
      tone: 'success',
    });
  };

  const handleCopyMarkdownSummary = () => {
    if (!activeStudio) return;
    const summary = [
      `# ${activeStudio.title} (${activeStudio.subjectName})`,
      localNodes.length > 0
        ? `\n## Mindmap Concepts (${localNodes.length})\n` +
          localNodes.map((n) => `- ${n.label}${n.notes ? `: ${n.notes}` : ''}`).join('\n')
        : '',
      localCards.length > 0
        ? `\n## Flashcards (${localCards.length})\n` +
          localCards.map((c, i) => `${i + 1}. **Q:** ${c.front}\n   **A:** ${c.back}`).join('\n')
        : '',
    ]
      .filter(Boolean)
      .join('\n');
    void navigator.clipboard?.writeText(summary || activeStudio.title);
    pushToast({
      title: 'Markdown study summary copied!',
      detail: 'Paste into Notes, Community, or anywhere else.',
      tone: 'success',
    });
  };

  /* ---- Materials Management ---- */
  const handleAddMaterial = async (mat: StudioMaterialRef) => {
    if (!activeStudio) return;
    if (activeStudio.materials.some((m) => m.id === mat.id)) return;
    const next = [...activeStudio.materials, mat];
    await persistImmediate(activeStudio, { materials: next });
    pushToast({ title: `Attached "${mat.title}"`, tone: 'success' });
  };

  const handleRemoveMaterial = async (matId: string) => {
    if (!activeStudio) return;
    const next = activeStudio.materials.filter((m) => m.id !== matId);
    await persistImmediate(activeStudio, { materials: next });
  };

  const handleUploadAnyMaterialFile = async (file: File) => {
    setExtractingMatFile(true);
    try {
      const extracted = await extractStudyMaterialFromFile(file, {
        aiSettings,
        extractTextWithAi: true,
        onCircuitTrip: tripGroqCircuitBreaker,
        maxChars: 6500,
      });
      setCustomMatTitle(extracted.title);
      setCustomMatText(extracted.text);
      pushToast({
        title: `Loaded "${extracted.title}"`,
        detail: 'Content extracted and ready to attach to Studio AI.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not extract file',
        detail: err instanceof Error ? err.message : 'Supported: PDF, DOCX, PPTX, images, TXT, MD, CSV, JSON, code.',
        tone: 'error',
      });
    } finally {
      setExtractingMatFile(false);
    }
  };

  /* ---- Studio AI Workflows (Triggered ONLY by user inside opened Studio) ---- */
  const handleGenerateMindmap = async (topicOverride?: string) => {
    if (!activeStudio) return;
    setAiBusy('mindmap');
    try {
      const nodes = await generateStudioMindmap({
        topic: topicOverride || activeStudio.title,
        materials: activeStudio.materials,
        settings: aiSettings,
        onCircuitTrip: tripGroqCircuitBreaker,
      });
      setLocalNodes(nodes);
      await persistImmediate(activeStudio, { mindmapNodes: nodes });
      setStudioMode('mindmap');
      setAiStatusNote(`Generated ${nodes.length} concept nodes for "${topicOverride || activeStudio.title}".`);
    } catch (err) {
      pushToast({
        title: 'Mindmap generation failed',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setAiBusy(null);
    }
  };

  const handleExpandMindmapNode = async (targetNode?: MindmapNode) => {
    if (!activeStudio || localNodes.length === 0) return;
    const node =
      targetNode ||
      localNodes.find((n) => n.id === selectedNodeId) ||
      localNodes[0];
    if (!node) return;
    setAiBusy('expand');
    try {
      const children = await expandStudioMindmapNode({
        topic: activeStudio.title,
        targetNode: node,
        existingLabels: localNodes.map((n) => n.label),
        materials: activeStudio.materials,
        settings: aiSettings,
        onCircuitTrip: tripGroqCircuitBreaker,
      });
      const added: MindmapNode[] = children.map((c, idx) => ({
        id: `nd_${Date.now().toString(36)}_${idx}`,
        parentId: node.id,
        label: c.label,
        notes: c.notes,
        x: node.x + 286,
        y: node.y + idx * 104,
        color: node.color === 'brand' ? 'cobalt' : node.color,
      }));
      const next = layoutMindmapTree([...localNodes, ...added]);
      setLocalNodes(next);
      await persistImmediate(activeStudio, { mindmapNodes: next });
      setAiStatusNote(`Expanded "${node.label}" with ${added.length} new concept nodes.`);
    } catch (err) {
      pushToast({
        title: 'Could not expand node',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setAiBusy(null);
    }
  };

  const handleGenerateFlashcards = async (count = 8, topicOverride?: string) => {
    if (!activeStudio) return;
    setAiBusy('flashcards');
    try {
      const generated = await generateStudioFlashcards({
        topic: topicOverride || activeStudio.title,
        materials: activeStudio.materials,
        mindmapNodes: localNodes,
        count,
        settings: aiSettings,
        onCircuitTrip: tripGroqCircuitBreaker,
      });
      const next = [...localCards, ...generated];
      setLocalCards(next);
      await persistImmediate(activeStudio, { flashcards: next });
      setStudioMode('flashcards');
      setAiStatusNote(`Generated ${generated.length} active-recall flashcards.`);
    } catch (err) {
      pushToast({
        title: 'Flashcard generation failed',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setAiBusy(null);
    }
  };

  const handleExplainOnWhiteboard = async (customPrompt?: string) => {
    if (!activeStudio) return;
    setAiBusy('whiteboard');
    try {
      const existingCardTitles = localItems
        .filter((it) => it.kind === 'ai_card' && it.title)
        .map((it) => it.title!);

      const cards = await generateWhiteboardExplanationCards({
        prompt: customPrompt,
        topic: activeStudio.title,
        materials: activeStudio.materials,
        existingCardTitles,
        settings: aiSettings,
        onCircuitTrip: tripGroqCircuitBreaker,
      });

      // Place new cards in a clean non-overlapping 2-column grid in clear canvas space
      const existingBottomY = localItems.reduce(
        (maxY, it) => Math.max(maxY, it.y + Math.max(it.h || 220, 220)),
        0
      );
      const startX = 96;
      const startY = existingBottomY > 0 ? existingBottomY + 48 : 88;
      const colWidth = 368;
      const rowHeight = 290;
      const stamp = Date.now().toString(36);

      const newItems: WhiteboardItem[] = cards.map((card, idx) => ({
        id: `ai_${stamp}_${idx}`,
        kind: 'ai_card',
        x: startX + (idx % 2) * colWidth,
        y: startY + Math.floor(idx / 2) * rowHeight,
        w: 340,
        h: 240,
        title: card.title,
        text: card.bullets,
        color: card.color || 'slate',
      }));

      const nextItems = [...localItems, ...newItems];
      setLocalItems(nextItems);
      await persistImmediate(activeStudio, { items: nextItems });
      setStudioMode('whiteboard');
      setAiStatusNote(
        cards.length === 1
          ? `Added visual card "${cards[0].title}" to your Whiteboard.`
          : `Added ${cards.length} structured visual cards to your Whiteboard.`
      );
    } catch (err) {
      pushToast({
        title: 'Whiteboard explanation failed',
        detail: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setAiBusy(null);
    }
  };

  const handleAskCardHint = async () => {
    const card = localCards.find((c) => c.id === activeFlashcardId) ?? localCards[0];
    if (!card) return;
    setAiBusy('hint');
    try {
      const hint = await getFlashcardHint({
        question: card.front,
        referenceAnswer: card.back,
        settings: aiSettings,
        onCircuitTrip: tripGroqCircuitBreaker,
      });
      setCardHint(hint);
      setAiStatusNote(`Hint ready for "${card.topic}".`);
    } catch {
      pushToast({ title: 'Could not generate hint right now', tone: 'warning' });
    } finally {
      setAiBusy(null);
    }
  };

  const handleGenerateSimilarCard = async () => {
    if (!activeStudio) return;
    const card = localCards.find((c) => c.id === activeFlashcardId) ?? localCards[0];
    if (!card) return;
    setAiBusy('similar');
    try {
      const similar = await generateSimilarFlashcard({
        card,
        topic: activeStudio.title,
        settings: aiSettings,
        onCircuitTrip: tripGroqCircuitBreaker,
      });
      const next = [...localCards, similar];
      setLocalCards(next);
      await persistImmediate(activeStudio, { flashcards: next });
      setActiveFlashcardId(similar.id);
      setJumpToCardRequest((prev) => ({ cardId: similar.id, nonce: (prev?.nonce ?? 0) + 1 }));
      setAiStatusNote(`Added a similar flashcard on "${similar.topic}".`);
    } catch {
      pushToast({ title: 'Could not generate similar card', tone: 'warning' });
    } finally {
      setAiBusy(null);
    }
  };

  const handleCreateFlashcardFromNode = async (node: MindmapNode) => {
    if (!activeStudio) return;
    const card: StudioFlashcard = {
      id: `fc_${Date.now().toString(36)}`,
      front: `Explain the role and key details of "${node.label}" in ${activeStudio.title}.`,
      back: node.notes || `Core concept: **${node.label}**`,
      topic: node.label,
      sourceLabel: `Mindmap · ${activeStudio.title}`,
      linkedNodeId: node.id,
      mastery: 'new',
    };
    const next = [...localCards, card];
    setLocalCards(next);
    await persistImmediate(activeStudio, { flashcards: next });
    pushToast({ title: `Created flashcard for "${node.label}"`, tone: 'success' });
  };

  const handleStudioPromptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudio || !aiPrompt.trim() || aiBusy) return;
    const q = aiPrompt.trim();
    setAiPrompt('');
    const lower = q.toLowerCase();

    if (lower.includes('mindmap') || lower.includes('mind map') || lower.includes('concept map')) {
      await handleGenerateMindmap(q);
    } else if (lower.includes('flashcard') || lower.includes('quiz') || lower.includes('deck')) {
      await handleGenerateFlashcards(6, q);
    } else if (studioMode === 'mindmap' && (lower.includes('expand') || selectedNodeId)) {
      await handleExpandMindmapNode();
    } else {
      await handleExplainOnWhiteboard(q);
    }
  };

  const handleRateFlashcard = (
    cardId: string,
    mastery: FlashcardMastery,
    intervalLabel: string
  ) => {
    if (!activeStudio) return;
    setLocalCards((prev) => {
      const next = prev.map((c) =>
        c.id === cardId ? { ...c, mastery, intervalLabel } : c
      );
      schedulePersist(activeStudio, { flashcards: next });
      return next;
    });
  };

  const filteredWorks = useMemo(() => {
    const q = worksSearch.trim().toLowerCase();
    return studios.filter((st) => {
      const mine = st._legacyPath || !st.ownerUid || st.ownerUid === authUid;
      const isShared = (st.collaboratorUids?.length || 1) > 1;
      if (worksFilter === 'mine' && !mine) return false;
      if (worksFilter === 'shared' && !isShared) return false;
      if (!q) return true;
      return (
        st.title.toLowerCase().includes(q) ||
        st.subjectName.toLowerCase().includes(q)
      );
    });
  }, [studios, worksFilter, worksSearch, authUid]);

  const renderPendingInvitesBanner = (compact = false) => {
    if (pendingStudioInvites.length === 0) return null;
    return (
      <div
        className={`rounded-2xl border border-amber-500/35 bg-amber-500/10 ${
          compact ? 'mb-2.5 px-3.5 py-2.5' : 'w-full max-w-lg p-4 text-left'
        }`}
      >
        <div className="mb-2 flex items-center gap-2 text-[12px] font-bold text-amber-800 dark:text-amber-200">
          <Mail className="h-3.5 w-3.5 shrink-0" />
          <span>
            Pending Studio Invitation{pendingStudioInvites.length === 1 ? '' : 's'} (
            {pendingStudioInvites.length})
          </span>
        </div>
        <div className="space-y-2">
          {pendingStudioInvites.map((inv) => {
            const ownerMeta = inv.collaboratorsMeta?.find((m) => m.uid === inv.ownerUid);
            const busy = respondingInviteId === inv.id;
            const isDirectLinkTarget = activeStudioId === inv.id;
            return (
              <div
                key={inv.id}
                className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border bg-surface px-3 py-2 shadow-2xs transition-all hover:shadow-sm ${
                  isDirectLinkTarget
                    ? 'border-[var(--accent-cobalt)] ring-1 ring-[var(--accent-cobalt)]/40'
                    : 'border-subtle'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-bold text-primary">
                    {inv.title}{' '}
                    <span className="font-normal text-secondary">· {inv.subjectName}</span>
                  </div>
                  <div className="text-[11.5px] text-muted">
                    Invited by{' '}
                    <strong className="text-primary">
                      {ownerMeta ? `${ownerMeta.name} (@${ownerMeta.handle})` : 'a classmate'}
                    </strong>{' '}
                    to co-edit live
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeclineInvite(inv)}
                    className="rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 text-[11.5px] font-semibold text-secondary transition-colors hover:border-rose-400 hover:text-[var(--accent-rose)] disabled:opacity-50"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAcceptInvite(inv)}
                    className="flex items-center gap-1 rounded-lg bg-[var(--accent-cobalt)] px-3 py-1.5 text-[11.5px] font-semibold text-white transition-all hover:opacity-95 disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <UserCheck className="h-3 w-3" />
                    )}
                    <span>Accept &amp; Join</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  /* =====================================================================
     EMPTY LAUNCHPAD (When student has 0 Study Studios yet — clean blank creation)
     ===================================================================== */
  if (!activeStudio) {
    return (
      <div className="studio-dot-grid flex h-[calc(100vh-64px)] w-full flex-col items-center justify-center gap-4 overflow-y-auto p-6">
        {renderPendingInvitesBanner(false)}
        <div className="axiom-panel w-full max-w-lg space-y-5 p-7 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
            <Palette className="h-7 w-7" />
          </div>
          <div>
            <h1 className="font-display text-[22px] font-extrabold text-primary">
              Visual Study Studio
            </h1>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-secondary">
              Create a clean workspace for your <strong>Whiteboard Canvas</strong>,{' '}
              <strong>Concept Mindmap</strong>, and <strong>Active Recall Flashcards</strong> —
              collaborate live with friends and invoke AI tools whenever you choose.
            </p>
          </div>

          <form onSubmit={handleCreateStudio} className="space-y-3 text-left">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-primary">
                Study Topic / Work Title *
              </label>
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Cellular Respiration, Microeconomics, Linear Algebra"
                className="w-full rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-[13.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
            </div>

            {subjects.length > 0 && (
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">
                  Link to Subject (attaches your notes)
                </label>
                <select
                  value={newSubjectId}
                  onChange={(e) => setNewSubjectId(e.target.value)}
                  className="w-full rounded-xl border border-subtle bg-canvas px-3 py-2.5 text-[13px] text-primary"
                >
                  <option value="">General Study (no subject linked)</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={creatingStudio || !newTitle.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-cobalt)] py-2.5 text-[13.5px] font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
            >
              {creatingStudio ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>{creatingStudio ? 'Creating Studio...' : 'Create Blank Studio'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  /* =====================================================================
     LEFT FLOATING / DOCKED PANEL: AI STUDY CO-PILOT & MATERIALS
     (When collapsed, renders ZERO empty white box — canvas expands to 100%!)
     ===================================================================== */
  const expandedCopilotPanel = (
    <aside
      className={`axiom-panel z-20 flex flex-col overflow-hidden transition-all ${
        fullScreen
          ? 'absolute left-4 top-16 max-h-[calc(100vh-88px)] w-[278px]'
          : 'max-h-[300px] w-full shrink-0 md:h-full md:max-h-none md:w-[260px] xl:w-[282px]'
      }`}
    >
      {/* Panel Header */}
      <div className="flex w-full items-center justify-between border-b border-subtle px-3.5 py-2.5">
        <span className="flex items-center gap-2 font-display text-[13px] font-bold text-primary">
          <Sparkles className="h-4 w-4 text-[var(--accent-cobalt)]" />
          <span>{translate(language, 'nav.copilot')}</span>
        </span>
        <button
          type="button"
          onClick={() => setPanelCollapsed(true)}
          title="Collapse AI Co-Pilot Panel"
          className="rounded-lg p-1 text-muted transition-colors hover:bg-elevated hover:text-primary"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-1 flex-col justify-between overflow-y-auto p-3.5">
        <div className="space-y-4">
          {/* Sources & Materials */}
          <div>
            <div className="mb-2 text-[11.5px] font-bold text-primary">Sources &amp; Materials</div>
            <div className="space-y-1.5">
              {activeStudio.materials.length === 0 ? (
                <p className="rounded-xl border border-dashed border-subtle bg-canvas px-3 py-2 text-[11.5px] text-muted">
                  No files attached yet. Attach Notes or Library items to ground AI.
                </p>
              ) : (
                activeStudio.materials.map((m) => (
                  <div
                    key={m.id}
                    className="group flex items-center justify-between gap-2 rounded-xl border border-subtle bg-canvas px-2.5 py-1.5 text-[12px]"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 text-primary">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--accent-cobalt)]" />
                      <span className="truncate font-medium">{m.title}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveMaterial(m.id)}
                      className="text-muted opacity-0 hover:text-[var(--accent-rose)] group-hover:opacity-100"
                      title="Remove source"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}

              <button
                type="button"
                onClick={() => setMaterialsModalOpen(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-subtle bg-surface py-1.5 text-[12px] font-semibold text-primary hover:border-strong hover:bg-elevated"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{translate(language, 'studio.addMaterials')}</span>
              </button>
            </div>
          </div>

          {/* Context-Aware AI Co-Pilot Assistant Actions (ZERO Read Aloud) */}
          <div className="border-t border-subtle pt-3.5">
            <div className="mb-2 text-[11.5px] font-bold text-primary">AI Co-Pilot Assistant</div>

            {studioMode === 'flashcards' && (
              <div className="mb-2.5 rounded-xl border border-subtle bg-canvas p-2.5 text-[11.5px]">
                <div className="font-semibold text-primary">Active Flashcard Session</div>
                <div className="mt-0.5 text-secondary">
                  {localCards.length} Cards ·{' '}
                  {localCards.filter((c) => c.mastery === 'mastered').length} Mastered
                </div>
                <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-cobalt)]">
                  <Zap className="h-3 w-3" />
                  <span>AI Conceptual Grading: Enabled</span>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              {studioMode === 'whiteboard' && (
                <>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handleGenerateMindmap()}
                    className="flex w-full items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left text-[12.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                  >
                    {aiBusy === 'mindmap' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-cobalt)]" />
                    ) : (
                      <GitBranch className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                    )}
                    <span>Generate Mindmap</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handleGenerateFlashcards(8)}
                    className="flex w-full items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left text-[12.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                  >
                    {aiBusy === 'flashcards' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-cobalt)]" />
                    ) : (
                      <Layers className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
                    )}
                    <span>Generate Flashcards</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handleExplainOnWhiteboard()}
                    className="flex w-full items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left text-[12.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                  >
                    {aiBusy === 'whiteboard' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-cobalt)]" />
                    ) : (
                      <PenTool className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                    )}
                    <span>Explain on Whiteboard</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() =>
                      localCards.length > 0
                        ? setStudioMode('flashcards')
                        : void handleGenerateFlashcards(6)
                    }
                    className="flex w-full items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left text-[12.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                  >
                    <FlaskConical className="h-3.5 w-3.5 text-[var(--accent-violet)]" />
                    <span>Quiz Me</span>
                  </button>
                </>
              )}

              {studioMode === 'mindmap' && (
                <>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy) || localNodes.length === 0}
                    onClick={() => void handleExpandMindmapNode()}
                    className="flex w-full items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left text-[12.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                  >
                    {aiBusy === 'expand' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-cobalt)]" />
                    ) : (
                      <Zap className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                    )}
                    <span>Expand Mindmap Node</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handleGenerateFlashcards(8)}
                    className="flex w-full items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left text-[12.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                  >
                    {aiBusy === 'flashcards' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-cobalt)]" />
                    ) : (
                      <Layers className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
                    )}
                    <span>Generate Flashcards</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioMode('whiteboard')}
                    className="flex w-full items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left text-[12.5px] font-semibold text-primary transition-colors hover:border-strong"
                  >
                    <PenTool className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                    <span>Switch to Whiteboard</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      localCards.length > 0
                        ? setStudioMode('flashcards')
                        : void handleGenerateFlashcards(6)
                    }
                    className="flex w-full items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left text-[12.5px] font-semibold text-primary transition-colors hover:border-strong"
                  >
                    <FlaskConical className="h-3.5 w-3.5 text-[var(--accent-violet)]" />
                    <span>Test Me on Nodes</span>
                  </button>
                </>
              )}

              {studioMode === 'flashcards' && (
                <>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy) || localCards.length === 0}
                    onClick={() => void handleAskCardHint()}
                    className="flex w-full items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left text-[12.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                  >
                    {aiBusy === 'hint' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-amber)]" />
                    ) : (
                      <Lightbulb className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                    )}
                    <span>Ask AI for Hint</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy) || localCards.length === 0}
                    onClick={() => void handleGenerateSimilarCard()}
                    className="flex w-full items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left text-[12.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                  >
                    {aiBusy === 'similar' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-cobalt)]" />
                    ) : (
                      <Zap className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                    )}
                    <span>Generate Similar Card</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(aiBusy)}
                    onClick={() => void handleGenerateFlashcards(6)}
                    className="flex w-full items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 text-left text-[12.5px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                  >
                    <FlaskConical className="h-3.5 w-3.5 text-[var(--accent-violet)]" />
                    <span>Generate More Cards</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Bottom AI Status + Quick Prompt Box */}
        <div className="mt-4 space-y-2.5 border-t border-subtle pt-3">
          {aiStatusNote && (
            <div className="rounded-xl border border-subtle bg-canvas px-3 py-2 text-[11.5px] leading-snug text-secondary">
              <strong className="text-[var(--accent-cobalt)]">Co-Pilot:</strong> {aiStatusNote}
            </div>
          )}

          <form onSubmit={handleStudioPromptSubmit} className="space-y-2">
            <textarea
              rows={2}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleStudioPromptSubmit(e);
                }
              }}
              placeholder="Ask Co-Pilot to generate, expand, or explain..."
              className="w-full resize-none rounded-xl border border-subtle bg-canvas p-2.5 text-[12.5px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={Boolean(aiBusy) || !aiPrompt.trim()}
                className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:opacity-95 disabled:opacity-45"
              >
                {aiBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Send</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </aside>
  );

  /* =====================================================================
     LIVE COLLABORATORS BADGE (Real Firestore collaborators only)
     ===================================================================== */
  const liveCollaboratorsBadge =
    activeCollaborators.length > 1 ? (
      <button
        type="button"
        onClick={() => setShareModalOpen(true)}
        className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[12px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-500/15 dark:text-emerald-300"
        title="Manage live Studio collaborators"
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
        <div className="flex -space-x-1.5">
          {activeCollaborators.slice(0, 3).map((c) =>
            c.avatarUrl ? (
              <img
                key={c.uid}
                src={c.avatarUrl}
                alt={c.name}
                className="h-5 w-5 rounded-full border border-surface object-cover"
              />
            ) : (
              <span
                key={c.uid}
                className="flex h-5 w-5 items-center justify-center rounded-full border border-surface bg-[var(--accent-cobalt)] text-[9px] font-bold text-white"
              >
                {getInitials(c.name)}
              </span>
            )
          )}
        </div>
        <span>Live · {activeCollaborators.length}</span>
      </button>
    ) : null;

  /* =====================================================================
     MODE SWITCHER PILL (Whiteboard Canvas | Mindmap View | Flashcards (N))
     ===================================================================== */
  const modePill = (
    <div className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-subtle bg-elevated/85 p-1">
      {(
        [
          { id: 'whiteboard', label: translate(language, 'studio.whiteboard'), icon: Palette },
          { id: 'mindmap', label: translate(language, 'studio.mindmap'), icon: GitBranch },
          {
            id: 'flashcards',
            label: `${translate(language, 'studio.flashcards')} (${localCards.length})`,
            icon: Layers,
          },
        ] as const
      ).map((tab) => {
        const Icon = tab.icon;
        const active = studioMode === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStudioMode(tab.id)}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-all duration-150 active:scale-[0.98] ${
              active
                ? 'bg-surface text-[var(--accent-cobalt)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                : 'text-secondary hover:bg-surface/65 hover:text-primary'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );

  const stageBody = (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Dedicated Clean Stage Header Strip (Zero floating collisions over Flashcards/Mindmap!) */}
      {!fullScreen && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-subtle bg-surface/95 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            {panelCollapsed && (
              <button
                type="button"
                onClick={() => setPanelCollapsed(false)}
                className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 text-[12px] font-semibold text-primary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                title="Open AI Study Co-Pilot & Materials"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                <span className="hidden sm:inline">AI Co-Pilot</span>
                <PanelLeftOpen className="h-3.5 w-3.5 text-muted" />
              </button>
            )}
          </div>
          <div className="flex flex-1 justify-center overflow-hidden">{modePill}</div>
          <div className="hidden w-12 sm:block" />
        </div>
      )}

      <div className="relative min-h-0 flex-1 overflow-hidden">

      {studioMode === 'whiteboard' && (
        <WhiteboardCanvas
          strokes={localStrokes}
          items={localItems}
          flashcards={localCards}
          studioTitle={activeStudio.title}
          onChange={({ strokes, items }) => {
            setLocalStrokes(strokes);
            setLocalItems(items);
            schedulePersist(activeStudio, { strokes, items });
          }}
          onRateFlashcard={handleRateFlashcard}
          onOpenFlashcardsMode={() => setStudioMode('flashcards')}
        />
      )}

      {studioMode === 'mindmap' && (
        <MindmapCanvas
          nodes={localNodes}
          flashcards={localCards}
          selectedNodeId={selectedNodeId}
          expandingNode={aiBusy === 'expand'}
          generatingMap={aiBusy === 'mindmap'}
          onSelectNode={setSelectedNodeId}
          onChangeNodes={(next) => {
            setLocalNodes(next);
            schedulePersist(activeStudio, { mindmapNodes: next });
          }}
          onAiGenerateMap={() => void handleGenerateMindmap()}
          onAiExpandNode={(node) => void handleExpandMindmapNode(node)}
          onCreateFlashcardFromNode={(node) => void handleCreateFlashcardFromNode(node)}
          onStudyFlashcard={(cardId) => {
            setActiveFlashcardId(cardId);
            setJumpToCardRequest((prev) => ({ cardId, nonce: (prev?.nonce ?? 0) + 1 }));
            setStudioMode('flashcards');
          }}
        />
      )}

      {studioMode === 'flashcards' && (
        <FlashcardsDeckView
          studioTitle={activeStudio.title}
          cards={localCards}
          jumpRequest={jumpToCardRequest}
          generatingDeck={aiBusy === 'flashcards'}
          aiHint={cardHint}
          onSelectCardId={setActiveFlashcardId}
          onChangeCards={(next) => {
            setLocalCards(next);
            schedulePersist(activeStudio, { flashcards: next });
          }}
          onRateCard={handleRateFlashcard}
          onAiGenerateDeck={() => void handleGenerateFlashcards(8)}
          onEvaluatorFeedback={(fb) => fb && setAiStatusNote(fb)}
        />
      )}
      </div>
    </div>
  );

  /* =====================================================================
     MODALS: NEW STUDIO / MATERIALS / SHARE & LIVE COLLAB / ALL WORKS DRAWER
     ===================================================================== */
  function renderNewStudioModal() {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        onClick={() => !creatingStudio && setNewModalOpen(false)}
      >
        <form
          onSubmit={handleCreateStudio}
          onClick={(e) => e.stopPropagation()}
          className="axiom-panel w-full max-w-md space-y-4 p-6"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-[17px] font-bold text-primary">New Studio Work</h3>
              <p className="text-[12px] text-secondary">
                Starts as a clean blank canvas — generate AI content only when you choose.
              </p>
            </div>
            <button type="button" onClick={() => setNewModalOpen(false)}>
              <X className="h-4 w-4 text-secondary" />
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-primary">
                Work / Unit Title *
              </label>
              <input
                required
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Organic Chemistry Reactions, World History Ch. 6"
                className="w-full rounded-xl border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
            </div>

            {subjects.length > 0 && (
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">
                  Link Subject (optional)
                </label>
                <select
                  value={newSubjectId}
                  onChange={(e) => setNewSubjectId(e.target.value)}
                  className="w-full rounded-xl border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary"
                >
                  <option value="">General Study</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setNewModalOpen(false)}
              className="rounded-xl border border-subtle px-3.5 py-2 text-[12.5px] font-semibold text-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingStudio || !newTitle.trim()}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white disabled:opacity-50"
            >
              {creatingStudio && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{creatingStudio ? 'Creating...' : 'Create Work'}</span>
            </button>
          </div>
        </form>
      </div>
    );
  }

  function renderMaterialsModal() {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        onClick={() => setMaterialsModalOpen(false)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="axiom-panel w-full max-w-lg space-y-4 p-6"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-[17px] font-bold text-primary">
                Attach Study Materials
              </h3>
              <p className="text-[12px] text-secondary">
                Attached sources ground AI Mindmaps, Flashcards, and Whiteboard cards.
              </p>
            </div>
            <button type="button" onClick={() => setMaterialsModalOpen(false)}>
              <X className="h-4 w-4 text-secondary" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-xl bg-elevated p-1 text-[12px] font-semibold">
            {(
              [
                { id: 'notes', label: `My Notes (${notes.length})`, icon: BookMarked },
                { id: 'library', label: `Library (${myLibrary.length})`, icon: BookOpen },
                { id: 'custom', label: 'Paste / Upload', icon: Upload },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMatTab(t.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition-all duration-150 active:scale-[0.98] ${
                    matTab === t.id
                      ? 'bg-surface text-primary shadow-xs'
                      : 'text-secondary hover:bg-surface/75 hover:text-[var(--accent-cobalt)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {matTab === 'notes' && (
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {notes.length === 0 ? (
                <p className="py-8 text-center text-[12.5px] text-muted">
                  No study notes found yet. Write notes in Subjects &amp; Notes or use Paste / Upload.
                </p>
              ) : (
                notes.map((n) => {
                  const attached = activeStudio?.materials.some((m) => m.id === `mat_${n.id}`);
                  return (
                    <button
                      key={n.id}
                      type="button"
                      disabled={attached}
                      onClick={() =>
                        void handleAddMaterial({
                          id: `mat_${n.id}`,
                          kind: 'note',
                          refId: n.id,
                          title: `${n.title}.md`,
                          excerpt: n.contentMarkdown.slice(0, 5500),
                        })
                      }
                      className="flex w-full items-center justify-between rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-left hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                    >
                      <span className="truncate text-[13px] font-semibold text-primary">
                        {n.title}
                      </span>
                      <span className="text-[11px] font-semibold text-[var(--accent-cobalt)]">
                        {attached ? 'Attached' : '+ Attach'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {matTab === 'library' && (
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {myLibrary.length === 0 ? (
                <p className="py-8 text-center text-[12.5px] text-muted">
                  No Library items saved yet.
                </p>
              ) : (
                myLibrary.map((item) => {
                  const attached = activeStudio?.materials.some((m) => m.id === `lib_${item.id}`);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={attached || extractingMatFile}
                      onClick={async () => {
                        setExtractingMatFile(true);
                        try {
                          const excerpt = await extractStudyTextFromLibraryItem(item, {
                            aiSettings,
                            onCircuitTrip: tripGroqCircuitBreaker,
                            maxChars: 5800,
                          });
                          await handleAddMaterial({
                            id: `lib_${item.id}`,
                            kind: 'library',
                            refId: item.id,
                            title: item.title,
                            excerpt,
                          });
                        } finally {
                          setExtractingMatFile(false);
                        }
                      }}
                      className="flex w-full items-center justify-between rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-left hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-primary">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-muted">
                          {item.category} · {item.resourceType.replace('_', ' ')}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold text-[var(--accent-cobalt)]">
                        {attached ? 'Attached' : extractingMatFile ? 'Reading...' : '+ Attach'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {matTab === 'custom' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!customMatTitle.trim() || !customMatText.trim()) return;
                void handleAddMaterial({
                  id: `cust_${Date.now().toString(36)}`,
                  kind: 'custom',
                  title: customMatTitle.trim(),
                  excerpt: customMatText.trim().slice(0, 6000),
                });
                setCustomMatTitle('');
                setCustomMatText('');
                setMaterialsModalOpen(false);
              }}
              className="space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-secondary">
                  Upload any file (PDF, Word, Slides, Image, Text/Code) or paste notes:
                </span>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent-cobalt)] transition-colors hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]/50">
                  {extractingMatFile ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Extracting...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Any File</span>
                    </>
                  )}
                  <input
                    type="file"
                    disabled={extractingMatFile}
                    accept="image/*,.pdf,.docx,.pptx,.xlsx,.txt,.md,.markdown,.csv,.tsv,.json,.xml,.yaml,.yml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.cs,.sql,.tex,.rtf,.log"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadAnyMaterialFile(f);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>
              <input
                required
                value={customMatTitle}
                onChange={(e) => setCustomMatTitle(e.target.value)}
                placeholder="Material title (e.g., Chapter 4 Lecture Notes)"
                className="w-full rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12.5px] text-primary"
              />
              <textarea
                required
                rows={5}
                value={customMatText}
                onChange={(e) => setCustomMatText(e.target.value)}
                placeholder="Paste key paragraphs, formulas, or study guide text..."
                className="w-full rounded-xl border border-subtle bg-canvas p-3 text-[12.5px] text-primary"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white"
                >
                  Attach Material
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  function renderShareCollabModal() {
    if (!activeStudio) return null;
    const collabSet = new Set(activeCollaborators.map((c) => c.uid));
    const pendingSet = new Set(activePendingInvites.map((p) => p.uid));
    const availableFriends = friendResults.filter(
      (u) => !collabSet.has(u.uid) && !pendingSet.has(u.uid)
    );
    const shareUrl = `${window.location.origin}/studio/${activeStudio.id}`;

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        onClick={() => setShareModalOpen(false)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="axiom-panel flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
            <div>
              <h3 className="flex items-center gap-2 font-display text-[17px] font-bold text-primary">
                <Users className="h-4 w-4 text-[var(--accent-cobalt)]" />
                <span>Share &amp; Live Collaborate</span>
              </h3>
              <p className="text-[12px] text-secondary">
                Work together in real time on Whiteboard, Mindmap, and Flashcards.
              </p>
            </div>
            <button type="button" onClick={() => setShareModalOpen(false)}>
              <X className="h-4 w-4 text-secondary" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {/* Current Live Collaborators */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[12px] font-bold text-primary">
                  Live Collaborators ({activeCollaborators.length})
                </span>
                {activeStudio.lastEditedBy && (
                  <span className="text-[11px] text-muted">
                    Last edit by {activeStudio.lastEditedBy}
                  </span>
                )}
              </div>
              <div className="space-y-1.5">
                {activeCollaborators.map((c) => {
                  const isRowOwner =
                    activeStudio._legacyPath ||
                    !activeStudio.ownerUid ||
                    c.uid === activeStudio.ownerUid;
                  return (
                    <div
                      key={c.uid}
                      className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {c.avatarUrl ? (
                          <img
                            src={c.avatarUrl}
                            alt={c.name}
                            className="h-8 w-8 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-cobalt-soft)] text-[11px] font-bold text-[var(--accent-cobalt)]">
                            {getInitials(c.name)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-semibold text-primary">
                            {c.name}{' '}
                            {c.uid === authUid && (
                              <span className="text-[11px] font-normal text-muted">(You)</span>
                            )}
                          </div>
                          <div className="truncate text-[11px] text-muted">@{c.handle}</div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            isRowOwner
                              ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                              : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {isRowOwner ? 'Owner' : 'Live Editor'}
                        </span>

                        {c.uid !== authUid && (
                          <button
                            type="button"
                            disabled={notifyingUid === c.uid}
                            onClick={() => void handleNotifyFriendInDM(c)}
                            title="Send Studio link in DM"
                            className="rounded-lg border border-subtle bg-surface p-1.5 text-secondary hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] disabled:opacity-50"
                          >
                            {notifyingUid === c.uid ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <MessageSquare className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}

                        {isOwnerOfActive && !isRowOwner && (
                          <button
                            type="button"
                            disabled={removingUid === c.uid}
                            onClick={() => void handleRemoveCollaborator(c.uid, c.name)}
                            title="Remove access"
                            className="rounded-lg border border-subtle bg-surface p-1.5 text-muted hover:border-rose-400 hover:text-[var(--accent-rose)] disabled:opacity-50"
                          >
                            {removingUid === c.uid ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <UserMinus className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pending Invitations (Awaiting Acceptance) */}
            {activePendingInvites.length > 0 && (
              <div className="border-t border-subtle pt-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[12px] font-bold text-primary">
                    <Clock className="h-3.5 w-3.5 text-amber-500" />
                    <span>Pending Invites ({activePendingInvites.length})</span>
                  </span>
                  <span className="text-[11px] text-muted">Awaiting acceptance</span>
                </div>
                <div className="space-y-1.5">
                  {activePendingInvites.map((p) => (
                    <div
                      key={p.uid}
                      className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {p.avatarUrl ? (
                          <img
                            src={p.avatarUrl}
                            alt={p.name}
                            className="h-7 w-7 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-[10.5px] font-bold text-amber-700 dark:text-amber-300">
                            {getInitials(p.name)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-semibold text-primary">
                            {p.name}
                          </div>
                          <div className="truncate text-[11px] text-muted">@{p.handle}</div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                          Pending
                        </span>
                        <button
                          type="button"
                          disabled={notifyingUid === p.uid}
                          onClick={() => void handleNotifyFriendInDM(p)}
                          title="Send invitation link in DM"
                          className="rounded-lg border border-subtle bg-surface p-1.5 text-secondary hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] disabled:opacity-50"
                        >
                          {notifyingUid === p.uid ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <MessageSquare className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {isOwnerOfActive && (
                          <button
                            type="button"
                            disabled={cancelingInviteUid === p.uid}
                            onClick={() => void handleCancelInvite(p.uid, p.name)}
                            title="Cancel invitation"
                            className="rounded-lg border border-subtle bg-surface p-1.5 text-muted hover:border-rose-400 hover:text-[var(--accent-rose)] disabled:opacity-50"
                          >
                            {cancelingInviteUid === p.uid ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <X className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Invite Registered Friends (Sends Pending Invite — requires friend to Accept) */}
            {isOwnerOfActive ? (
              <div className="border-t border-subtle pt-4">
                <label className="mb-0.5 block text-[12px] font-bold text-primary">
                  Invite Friends to Co-Edit Live
                </label>
                <p className="mb-2 text-[11.5px] text-muted">
                  Invited friends will see a Studio invitation and must accept before joining.
                </p>
                <div className="relative mb-2.5">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                  <input
                    value={friendQuery}
                    onChange={(e) => setFriendQuery(e.target.value)}
                    placeholder="Search classmates by name, @handle, or school..."
                    className="w-full rounded-xl border border-subtle bg-canvas py-2 pl-9 pr-3 text-[12.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
                  />
                </div>

                <div className="max-h-44 space-y-1.5 overflow-y-auto">
                  {loadingFriends ? (
                    <div className="flex items-center justify-center gap-2 py-5 text-[12px] text-muted">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Searching classmates...</span>
                    </div>
                  ) : availableFriends.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-subtle bg-canvas px-3 py-4 text-center text-[12px] text-muted">
                      {friendQuery.trim()
                        ? 'No matching classmates found.'
                        : 'No other registered classmates to add right now.'}
                    </p>
                  ) : (
                    availableFriends.map((friend) => (
                      <div
                        key={friend.uid}
                        className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {friend.avatarUrl ? (
                            <img
                              src={friend.avatarUrl}
                              alt={friend.name}
                              className="h-7 w-7 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-elevated text-[10.5px] font-bold text-primary">
                              {getInitials(friend.name)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-[12.5px] font-semibold text-primary">
                              {friend.name}
                            </div>
                            <div className="truncate text-[11px] text-muted">
                              @{friend.handle}
                              {friend.school ? ` · ${friend.school}` : ''}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={invitingUid === friend.uid}
                          onClick={() => void handleInviteFriend(friend)}
                          className="flex shrink-0 items-center gap-1 rounded-lg bg-[var(--accent-cobalt)] px-2.5 py-1.5 text-[11.5px] font-semibold text-white transition-all hover:opacity-95 disabled:opacity-50"
                        >
                          {invitingUid === friend.uid ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <UserPlus className="h-3 w-3" />
                          )}
                          <span>Send Invite</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-[12px] text-secondary">
                You are collaborating live on this shared Studio. Only the owner can add or remove
                collaborators.
              </div>
            )}

            {/* Direct Link, Chat Rooms & Markdown Summary */}
            <div className="space-y-3 border-t border-subtle pt-4">
              <div>
                <div className="mb-1.5 text-[12px] font-bold text-primary">Direct Studio Link</div>
                <div className="flex items-center gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12px] text-secondary">
                    <Link2 className="h-3.5 w-3.5 shrink-0 text-muted" />
                    <span className="truncate font-mono text-[11.5px]">{shareUrl}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyStudioLink}
                    className="flex shrink-0 items-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 py-2 text-[12px] font-semibold text-primary hover:border-[var(--accent-cobalt)]"
                  >
                    {copiedLink ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              {chatRooms.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[11.5px] font-semibold text-secondary">
                    Quick-send link to your Chat Rooms:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {chatRooms.slice(0, 6).map((room) => (
                      <button
                        key={room.id}
                        type="button"
                        disabled={sendingRoomId === room.id}
                        onClick={() => void handleSendToChatRoom(room.id, room.name)}
                        className="flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-[11.5px] font-medium text-primary hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                      >
                        {sendingRoomId === room.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <MessageSquare className="h-3 w-3 text-[var(--accent-cobalt)]" />
                        )}
                        <span className="max-w-[140px] truncate">{room.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-subtle bg-canvas px-3.5 py-2.5">
                <div className="text-[12px]">
                  <div className="font-semibold text-primary">Export Study Summary</div>
                  <div className="text-[11px] text-muted">
                    Copies Mindmap &amp; Flashcards as Markdown text.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyMarkdownSummary}
                  className="rounded-lg border border-subtle bg-surface px-3 py-1.5 text-[11.5px] font-semibold text-primary hover:border-strong"
                >
                  Copy Markdown
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderWorksDrawerModal() {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        onClick={() => setWorksDrawerOpen(false)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="axiom-panel flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle px-5 py-4">
            <div>
              <h3 className="flex items-center gap-2 font-display text-[17px] font-bold text-primary">
                <LayoutGrid className="h-4 w-4 text-[var(--accent-cobalt)]" />
                <span>All Studio Works ({studios.length})</span>
              </h3>
              <p className="text-[12px] text-secondary">
                Switch between your drafts and live shared Studios anytime.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setWorksDrawerOpen(false);
                  setNewModalOpen(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-95"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Work</span>
              </button>
              <button type="button" onClick={() => setWorksDrawerOpen(false)}>
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle bg-canvas/60 px-5 py-2.5">
            <div className="inline-flex rounded-xl bg-elevated p-0.5 text-[12px] font-semibold">
              {(
                [
                  { id: 'all', label: `All (${studios.length})` },
                  {
                    id: 'mine',
                    label: `My Works (${
                      studios.filter((s) => s._legacyPath || !s.ownerUid || s.ownerUid === authUid)
                        .length
                    })`,
                  },
                  {
                    id: 'shared',
                    label: `Shared (${
                      studios.filter((s) => (s.collaboratorUids?.length || 1) > 1).length
                    })`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorksFilter(tab.id)}
                  className={`rounded-lg px-3 py-1 transition-all duration-150 active:scale-[0.98] ${
                    worksFilter === tab.id
                      ? 'bg-surface text-primary shadow-xs'
                      : 'text-secondary hover:bg-surface/75 hover:text-[var(--accent-cobalt)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                value={worksSearch}
                onChange={(e) => setWorksSearch(e.target.value)}
                placeholder="Filter works..."
                className="w-full rounded-xl border border-subtle bg-surface py-1.5 pl-8 pr-3 text-[12px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2">
            {filteredWorks.length === 0 ? (
              <div className="col-span-full py-10 text-center text-[13px] text-muted">
                No matching Studio works found.
              </div>
            ) : (
              filteredWorks.map((st) => {
                const isSelected = st.id === activeStudio?.id;
                const isOwner = st._legacyPath || !st.ownerUid || st.ownerUid === authUid;
                const collabCount = st.collaboratorUids?.length || 1;
                const isRenaming = renamingStudioId === st.id;

                return (
                  <div
                    key={st.id}
                    className={`group flex flex-col justify-between rounded-2xl border p-4 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md ${
                      isSelected
                        ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]/45 shadow-xs'
                        : 'border-subtle bg-canvas hover:border-[var(--accent-cobalt)]/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        {isRenaming ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleSaveRename(st);
                            }}
                            className="flex flex-1 items-center gap-1.5"
                          >
                            <input
                              autoFocus
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onBlur={() => void handleSaveRename(st)}
                              className="w-full rounded-lg border border-[var(--accent-cobalt)] bg-surface px-2 py-1 text-[13px] font-bold text-primary focus:outline-none"
                            />
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveStudioId(st.id);
                              setWorksDrawerOpen(false);
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="truncate font-display text-[14.5px] font-bold text-primary">
                              {st.title}
                            </div>
                            <div className="mt-0.5 truncate text-[11.5px] text-secondary">
                              {st.subjectName}
                            </div>
                          </button>
                        )}

                        <div className="flex shrink-0 items-center gap-1">
                          {collabCount > 1 && (
                            <span className="flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                              <Users className="h-3 w-3" />
                              {collabCount}
                            </span>
                          )}
                          {!isOwner && (
                            <span className="rounded-full bg-elevated px-2 py-0.5 text-[10px] font-semibold text-secondary">
                              Shared
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                        <span>{st.items.length + st.strokes.length} canvas items</span>
                        <span>·</span>
                        <span>{st.mindmapNodes.length} nodes</span>
                        <span>·</span>
                        <span>{st.flashcards.length} cards</span>
                      </div>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between border-t border-subtle pt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveStudioId(st.id);
                          setWorksDrawerOpen(false);
                        }}
                        className="text-[12px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                      >
                        {isSelected ? 'Currently Open' : 'Open Work →'}
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingStudioId(st.id);
                            setRenameDraft(st.title);
                          }}
                          title="Rename work"
                          className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-primary"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveStudioId(st.id);
                            setWorksDrawerOpen(false);
                            setShareModalOpen(true);
                          }}
                          title="Share & collaborate"
                          className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-[var(--accent-cobalt)]"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteStudio(st)}
                            title="Delete work"
                            className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-[var(--accent-rose)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  /* =====================================================================
     FULL SCREEN IMMERSIVE MODE
     ===================================================================== */
  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-40 flex flex-col bg-canvas">
        {/* Floating Full-Screen Top Bar */}
        <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="pointer-events-auto relative flex items-center gap-2.5">
            <AxiomLogo size={34} />
            <button
              type="button"
              onClick={() => setFullScreenMenuOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-xl border border-subtle bg-surface/95 px-3 py-1.5 text-[12.5px] font-medium text-secondary shadow-xs backdrop-blur-md hover:border-strong"
            >
              <strong className="text-primary">Studio</strong> · {activeStudio.subjectName} ·{' '}
              <span className="max-w-[180px] truncate font-semibold text-primary">
                {activeStudio.title}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-muted" />
            </button>

            {fullScreenMenuOpen && (
              <div className="axiom-panel absolute left-11 top-11 z-40 w-72 p-1.5">
                <div className="max-h-60 space-y-0.5 overflow-y-auto">
                  {studios.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setActiveStudioId(st.id);
                        setFullScreenMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left ${
                        st.id === activeStudio.id
                          ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                          : 'hover:bg-elevated'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[12.5px] font-bold">{st.title}</div>
                        <div className="truncate text-[10.5px] opacity-75">
                          {st.subjectName} · {st.mindmapNodes.length} nodes · {st.flashcards.length}{' '}
                          cards
                        </div>
                      </div>
                      {(st.collaboratorUids?.length || 1) > 1 && (
                        <Users className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      )}
                    </button>
                  ))}
                </div>
                <div className="mt-1 border-t border-subtle pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setFullScreenMenuOpen(false);
                      setNewModalOpen(true);
                    }}
                    className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-2 text-[12.5px] font-semibold text-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>New Studio Work</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="pointer-events-auto">{modePill}</div>

          <div className="pointer-events-auto flex items-center gap-2">
            {liveCollaboratorsBadge}
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="flex items-center gap-1.5 rounded-xl border border-subtle bg-surface/95 px-3 py-1.5 text-[12.5px] font-semibold text-primary shadow-xs hover:border-strong"
            >
              <Share2 className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={() => setFullScreen(false)}
              className="flex items-center gap-1.5 rounded-xl border border-strong bg-surface/95 px-3.5 py-1.5 text-[12.5px] font-semibold text-primary shadow-xs hover:bg-elevated"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>Exit Full Screen [Esc]</span>
            </button>
          </div>
        </header>

        {/* Left Floating Co-Pilot Card OR Sleek Compact Re-open Pill when Collapsed */}
        {panelCollapsed ? (
          <button
            type="button"
            onClick={() => setPanelCollapsed(false)}
            className="absolute left-4 top-16 z-30 flex items-center gap-1.5 rounded-xl border border-subtle bg-surface/95 px-3 py-1.5 text-[12px] font-semibold text-primary shadow-sm backdrop-blur-md hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
            <span>AI Co-Pilot</span>
            <PanelLeftOpen className="h-3.5 w-3.5 text-muted" />
          </button>
        ) : (
          expandedCopilotPanel
        )}

        {/* Full-Viewport Canvas / Mindmap / Flashcards Stage */}
        <div className="flex flex-1 overflow-hidden pt-14">{stageBody}</div>

        {materialsModalOpen && renderMaterialsModal()}
        {newModalOpen && renderNewStudioModal()}
        {shareModalOpen && renderShareCollabModal()}
        {worksDrawerOpen && renderWorksDrawerModal()}
      </div>
    );
  }

  /* =====================================================================
     STANDARD MODE INSIDE AXIOM CAMPUS SHELL
     ===================================================================== */
  return (
    <div className="flex h-[calc(100vh-64px)] flex-col overflow-hidden px-5 py-3.5 sm:px-6">
      {/* Row 1: Studio Title, Live Status & Primary Controls */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-[21px] font-extrabold tracking-tight text-primary">
            Studio
          </h1>
          <span className="hidden text-muted sm:inline">·</span>
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-secondary">
            <span className="font-semibold text-primary">{activeStudio.subjectName}</span>
            <span>·</span>
            <span>
              {activeStudio.materials.length}{' '}
              {activeStudio.materials.length === 1 ? 'Material' : 'Materials'}
            </span>
            <span>·</span>
            <span>
              {localNodes.length} {localNodes.length === 1 ? 'Node' : 'Nodes'}
            </span>
            <span>·</span>
            <span>
              {localCards.length} {localCards.length === 1 ? 'Flashcard' : 'Flashcards'}
            </span>
          </div>
          {liveCollaboratorsBadge}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleSidebarCollapsed()}
            title={sidebarCollapsed ? 'Show akademiai sidebar' : 'Hide akademiai sidebar'}
            className="hidden h-8 w-8 items-center justify-center rounded-xl border border-subtle bg-surface text-secondary shadow-xs transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] lg:flex"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setShareModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[12.5px] font-semibold text-primary shadow-xs hover:border-[var(--accent-cobalt)]"
          >
            <Users className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
            <span>{translate(language, 'studio.shareCoEdit')}</span>
          </button>
          <button
            type="button"
            onClick={() => setFullScreen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-3.5 py-1.5 text-[12.5px] font-semibold text-white shadow-xs hover:opacity-95"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>{translate(language, 'studio.fullScreen')}</span>
          </button>
        </div>
      </div>

      {/* Pending Studio Invitations Banner (friends must explicitly Accept before joining) */}
      {renderPendingInvitesBanner(true)}

      {/* Row 2: Dedicated Visible Studio Works Switcher Panel */}
      <div className="mb-3 flex items-center gap-2 rounded-2xl border border-subtle bg-surface/90 px-2.5 py-1.5 shadow-2xs">
        <button
          type="button"
          onClick={() => setWorksDrawerOpen(true)}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-subtle bg-canvas px-2.5 py-1.5 text-[12px] font-bold text-primary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
          title="View & manage all Studio works"
        >
          <LayoutGrid className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
          <span>Works ({studios.length})</span>
        </button>

        <div className="h-5 w-px shrink-0 bg-subtle" />

        {/* Horizontal Scrollable Drafts / Works Tabs */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
          {studios.map((st) => {
            const isSelected = st.id === activeStudio.id;
            const isOwner = st._legacyPath || !st.ownerUid || st.ownerUid === authUid;
            const collabCount = st.collaboratorUids?.length || 1;
            return (
              <div
                key={st.id}
                className={`group flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[12px] transition-all duration-150 hover:-translate-y-[1px] hover:shadow-xs ${
                  isSelected
                    ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] shadow-2xs'
                    : 'border-subtle bg-canvas text-secondary hover:border-[var(--accent-cobalt)]/55 hover:text-primary'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveStudioId(st.id)}
                  className="flex items-center gap-1.5 text-left"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isSelected ? 'bg-[var(--accent-cobalt)]' : 'bg-muted/50'
                    }`}
                  />
                  <span className="max-w-[160px] truncate font-semibold">{st.title}</span>
                  {collabCount > 1 && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.2 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      <Users className="h-2.5 w-2.5" />
                      {collabCount}
                    </span>
                  )}
                  {!isOwner && collabCount <= 1 && (
                    <span className="rounded-full bg-elevated px-1.5 text-[10px] font-semibold">
                      Shared
                    </span>
                  )}
                </button>
                {isOwner && studios.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteStudio(st)}
                    title={`Delete "${st.title}"`}
                    className="rounded p-0.5 opacity-0 transition-opacity hover:text-[var(--accent-rose)] group-hover:opacity-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setNewModalOpen(true)}
          className="flex shrink-0 items-center gap-1 rounded-xl border border-dashed border-[var(--accent-cobalt)]/50 bg-[var(--accent-cobalt-soft)]/50 px-2.5 py-1.5 text-[12px] font-semibold text-[var(--accent-cobalt)] transition-colors hover:bg-[var(--accent-cobalt-soft)]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Work</span>
        </button>
      </div>

      {/* Main Split Body: Left AI Co-Pilot Card (ONLY when expanded!) + Full-Width Visual Canvas */}
      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
        {!panelCollapsed && expandedCopilotPanel}
        <section className="axiom-card relative flex min-h-[380px] flex-1 overflow-hidden">
          {stageBody}
        </section>
      </div>

      {materialsModalOpen && renderMaterialsModal()}
      {newModalOpen && renderNewStudioModal()}
      {shareModalOpen && renderShareCollabModal()}
      {worksDrawerOpen && renderWorksDrawerModal()}
    </div>
  );
}
