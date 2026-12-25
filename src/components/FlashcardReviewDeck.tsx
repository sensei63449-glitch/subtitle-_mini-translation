import { useEffect, useMemo, useState } from 'react';
import { Check, RotateCw, Shuffle, Sparkles, Volume2 } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { BASE_LEXICON, VOCAB_BANK } from '../data/lexicon';
import { CEFR_RANK, type AppView, type CefrLevel } from '../types';
import { isSpeechSupported, speakEnglishWord } from '../utils/pronunciation';
import { toSingleBanglaWord } from '../utils/subtitleParser';

interface FlashcardItem {
  word: string;
  bangla: string;
  cefr: CefrLevel;
  example?: string;
  sourceLabel: string;
}

interface FlashcardReviewDeckProps {
  onNavigate: (view: AppView) => void;
}

export function FlashcardReviewDeck({ onNavigate }: FlashcardReviewDeckProps) {
  const { cefrLevel, trackedWords, preferences, toggleWordStatus } = useLearner();

  const [cardIndex, setCardIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [sessionMastered, setSessionMastered] = useState(0);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speechAvailable = isSpeechSupported();

  const exampleByWord = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of VOCAB_BANK) {
      map[item.word.toLowerCase()] = item.example;
    }
    return map;
  }, []);

  const deck = useMemo<FlashcardItem[]>(() => {
    // 1. Prioritize words explicitly in "learning" status (missed in test or tapped in subtitles)
    const learningItems: FlashcardItem[] = Object.values(trackedWords)
      .filter((w) => w.status === 'learning')
      .map((w) => ({
        word: w.word,
        bangla: toSingleBanglaWord(w.bangla),
        cefr: w.cefr,
        example: exampleByWord[w.word.toLowerCase()],
        sourceLabel:
          w.source === 'test'
            ? 'Missed in test'
            : w.source === 'subtitle'
              ? 'Saved from subtitle'
              : 'In your vault',
      }));

    // 2. If deck is empty, build a tailored study deck right above the user's CEFR level
    if (learningItems.length > 0) {
      if (shuffleSeed === 0) return learningItems;
      return [...learningItems].sort((a, b) => {
        const ha = (a.word.charCodeAt(0) * 31 + shuffleSeed * 17) % 97;
        const hb = (b.word.charCodeAt(0) * 31 + shuffleSeed * 17) % 97;
        return ha - hb;
      });
    }

    const uRank = CEFR_RANK[cefrLevel];
    const suggested = Object.values(BASE_LEXICON)
      .filter((w) => {
        const key = w.word.toLowerCase();
        if (trackedWords[key]?.status === 'known') return false;
        const wRank = CEFR_RANK[w.cefr];
        return uRank >= 6 ? wRank >= 6 : wRank > uRank && wRank <= uRank + 2;
      })
      .slice(0, 20)
      .map((w) => ({
        word: w.word,
        bangla: toSingleBanglaWord(w.bangla),
        cefr: w.cefr,
        example: exampleByWord[w.word.toLowerCase()],
        sourceLabel: `Recommended for ${cefrLevel}`,
      }));

    if (shuffleSeed === 0) return suggested;
    return [...suggested].sort((a, b) => {
      const ha = (a.word.charCodeAt(0) * 31 + shuffleSeed * 19) % 97;
      const hb = (b.word.charCodeAt(0) * 31 + shuffleSeed * 19) % 97;
      return ha - hb;
    });
  }, [trackedWords, cefrLevel, exampleByWord, shuffleSeed]);

  const safeIdx = deck.length > 0 ? cardIndex % deck.length : 0;
  const activeCard = deck[safeIdx] || null;

  const handleKeepPracticing = () => {
    setRevealed(false);
    setCardIndex((prev) => (deck.length > 1 ? (prev + 1) % deck.length : 0));
  };

  const handleMarkKnown = () => {
    if (!activeCard) return;
    toggleWordStatus(activeCard.word, activeCard.bangla, activeCard.cefr, 'known', 'manual');
    setSessionMastered((c) => c + 1);
    setRevealed(false);
    setCardIndex((prev) => (deck.length > 1 ? prev % Math.max(1, deck.length - 1) : 0));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if ((e.key === 's' || e.key === 'S') && activeCard && speechAvailable) {
        speakEnglishWord(activeCard.word, {
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
      } else if (e.code === 'Space') {
        e.preventDefault();
        setRevealed((r) => !r);
      } else if (revealed && e.key === '1') {
        handleKeepPracticing();
      } else if (revealed && e.key === '2') {
        handleMarkKnown();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!activeCard) {
    return (
      <div className="bg-[#141619] border border-white/[0.08] rounded-xl p-8 text-center space-y-4">
        <h2 className="font-display text-xl font-semibold text-white">Review Deck Clear</h2>
        <p className="text-sm text-zinc-400 max-w-md mx-auto">
          You have mastered every queued word in your local memory. Take another 30-word test or tap
          new words while watching videos to build your next study set.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => onNavigate('test')}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Take 30-Word Test
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#141619] border border-white/[0.08] rounded-xl p-6 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Flashcard Quick-Review</h2>
          <p className="text-xs text-zinc-400 mt-0.5 flex flex-wrap items-center gap-2">
            <span className="font-mono-tabular">
              Card {safeIdx + 1} of {deck.length}
            </span>
            <span aria-hidden="true">·</span>
            <span>{activeCard.sourceLabel}</span>
            {sessionMastered > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-400 font-mono-tabular">
                  {sessionMastered} mastered this session
                </span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShuffleSeed((s) => s + 1);
            setCardIndex(0);
            setRevealed(false);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-zinc-300 bg-[#1C1F24] border border-white/10 rounded-lg hover:text-white hover:border-white/25 transition-colors cursor-pointer"
        >
          <Shuffle className="w-3.5 h-3.5" />
          Shuffle Deck
        </button>
      </div>

      {/* Interactive Flip Card */}
      <button
        type="button"
        onClick={() => setRevealed((r) => !r)}
        className="w-full min-h-[240px] bg-[#0B0C0E] border border-white/[0.08] hover:border-amber-500/40 rounded-2xl p-6 sm:p-10 flex flex-col items-center justify-center text-center transition-colors cursor-pointer"
      >
        <span className="text-xs text-zinc-500 font-mono-tabular mb-3">
          {activeCard.cefr} · {revealed ? 'Bangla Meaning' : 'Tap card or press Space to reveal'}
        </span>

        <p className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white capitalize">
          {activeCard.word}
        </p>

        {speechAvailable && (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              speakEnglishWord(activeCard.word, {
                onStart: () => setIsSpeaking(true),
                onEnd: () => setIsSpeaking(false),
              });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                e.preventDefault();
                speakEnglishWord(activeCard.word, {
                  onStart: () => setIsSpeaking(true),
                  onEnd: () => setIsSpeaking(false),
                });
              }
            }}
            className={`mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              isSpeaking
                ? 'text-amber-300 bg-amber-500/15 border-amber-500/40'
                : 'text-zinc-300 bg-[#141619] border-white/10 hover:text-white hover:border-white/25'
            }`}
            title="Pronounce English word (Shortcut: S)"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>{isSpeaking ? 'Speaking' : 'Pronounce'}</span>
          </span>
        )}

        {revealed ? (
          <div className="mt-5 space-y-3">
            <p
              className="font-bengali text-2xl sm:text-3xl font-bold"
              style={{ color: preferences.translationColor }}
            >
              {activeCard.bangla}
            </p>
            {activeCard.example && (
              <p className="text-sm text-zinc-400 max-w-lg mx-auto leading-relaxed">
                “{activeCard.example}”
              </p>
            )}
          </div>
        ) : (
          <span className="mt-6 inline-flex items-center gap-1.5 text-xs text-amber-400 font-medium">
            <RotateCw className="w-3.5 h-3.5" />
            Reveal 1-Word Bangla Meaning
          </span>
        )}
      </button>

      {/* Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={handleKeepPracticing}
          className="min-h-[48px] px-4 py-3 text-sm font-medium text-zinc-200 bg-[#1C1F24] border border-white/10 rounded-xl hover:border-white/25 hover:text-white transition-colors cursor-pointer"
        >
          Keep Practicing <span className="text-xs text-zinc-500 font-mono-tabular ml-1">[1]</span>
        </button>

        <button
          type="button"
          onClick={handleMarkKnown}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-zinc-950 bg-emerald-400 rounded-xl hover:bg-emerald-300 transition-colors cursor-pointer"
        >
          <Check className="w-4 h-4" />
          I Know This — Hide Forever{' '}
          <span className="text-xs text-zinc-900/70 font-mono-tabular">[2]</span>
        </button>
      </div>
    </div>
  );
}
