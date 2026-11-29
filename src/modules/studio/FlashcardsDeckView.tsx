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
        handleRate('learning', '12 hr', true);
      } else if (flipped && e.key === '3') {
        handleRate('mastered', '3 days', true);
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
    <div className="studio-dot-grid relative flex h-full w-full flex-col items-center justify-between overflow-y-auto px-4 pb-20 pt-8">
      <div className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col items-center justify-center gap-6 lg:flex-row lg:items-start lg:justify-center lg:pt-4">
        {/* Stacked Active Recall Card (Center) */}
        <div className="relative w-full max-w-[600px]">
          <div className="pointer-events-none absolute -right-2.5 top-3 bottom-2 left-4 hidden rounded-2xl border border-subtle bg-surface/65 shadow-xs sm:block" />

          <div className="axiom-panel relative z-10 overflow-hidden p-6 sm:p-7">
            {inlineEditorMode !== 'none' ? (
              inlineFormBlock
            ) : (
              <>
                {/* Top Meta Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-medium text-secondary">
                    Card <strong className="text-primary">{resolvedIndex + 1}</strong> of{' '}
                    {cards.length} · {studioTitle}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {currentCard.flagged && (
                      <Star className="h-3.5 w-3.5 fill-[var(--accent-amber)] text-[var(--accent-amber)]" />
                    )}
                    <span className="rounded-lg bg-elevated px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                      {currentCard.topic}
                    </span>
                  </div>
                </div>

                {/* Question Box (Front — double-click edits directly inline!) */}
                <div
                  data-no-translate="true"
                  onDoubleClick={startInlineEdit}
                  title="Double-click to edit card inline"
                  className="mt-4 cursor-pointer rounded-2xl border border-subtle bg-canvas/75 px-5 py-6 text-center transition-colors hover:border-strong"
                >
                  <h2 className="font-display text-[19px] font-bold leading-snug text-primary sm:text-[21px]">
                    {currentCard.front}
                  </h2>
                </div>

                {/* Optional AI Hint Callout */}
                {aiHint && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-[var(--accent-amber)]/35 bg-[var(--accent-amber-soft)] px-3.5 py-2.5 text-[12.5px] text-primary">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-amber)]" />
                    <span>
                      <strong>AI Hint:</strong> {aiHint}
                    </span>
                  </div>
                )}

                {/* Interactive Typed Answer & AI Conceptual Grading Input */}
                {!flipped && (
                  <form onSubmit={handleGradeTypedAnswer} className="mt-5 space-y-2.5">
                    <label className="block text-[11.5px] font-semibold text-secondary">
                      Type your answer for AI conceptual grading (or press Space to flip):
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={typedAnswer}
                        onChange={(e) => setTypedAnswer(e.target.value)}
                        disabled={grading}
                        placeholder="Write your recall answer here..."
                        className="flex-1 rounded-xl border border-strong bg-canvas px-3.5 py-2.5 text-[13.5px] text-primary placeholder:text-muted focus:border-[var(--accent-cobalt)] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={grading || !typedAnswer.trim()}
                        className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] px-4 py-2.5 text-[12.5px] font-semibold text-white hover:opacity-95 disabled:opacity-45"
                      >
                        {grading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        <span>{grading ? 'Grading...' : 'Check Answer'}</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-center pt-2">
                      <button
                        type="button"
                        onClick={() => setFlipped(true)}
                        className="rounded-xl border border-subtle bg-surface px-5 py-2 text-[12.5px] font-semibold text-primary hover:border-strong hover:bg-elevated"
                      >
                        {translate(language, 'flashcards.flipReveal')} [Space]
                      </button>
                    </div>
                  </form>
                )}

                {/* Revealed Answer Back + AI Evaluation Banner + Spaced Repetition Ratings */}
                {flipped && (
                  <div className="mt-5 space-y-4">
                    {gradeResult && typedAnswer.trim() && (
                      <div className="rounded-2xl border border-subtle bg-canvas p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                            Your Answer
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
                              · {gradeResult.matchPercent}% Match
                            </span>
                          </span>
                        </div>
                        <p className="mt-1.5 text-[13.5px] font-medium text-primary">
                          {typedAnswer}
                        </p>
                        <p className="mt-1.5 border-t border-subtle pt-1.5 text-[12px] text-secondary">
                          {gradeResult.feedback}
                        </p>
                      </div>
                    )}

                    {/* Official Answer on Back */}
                    <div
                      data-no-translate="true"
                      onDoubleClick={startInlineEdit}
                      title="Double-click to edit card inline"
                      className="cursor-pointer rounded-2xl border border-subtle bg-canvas/60 p-4 transition-colors hover:border-strong"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-cobalt)]">
                          Answer on Back
                        </span>
                      </div>
                      <MarkdownView
                        content={currentCard.back}
                        className="text-[13.5px] leading-relaxed"
                      />
                      {currentCard.sourceLabel && (
                        <div className="mt-3 border-t border-subtle pt-2 text-[11px] text-muted">
                          Source: {currentCard.sourceLabel}
                        </div>
                      )}
                    </div>

                    {/* Personal Note Inline Editor */}
                    {(noteOpen || currentCard.personalNote) && (
                      <div className="rounded-xl border border-subtle bg-canvas p-3">
                        <label className="mb-1 block text-[11px] font-bold text-muted">
                          Personal Study Note on this Card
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

                    {/* Spaced Repetition Rating Buttons */}
                    {gradeResult ? (
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleRate('mastered', '3 days', true)}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-emerald)] py-2.5 text-[13px] font-bold text-white shadow-xs hover:opacity-95"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>{translate(language, 'flashcards.markCorrect')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRate('review', '1 min', false)}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-rose)] py-2.5 text-[13px] font-bold text-white shadow-xs hover:opacity-95"
                        >
                          <XCircle className="h-4 w-4" />
                          <span>{translate(language, 'flashcards.markIncorrect')}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleRate('review', '1 min', false)}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-rose)] py-2.5 text-[12.5px] font-bold text-white hover:opacity-95"
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                          <span>{translate(language, 'flashcards.hard')} (1m)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRate('learning', '12 hr', true)}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-cobalt)] py-2.5 text-[12.5px] font-bold text-white hover:opacity-95"
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          <span>{translate(language, 'flashcards.good')} (12h)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRate('mastered', '3 days', true)}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-emerald)] py-2.5 text-[12.5px] font-bold text-white hover:opacity-95"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{translate(language, 'flashcards.easy')} (3d)</span>
                        </button>
                      </div>
                    )}

                    <div className="text-center font-mono text-[10.5px] text-muted">
                      [Space] Flip · [1] Hard · [2] Good · [3] Easy
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right Floating Card: Session Progress */}
        <aside className="axiom-card w-full max-w-[600px] space-y-4 p-5 lg:w-[248px] lg:shrink-0">
          <div>
            <h3 className="font-display text-[14.5px] font-bold text-primary">
              {translate(language, 'flashcards.progress')}
            </h3>
            <div className="mt-3 space-y-1.5 text-[13px]">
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

            <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-elevated">
              <div
                className="bg-[var(--accent-emerald)] transition-all"
                style={{ width: `${(stats.mastered / Math.max(1, cards.length)) * 100}%` }}
              />
              <div
                className="bg-[var(--accent-cobalt)] transition-all"
                style={{ width: `${(stats.learning / Math.max(1, cards.length)) * 100}%` }}
              />
            </div>
          </div>

          <div className="border-t border-subtle pt-3 text-[12.5px]">
            <div className="flex items-center justify-between">
              <span className="text-secondary">{translate(language, 'flashcards.accuracy')}</span>
              <span className="font-mono font-bold text-primary">
                {stats.accuracy !== null ? `${stats.accuracy}%` : '—'}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-secondary">Spaced Repetition</span>
              <span className="font-semibold text-[var(--accent-emerald)]">Active</span>
            </div>
          </div>

          {/* Quick Card Actions */}
          <div className="space-y-2 border-t border-subtle pt-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Card Actions
            </div>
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
                className={`flex items-center justify-center gap-1 rounded-xl border py-1.5 text-[11.5px] font-semibold ${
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
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-cobalt)]/40 bg-[var(--accent-cobalt-soft)] py-1.5 text-[12px] font-semibold text-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt)] hover:text-white"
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
              <span>Delete This Card</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Bottom Floating Deck Controls */}
      <div className="fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-2xl border border-subtle bg-surface/95 px-2.5 py-1.5 shadow-lg backdrop-blur-md">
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
          className="rounded-xl bg-[var(--accent-cobalt-soft)] px-3.5 py-1.5 text-[12px] font-bold text-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt)] hover:text-white"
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

        <span className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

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
  );
}
