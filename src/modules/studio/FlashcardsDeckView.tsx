import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  StickyNote,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownView } from '../../components/MarkdownView';
import { gradeFlashcardAnswer } from '../../services/studioAiService';
import { useCampusStore } from '../../store/useCampusStore';
import type { FlashcardMastery, StudioFlashcard } from '../../types';
import { translate } from '../../utils/i18n';

interface FlashcardsDeckViewProps {
  studioTitle: string;
  cards: StudioFlashcard[];
  jumpRequest?: { cardId: string; nonce: number } | null;
  generatingDeck: boolean;
  aiHint: string | null;
  onSelectCardId: (id: string | null) => void;
  onChangeCards: (next: StudioFlashcard[]) => void;
  onRateCard: (cardId: string, mastery: FlashcardMastery, intervalLabel: string) => void;
  onAiGenerateDeck: () => void;
  onEvaluatorFeedback: (feedback: string | null) => void;
}

export function FlashcardsDeckView({
  studioTitle,
  cards,
  jumpRequest = null,
  generatingDeck,
  aiHint,
  onSelectCardId,
  onChangeCards,
  onRateCard,
  onAiGenerateDeck,
  onEvaluatorFeedback,
}: FlashcardsDeckViewProps) {
  const { aiSettings, language, tripGroqCircuitBreaker, pushToast } = useCampusStore();

  // Track active card by stable ID (with index fallback) so rating mutations or Firestore echoes
  // NEVER cause the card index to bounce back and forth!
  const [currentCardId, setCurrentCardId] = useState<string | null>(() => cards[0]?.id ?? null);
  const [flipped, setFlipped] = useState(false);

  // Typed Answer + AI Conceptual Grading
  const [typedAnswer, setTypedAnswer] = useState('');
  const [grading, setGrading] = useState(false);
  const [gradeResult, setGradeResult] = useState<{
    verdict: 'correct' | 'partial' | 'incorrect';
    matchPercent: number;
    feedback: string;
  } | null>(null);

  // Session accuracy tracking
  const [sessionTotal, setSessionTotal] = useState(0);
  const [sessionRight, setSessionRight] = useState(0);

  // Personal note toggle & DIRECT INLINE Editing/Creating right inside the card (NO popup modal!)
  const [noteOpen, setNoteOpen] = useState(false);
  const [inlineEditorMode, setInlineEditorMode] = useState<'none' | 'edit' | 'create'>('none');
  const [frontDraft, setFrontDraft] = useState('');
  const [backDraft, setBackDraft] = useState('');
  const [topicDraft, setTopicDraft] = useState('');

  // One-way external jump ONLY when jumpRequest.nonce increments (e.g., Mindmap "Study This Node")
  const lastJumpNonceRef = useRef<number>(0);
  useEffect(() => {
    if (!jumpRequest || jumpRequest.nonce === lastJumpNonceRef.current) return;
    lastJumpNonceRef.current = jumpRequest.nonce;
    const exists = cards.some((c) => c.id === jumpRequest.cardId);
    if (exists) {
      setCurrentCardId(jumpRequest.cardId);
      setFlipped(false);
      setTypedAnswer('');
      setGradeResult(null);
      setInlineEditorMode('none');
    }
  }, [jumpRequest, cards]);

  // Resolve stable current index from currentCardId without snapping back on rating updates
  const resolvedIndex = useMemo(() => {
    if (cards.length === 0) return -1;
    if (currentCardId) {
      const idx = cards.findIndex((c) => c.id === currentCardId);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [cards, currentCardId]);

  const currentCard = resolvedIndex >= 0 ? cards[resolvedIndex] : null;

  // Keep currentCardId initialized when a new deck finishes generating
  useEffect(() => {
    if (cards.length === 0) {
      if (currentCardId !== null) setCurrentCardId(null);
      return;
    }
    if (!currentCardId || !cards.some((c) => c.id === currentCardId)) {
      setCurrentCardId(cards[0].id);
    }
  }, [cards, currentCardId]);

  // One-way report to parent (for AI Hint context) — never fed back into index state!
  const lastReportedIdRef = useRef<string | null>(null);
  useEffect(() => {
    const id = currentCard?.id ?? null;
    if (id !== lastReportedIdRef.current) {
      lastReportedIdRef.current = id;
      onSelectCardId(id);
    }
  }, [currentCard?.id, onSelectCardId]);

  const resetCardTurn = useCallback(() => {
    setFlipped(false);
    setTypedAnswer('');
    setGradeResult(null);
    setNoteOpen(false);
    setInlineEditorMode('none');
    onEvaluatorFeedback(null);
  }, [onEvaluatorFeedback]);

  const goNext = useCallback(() => {
    if (cards.length === 0) return;
    const nextIdx = (Math.max(0, resolvedIndex) + 1) % cards.length;
    resetCardTurn();
    setCurrentCardId(cards[nextIdx].id);
  }, [cards, resolvedIndex, resetCardTurn]);

  const goPrev = useCallback(() => {
    if (cards.length === 0) return;
    const prevIdx = (Math.max(0, resolvedIndex) - 1 + cards.length) % cards.length;
    resetCardTurn();
    setCurrentCardId(cards[prevIdx].id);
  }, [cards, resolvedIndex, resetCardTurn]);

  const handleRate = useCallback(
    (mastery: FlashcardMastery, intervalLabel: string, wasCorrect: boolean) => {
      if (!currentCard) return;
      const ratedId = currentCard.id;
      const nextIdx = cards.length > 1 ? (Math.max(0, resolvedIndex) + 1) % cards.length : 0;
      const nextCardId = cards[nextIdx]?.id ?? ratedId;

      // Advance cleanly to next card ID first, then persist rating without bouncing
      resetCardTurn();
      setCurrentCardId(nextCardId);
      setSessionTotal((t) => t + 1);
      if (wasCorrect) setSessionRight((r) => r + 1);
      onRateCard(ratedId, mastery, intervalLabel);
    },
    [currentCard, cards, resolvedIndex, resetCardTurn, onRateCard]
  );

  // Keyboard shortcuts: Space (flip), 1/2/3 (rate), Left/Right (navigate)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!currentCard || inlineEditorMode !== 'none') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (flipped && e.key === '1') {
        handleRate('review', '1 min', false);
      } else if (flipped && e.key === '2') {
        handleRate('review', '10 min', false);
      } else if (flipped && e.key === '3') {
        handleRate('learning', '1 day', true);
      } else if (flipped && e.key === '4') {
        handleRate('mastered', '4 days', true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentCard, inlineEditorMode, flipped, goNext, goPrev, handleRate]);

  const handleGradeTypedAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCard || !typedAnswer.trim() || grading) return;
    setGrading(true);
    try {
      const result = await gradeFlashcardAnswer({
        question: currentCard.front,
        referenceAnswer: currentCard.back,
        studentAnswer: typedAnswer.trim(),
        settings: aiSettings,
        onCircuitTrip: tripGroqCircuitBreaker,
      });
      setGradeResult(result);
      setFlipped(true);
      onEvaluatorFeedback(result.feedback);
    } catch (err) {
      pushToast({
        title: 'Could not grade answer',
        detail: err instanceof Error ? err.message : 'Revealing the back so you can self-check.',
        tone: 'warning',
      });
      setFlipped(true);
    } finally {
      setGrading(false);
    }
  };

  const handleShuffle = () => {
    if (cards.length < 2) return;
    const copy = [...cards];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    onChangeCards(copy);
    setCurrentCardId(copy[0].id);
    resetCardTurn();
    pushToast({ title: 'Deck shuffled', tone: 'info' });
  };

  const handleResetDeck = () => {
    const reset = cards.map((c) => ({ ...c, mastery: 'new' as const, intervalLabel: undefined }));
    onChangeCards(reset);
    setSessionTotal(0);
    setSessionRight(0);
    setCurrentCardId(reset[0]?.id ?? null);
    resetCardTurn();
    pushToast({ title: 'Deck progress reset', tone: 'info' });
  };

  const startInlineCreate = () => {
    setFrontDraft('');
    setBackDraft('');
    setTopicDraft(studioTitle);
    setInlineEditorMode('create');
  };

  const startInlineEdit = () => {
    if (!currentCard) return;
    setFrontDraft(currentCard.front);
    setBackDraft(currentCard.back);
    setTopicDraft(currentCard.topic);
    setInlineEditorMode('edit');
  };

  const handleSaveInlineCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!frontDraft.trim() || !backDraft.trim()) return;
    if (inlineEditorMode === 'edit' && currentCard) {
      onChangeCards(
        cards.map((c) =>
          c.id === currentCard.id
            ? {
                ...c,
                front: frontDraft.trim(),
                back: backDraft.trim(),
                topic: topicDraft.trim() || studioTitle,
              }
            : c
        )
      );
      pushToast({ title: 'Flashcard updated', tone: 'success' });
    } else {
      const created: StudioFlashcard = {
        id: `fc_${Date.now().toString(36)}`,
        front: frontDraft.trim(),
        back: backDraft.trim(),
        topic: topicDraft.trim() || studioTitle,
        sourceLabel: studioTitle,
        mastery: 'new',
      };
      onChangeCards([...cards, created]);
      setCurrentCardId(created.id);
      resetCardTurn();
      pushToast({ title: 'Flashcard added to deck', tone: 'success' });
    }
    setInlineEditorMode('none');
  };

  const handleDeleteCurrent = () => {
    if (!currentCard) return;
    const next = cards.filter((c) => c.id !== currentCard.id);
    const nextIdx = Math.max(0, Math.min(resolvedIndex, next.length - 1));
    onChangeCards(next);
    setCurrentCardId(next[nextIdx]?.id ?? null);
    resetCardTurn();
  };

  const stats = useMemo(() => {
    const mastered = cards.filter((c) => c.mastery === 'mastered').length;
    const learning = cards.filter((c) => c.mastery === 'learning').length;
    const review = cards.filter((c) => c.mastery === 'review' || c.mastery === 'new').length;
    const accuracy = sessionTotal > 0 ? Math.round((sessionRight / sessionTotal) * 100) : null;
    return { mastered, learning, review, accuracy };
  }, [cards, sessionTotal, sessionRight]);

  const inlineFormBlock = (
    <form onSubmit={handleSaveInlineCard} className="space-y-3.5 text-left">
      <div className="flex items-center justify-between">
        <span className="font-display text-[15px] font-bold text-primary">
          {inlineEditorMode === 'edit' ? 'Edit Flashcard Inline' : 'New Flashcard'}
        </span>
        <button
          type="button"
          onClick={() => setInlineEditorMode('none')}
          className="rounded-lg p-1 text-secondary hover:bg-elevated hover:text-primary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div>
        <label className="mb-1 block text-[11.5px] font-semibold text-secondary">Topic</label>
        <input
          value={topicDraft}
          onChange={(e) => setTopicDraft(e.target.value)}
          placeholder="e.g., Glycolysis & Energy Yield"
          className="w-full rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12.5px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
        />
      </div>

      <div>
        <label className="mb-1 block text-[11.5px] font-semibold text-secondary">
          Question (Front) *
        </label>
        <textarea
          required
          autoFocus
          rows={3}
          value={frontDraft}
          onChange={(e) => setFrontDraft(e.target.value)}
          placeholder="What concept should you recall?"
          className="w-full rounded-xl border border-subtle bg-canvas p-3 text-[13px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
        />
      </div>

      <div>
        <label className="mb-1 block text-[11.5px] font-semibold text-secondary">
          Answer (Back · Markdown supported) *
        </label>
        <textarea
          required
          rows={4}
          value={backDraft}
          onChange={(e) => setBackDraft(e.target.value)}
          placeholder="Write the clear answer, bullet points, or formula..."
          className="w-full rounded-xl border border-subtle bg-canvas p-3 text-[13px] text-primary focus:border-[var(--accent-cobalt)] focus:outline-none"
        />
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={() => setInlineEditorMode('none')}
          className="rounded-xl border border-subtle px-3.5 py-2 text-[12px] font-semibold text-secondary hover:text-primary"
        >
          {translate(language, 'common.cancel')}
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[12px] font-semibold text-white hover:opacity-95"
        >
          <Check className="h-3.5 w-3.5" />
          <span>{translate(language, 'common.save')}</span>
        </button>
      </div>
    </form>
  );

  if (cards.length === 0) {
    return (
      <div className="studio-dot-grid flex h-full w-full items-center justify-center p-6">
        <div className="axiom-panel w-full max-w-md space-y-4 p-7 text-center">
          {inlineEditorMode === 'create' ? (
            inlineFormBlock
          ) : (
            <>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                <Layers className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display text-[17px] font-bold text-primary">
                  {translate(language, 'flashcards.emptyTitle')}
                </h3>
                <p className="mt-1 text-[13px] leading-relaxed text-secondary">
                  {translate(language, 'flashcards.emptyDesc')}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={generatingDeck}
                  onClick={onAiGenerateDeck}
                  className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
                >
                  {generatingDeck ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>
                    {generatingDeck
                      ? translate(language, 'flashcards.generating')
                      : translate(language, 'flashcards.generateAi')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={startInlineCreate}
                  className="flex items-center gap-1.5 rounded-xl border border-strong bg-surface px-4 py-2 text-[13px] font-semibold text-primary hover:bg-elevated"
                >
                  <Plus className="h-4 w-4" />
                  <span>{translate(language, 'flashcards.createManual')}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  if (!currentCard) return null;

  return (
    <div className="studio-dot-grid relative flex h-full w-full flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto px-4 pb-6 pt-5">
        {/* RevisionDojo-style Top Mastery Progress Strip */}
        <div className="mx-auto mb-5 flex w-full max-w-[900px] items-center gap-3">
          <span className="shrink-0 font-mono text-[11.5px] font-bold text-primary tabular-nums">
            {resolvedIndex + 1} / {cards.length}
          </span>
          <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-surface shadow-2xs ring-1 ring-[var(--border-subtle)]">
            <div
              className="bg-[var(--accent-emerald)] transition-all duration-300 ease-out"
              style={{ width: `${(stats.mastered / Math.max(1, cards.length)) * 100}%` }}
            />
            <div
              className="bg-[var(--accent-cobalt)] transition-all duration-300 ease-out"
              style={{ width: `${(stats.learning / Math.max(1, cards.length)) * 100}%` }}
            />
          </div>
          <span className="shrink-0 rounded-full bg-surface px-2.5 py-0.5 font-mono text-[11px] font-bold text-[var(--accent-emerald)] ring-1 ring-[var(--border-subtle)] tabular-nums">
            {Math.round((stats.mastered / Math.max(1, cards.length)) * 100)}% mastered
          </span>
        </div>

        <div className="mx-auto flex w-full max-w-[960px] flex-col items-center justify-center gap-5 lg:flex-row lg:items-start">
          {/* Interactive 3D Active Recall Card Stage */}
          <div className="w-full max-w-[600px] space-y-4">
            {inlineEditorMode !== 'none' ? (
              <div className="axiom-panel p-6 sm:p-7">{inlineFormBlock}</div>
            ) : (
              <>
                {/* True 3D Flip Card (Click anywhere on card face to flip!) */}
                <div className="card-3d-scene">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setFlipped((f) => !f)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setFlipped((f) => !f);
                    }}
                    className={`card-3d-inner cursor-pointer ${flipped ? 'is-flipped' : ''}`}
                    title={flipped ? 'Click card to flip to question' : 'Click card to reveal answer'}
                  >
                    {/* FRONT FACE (Question) */}
                    <div
                      className={`axiom-panel card-3d-face flex min-h-[250px] flex-col justify-between p-6 transition-shadow hover:shadow-xl sm:p-7 ${
                        flipped ? 'pointer-events-none invisible absolute inset-0' : 'relative'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        <span className="rounded-md bg-[var(--accent-cobalt-soft)] px-2 py-0.5 font-mono text-[10.5px] font-bold uppercase tracking-wide text-[var(--accent-cobalt)]">
                          Question
                        </span>
                        <div className="flex items-center gap-1.5">
                          {currentCard.flagged && (
                            <Star className="h-3.5 w-3.5 fill-[var(--accent-amber)] text-[var(--accent-amber)]" />
                          )}
                          <span
                            data-no-translate="true"
                            className="rounded-lg bg-elevated px-2.5 py-0.5 text-[11px] font-semibold text-primary"
                          >
                            {currentCard.topic}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startInlineEdit();
                            }}
                            title="Edit card inline"
                            className="rounded-lg p-1 text-muted transition-colors hover:bg-elevated hover:text-primary"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div
                        data-no-translate="true"
                        className="my-6 flex flex-1 items-center justify-center px-2 text-center"
                      >
                        <div className="font-display text-[19px] font-bold leading-snug text-primary sm:text-[21px]">
                          <MarkdownView
                            content={currentCard.front}
                            className="text-center text-[19px] font-bold text-primary sm:text-[21px]"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-subtle pt-3 text-[11.5px] text-muted">
                        <span>Click anywhere on card to flip</span>
                        <kbd className="rounded border border-subtle bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-semibold text-secondary">
                          Space
                        </kbd>
                      </div>
                    </div>

                    {/* BACK FACE (Answer) */}
                    <div
                      className={`axiom-panel card-3d-back flex min-h-[250px] flex-col justify-between border-[var(--accent-cobalt)]/35 p-6 transition-shadow hover:shadow-xl sm:p-7 ${
                        !flipped ? 'pointer-events-none invisible absolute inset-0' : 'relative'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        <span className="rounded-md bg-[var(--accent-emerald-soft)] px-2 py-0.5 font-mono text-[10.5px] font-bold uppercase tracking-wide text-[var(--accent-emerald)]">
                          Answer
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            data-no-translate="true"
                            className="rounded-lg bg-elevated px-2.5 py-0.5 text-[11px] font-semibold text-primary"
                          >
                            {currentCard.topic}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startInlineEdit();
                            }}
                            title="Edit card inline"
                            className="rounded-lg p-1 text-muted transition-colors hover:bg-elevated hover:text-primary"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div data-no-translate="true" className="my-5 flex-1">
                        <MarkdownView
                          content={currentCard.back}
                          className="text-[14px] leading-relaxed text-primary"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3 text-[11px] text-muted">
                        <span>
                          {currentCard.sourceLabel ? `Source: ${currentCard.sourceLabel}` : studioTitle}
                        </span>
                        <span>Click card to flip back</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Optional AI Hint Callout */}
                {aiHint && (
                  <div className="flex items-start gap-2 rounded-xl border border-[var(--accent-amber)]/35 bg-[var(--accent-amber-soft)] px-3.5 py-2.5 text-[12.5px] text-primary">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-amber)]" />
                    <span>
                      <strong>AI Hint:</strong> {aiHint}
                    </span>
                  </div>
                )}

                {/* Typed Answer AI Conceptual Grader (Front Side) */}
                {!flipped && (
                  <form
                    onSubmit={handleGradeTypedAnswer}
                    className="axiom-card space-y-2 p-4"
                  >
                    <label className="block text-[11.5px] font-semibold text-secondary">
                      Test yourself with AI grading (optional):
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={typedAnswer}
                        onChange={(e) => setTypedAnswer(e.target.value)}
                        disabled={grading}
                        placeholder="Type your recall answer here..."
                        className="min-w-0 flex-1 rounded-xl border border-strong bg-canvas px-3.5 py-2 text-[13px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={grading || !typedAnswer.trim()}
                        className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-3.5 py-2 text-[12.5px] font-semibold text-white transition-all hover:opacity-95 active:scale-95 disabled:opacity-45"
                      >
                        {grading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        <span>{grading ? 'Grading...' : 'Check'}</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* AI Grade Feedback + Personal Note + 4-Tier RevisionDojo SRS Rating Bar */}
                {flipped && (
                  <div className="space-y-3">
                    {gradeResult && typedAnswer.trim() && (
                      <div className="axiom-card p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                            AI Evaluation
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${
                              gradeResult.verdict === 'correct'
                                ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                                : gradeResult.verdict === 'partial'
                                  ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                                  : 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                            }`}
                          >
                            {gradeResult.verdict === 'correct' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {gradeResult.verdict === 'correct'
                                ? 'Correct'
                                : gradeResult.verdict === 'partial'
                                  ? 'Partial Match'
                                  : 'Needs Review'}{' '}
                              · {gradeResult.matchPercent}%
                            </span>
                          </span>
                        </div>
                        <p className="mt-1.5 text-[12.5px] text-secondary">
                          {gradeResult.feedback}
                        </p>
                      </div>
                    )}

                    {(noteOpen || currentCard.personalNote) && (
                      <div className="axiom-card p-3">
                        <label className="mb-1 block text-[11px] font-bold text-muted">
                          Personal Memory Note
                        </label>
                        <textarea
                          rows={2}
                          value={currentCard.personalNote || ''}
                          onChange={(e) =>
                            onChangeCards(
                              cards.map((c) =>
                                c.id === currentCard.id
                                  ? { ...c, personalNote: e.target.value }
                                  : c
                              )
                            )
                          }
                          placeholder="Add a memory trick or mnemonic..."
                          className="w-full resize-none bg-transparent text-[12.5px] text-primary focus:outline-none"
                        />
                      </div>
                    )}

                    {/* 4-Button RevisionDojo SM-2 Spaced Repetition Rating Bar */}
                    <div className="axiom-card space-y-2 p-3.5">
                      <div className="text-center text-[11.5px] font-semibold text-secondary">
                        How well did you recall this?
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <button
                          type="button"
                          onClick={() => handleRate('review', '1 min', false)}
                          className="flex flex-col items-center justify-center rounded-xl border border-[var(--accent-rose)]/30 bg-[var(--accent-rose-soft)] px-2.5 py-2 text-[var(--accent-rose)] transition-all hover:bg-[var(--accent-rose)] hover:text-white active:scale-95"
                        >
                          <span className="flex items-center gap-1 text-[12.5px] font-bold">
                            <ThumbsDown className="h-3.5 w-3.5" />
                            Again
                          </span>
                          <span className="mt-0.5 font-mono text-[10px] opacity-80">1m · [1]</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRate('review', '10 min', false)}
                          className="flex flex-col items-center justify-center rounded-xl border border-[var(--accent-amber)]/35 bg-[var(--accent-amber-soft)] px-2.5 py-2 text-[var(--accent-amber)] transition-all hover:bg-[var(--accent-amber)] hover:text-white active:scale-95"
                        >
                          <span className="text-[12.5px] font-bold">Hard</span>
                          <span className="mt-0.5 font-mono text-[10px] opacity-80">10m · [2]</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRate('learning', '1 day', true)}
                          className="flex flex-col items-center justify-center rounded-xl border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt-soft)] px-2.5 py-2 text-[var(--accent-cobalt)] transition-all hover:bg-[var(--accent-cobalt)] hover:text-white active:scale-95"
                        >
                          <span className="flex items-center gap-1 text-[12.5px] font-bold">
                            <ThumbsUp className="h-3.5 w-3.5" />
                            Good
                          </span>
                          <span className="mt-0.5 font-mono text-[10px] opacity-80">1d · [3]</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRate('mastered', '4 days', true)}
                          className="flex flex-col items-center justify-center rounded-xl border border-[var(--accent-emerald)]/35 bg-[var(--accent-emerald-soft)] px-2.5 py-2 text-[var(--accent-emerald)] transition-all hover:bg-[var(--accent-emerald)] hover:text-white active:scale-95"
                        >
                          <span className="flex items-center gap-1 text-[12.5px] font-bold">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Easy
                          </span>
                          <span className="mt-0.5 font-mono text-[10px] opacity-80">4d · [4]</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right Card: Session Progress & Quick Actions */}
          <aside className="axiom-card w-full max-w-[600px] space-y-4 p-5 lg:w-[244px] lg:shrink-0">
            <div>
              <h3 className="font-display text-[14.5px] font-bold text-primary">
                {translate(language, 'flashcards.progress')}
              </h3>
              <div className="mt-3 space-y-1.5 text-[13px] tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-secondary">{translate(language, 'flashcards.mastered')}</span>
                  <span className="font-mono font-bold text-[var(--accent-emerald)]">
                    {stats.mastered}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-secondary">{translate(language, 'flashcards.learning')}</span>
                  <span className="font-mono font-bold text-[var(--accent-cobalt)]">
                    {stats.learning}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-secondary">{translate(language, 'flashcards.toReview')}</span>
                  <span className="font-mono font-bold text-[var(--accent-rose)]">
                    {stats.review}
                  </span>
                </div>
              </div>
            </div>

            <div className="border-t border-subtle pt-3 text-[12.5px]">
              <div className="flex items-center justify-between">
                <span className="text-secondary">{translate(language, 'flashcards.accuracy')}</span>
                <span className="font-mono font-bold text-primary tabular-nums">
                  {stats.accuracy !== null ? `${stats.accuracy}%` : '—'}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-secondary">Reviewed</span>
                <span className="font-mono font-semibold text-primary tabular-nums">
                  {sessionTotal}
                </span>
              </div>
            </div>

            <div className="space-y-2 border-t border-subtle pt-3">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onChangeCards(
                      cards.map((c) =>
                        c.id === currentCard.id ? { ...c, flagged: !c.flagged } : c
                      )
                    )
                  }
                  className={`flex items-center justify-center gap-1 rounded-xl border py-1.5 text-[11.5px] font-semibold transition-colors ${
                    currentCard.flagged
                      ? 'border-[var(--accent-amber)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                      : 'border-subtle bg-canvas text-secondary hover:text-primary'
                  }`}
                >
                  <Star className={`h-3 w-3 ${currentCard.flagged ? 'fill-current' : ''}`} />
                  <span>{currentCard.flagged ? 'Flagged' : 'Flag'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNoteOpen((v) => !v)}
                  className="flex items-center justify-center gap-1 rounded-xl border border-subtle bg-canvas py-1.5 text-[11.5px] font-semibold text-secondary hover:text-primary"
                >
                  <StickyNote className="h-3 w-3" />
                  <span>Note</span>
                </button>
              </div>
              <button
                type="button"
                onClick={startInlineCreate}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-cobalt)]/40 bg-[var(--accent-cobalt-soft)] py-1.5 text-[12px] font-semibold text-[var(--accent-cobalt)] transition-colors hover:bg-[var(--accent-cobalt)] hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{translate(language, 'flashcards.addCard')}</span>
              </button>
              <button
                type="button"
                onClick={handleDeleteCurrent}
                className="flex w-full items-center justify-center gap-1 rounded-xl py-1 text-[11.5px] font-medium text-muted hover:text-[var(--accent-rose)]"
              >
                <Trash2 className="h-3 w-3" />
                <span>Delete Card</span>
              </button>
            </div>
          </aside>
        </div>
      </div>

      {/* Docked Stage-Scoped Deck Controls (NEVER bleeds over Co-Pilot or collides with toasts!) */}
      <div className="flex shrink-0 justify-center border-t border-subtle bg-surface/95 px-3 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={goPrev}
            className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[12px] font-semibold text-secondary hover:bg-elevated hover:text-primary"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Prev</span>
          </button>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="rounded-xl bg-[var(--accent-cobalt)] px-4 py-1.5 text-[12px] font-bold text-white shadow-xs transition-all hover:opacity-95 active:scale-95"
          >
            {flipped ? 'Show Front' : 'Flip Card'}
          </button>

          <button
            type="button"
            onClick={goNext}
            className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[12px] font-semibold text-secondary hover:bg-elevated hover:text-primary"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-4 w-4" />
          </button>

          <span className="mx-1.5 h-5 w-px bg-[var(--border-subtle)]" />

          <button
            type="button"
            onClick={handleShuffle}
            title="Shuffle Deck"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-secondary hover:bg-elevated hover:text-primary"
          >
            <Shuffle className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={startInlineEdit}
            title="Edit Current Card Inline"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-secondary hover:bg-elevated hover:text-primary"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetDeck}
            title="Reset Deck Progress"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-secondary hover:bg-elevated hover:text-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
