import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, HelpCircle, RotateCcw, Sparkles, Volume2, XCircle } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { VOCAB_BANK } from '../data/lexicon';
import { CEFR_DESCRIPTIONS, CEFR_ORDER, CEFR_RANK, type AppView, type CefrLevel, type VocabItem } from '../types';
import { isSpeechSupported, speakEnglishWord } from '../utils/pronunciation';

interface LevelTestViewProps {
  onNavigate: (view: AppView) => void;
}

const TOTAL_QUESTIONS = 30;
const DONT_KNOW_VALUE = '__DONT_KNOW__';

interface AnsweredItem {
  item: VocabItem;
  selectedOption: string;
  isCorrect: boolean;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickNextWord(targetBandIdx: number, usedWords: Set<string>): VocabItem | null {
  const clamped = Math.min(CEFR_ORDER.length - 1, Math.max(0, targetBandIdx));
  // Search outward from target band so we never run out of words
  const searchOrder: number[] = [clamped];
  for (let offset = 1; offset < CEFR_ORDER.length; offset++) {
    if (clamped + offset < CEFR_ORDER.length) searchOrder.push(clamped + offset);
    if (clamped - offset >= 0) searchOrder.push(clamped - offset);
  }

  for (const idx of searchOrder) {
    const level = CEFR_ORDER[idx];
    const candidates = VOCAB_BANK.filter(
      (w) => w.cefr === level && !usedWords.has(w.word.toLowerCase())
    );
    if (candidates.length > 0) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
  }
  return null;
}

function calculatePlacement(answers: AnsweredItem[]): {
  assignedLevel: CefrLevel;
  proficiencyScore: number;
  bandStats: Array<{ level: CefrLevel; correct: number; total: number }>;
} {
  // Weighted scoring: higher CEFR words carry higher mastery weight
  let earnedWeight = 0;
  let maxPossibleAdaptive = 0;

  const bandMap: Record<CefrLevel, { correct: number; total: number }> = {
    A1: { correct: 0, total: 0 },
    A2: { correct: 0, total: 0 },
    B1: { correct: 0, total: 0 },
    B2: { correct: 0, total: 0 },
    C1: { correct: 0, total: 0 },
    C2: { correct: 0, total: 0 },
  };

  for (const ans of answers) {
    const lvl = ans.item.cefr;
    const rank = CEFR_RANK[lvl];
    bandMap[lvl].total += 1;
    maxPossibleAdaptive += 6;
    if (ans.isCorrect) {
      bandMap[lvl].correct += 1;
      earnedWeight += rank;
    }
  }

  // Blend raw accuracy with CEFR difficulty reached for a fair 0–100 score
  const correctCount = answers.filter((a) => a.isCorrect).length;
  const rawPct = (correctCount / Math.max(1, answers.length)) * 100;
  const difficultyPct = (earnedWeight / Math.max(1, maxPossibleAdaptive)) * 100;
  const proficiencyScore = Math.min(100, Math.max(5, Math.round(rawPct * 0.45 + difficultyPct * 0.65)));

  let assignedLevel: CefrLevel = 'A1';
  if (proficiencyScore >= 85) assignedLevel = 'C2';
  else if (proficiencyScore >= 72) assignedLevel = 'C1';
  else if (proficiencyScore >= 58) assignedLevel = 'B2';
  else if (proficiencyScore >= 42) assignedLevel = 'B1';
  else if (proficiencyScore >= 26) assignedLevel = 'A2';

  const bandStats = CEFR_ORDER.map((level) => ({
    level,
    correct: bandMap[level].correct,
    total: bandMap[level].total,
  }));

  return { assignedLevel, proficiencyScore, bandStats };
}

export function LevelTestView({ onNavigate }: LevelTestViewProps) {
  const {
    cefrLevel,
    testsCompleted,
    proficiencyScore,
    trackedWords,
    toggleWordStatus,
    recordTestCompletion,
  } = useLearner();

  const [phase, setPhase] = useState<'intro' | 'active' | 'results'>('intro');
  const [currentWord, setCurrentWord] = useState<VocabItem | null>(null);
  const [currentOptions, setCurrentOptions] = useState<string[]>([]);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [answers, setAnswers] = useState<AnsweredItem[]>([]);
  const [usedWords, setUsedWords] = useState<Set<string>>(new Set());
  const [sessionTotal, setSessionTotal] = useState<number>(TOTAL_QUESTIONS);
  const [bandIdx, setBandIdx] = useState<number>(2); // Start at B1
  const [correctStreak, setCorrectStreak] = useState<number>(0);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const speechAvailable = isSpeechSupported();

  // Words already remembered/mastered on local disk are permanently excluded from future tests
  const knownWordSet = useMemo(() => {
    const set = new Set<string>();
    for (const entry of Object.values(trackedWords)) {
      if (entry.status === 'known') {
        set.add(entry.word.toLowerCase());
      }
    }
    return set;
  }, [trackedWords]);

  const unmasteredPoolCount = useMemo(
    () => VOCAB_BANK.filter((w) => !knownWordSet.has(w.word.toLowerCase())).length,
    [knownWordSet]
  );

  const loadQuestion = useCallback((nextBand: number, used: Set<string>) => {
    const word = pickNextWord(nextBand, used);
    if (!word) return;
    setCurrentWord(word);
    setCurrentOptions(shuffle([word.bangla, ...word.distractors]));
    setSelectedOption(null);
  }, []);

  const startTest = () => {
    const remaining = VOCAB_BANK.filter((w) => !knownWordSet.has(w.word.toLowerCase())).length;
    if (remaining === 0) return;
    const targetCount = Math.min(TOTAL_QUESTIONS, remaining);
    const initialBand = Math.min(4, Math.max(1, CEFR_RANK[cefrLevel] - 1));
    // Seed usedWords with every already-mastered word so correct words NEVER repeat
    const freshUsed = new Set<string>(knownWordSet);
    setSessionTotal(targetCount);
    setAnswers([]);
    setUsedWords(freshUsed);
    setBandIdx(initialBand);
    setCorrectStreak(0);
    setPhase('active');
    loadQuestion(initialBand, freshUsed);
  };

  const handleChooseOption = (option: string) => {
    if (!currentWord || selectedOption !== null) return;
    const isCorrect = option === currentWord.bangla;
    setSelectedOption(option);

    // Immediately save to local disk memory so correct words never return in future tests
    toggleWordStatus(
      currentWord.word,
      currentWord.bangla,
      currentWord.cefr,
      isCorrect ? 'known' : 'learning',
      'test',
      true
    );

    const nextAnswers: AnsweredItem[] = [
      ...answers,
      { item: currentWord, selectedOption: option, isCorrect },
    ];
    setAnswers(nextAnswers);

    const nextUsed = new Set(usedWords);
    nextUsed.add(currentWord.word.toLowerCase());
    setUsedWords(nextUsed);

    // Adaptive staircase adjustment
    if (isCorrect) {
      const nextStreak = correctStreak + 1;
      if (nextStreak >= 2 || bandIdx < 2) {
        setBandIdx((b) => Math.min(5, b + 1));
        setCorrectStreak(0);
      } else {
        setCorrectStreak(nextStreak);
      }
    } else {
      setCorrectStreak(0);
      setBandIdx((b) => Math.max(0, b - 1));
    }
  };

  const handleAdvance = useCallback(() => {
    if (selectedOption === null) return;
    if (answers.length >= sessionTotal) {
      const summary = calculatePlacement(answers);
      const masteredWords = answers
        .filter((a) => a.isCorrect)
        .map((a) => ({ word: a.item.word, bangla: a.item.bangla, cefr: a.item.cefr }));
      const missedWords = answers
        .filter((a) => !a.isCorrect)
        .map((a) => ({ word: a.item.word, bangla: a.item.bangla, cefr: a.item.cefr }));

      setPhase('results');
      recordTestCompletion({
        score: masteredWords.length,
        totalQuestions: sessionTotal,
        assignedLevel: summary.assignedLevel,
        proficiencyScore: summary.proficiencyScore,
        masteredWords,
        missedWords,
      });
      return;
    }

    loadQuestion(bandIdx, usedWords);
  }, [selectedOption, answers, sessionTotal, bandIdx, usedWords, loadQuestion, recordTestCompletion]);

  // Keyboard shortcuts (1-4 to pick option, 5 for Don't know, S to pronounce, Enter to continue)
  useEffect(() => {
    if (phase !== 'active') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 's' || e.key === 'S') && currentWord && speechAvailable) {
        speakEnglishWord(currentWord.word, {
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
        return;
      }
      if (selectedOption === null) {
        if (e.key === '5') {
          handleChooseOption(DONT_KNOW_VALUE);
          return;
        }
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < currentOptions.length) {
          handleChooseOption(currentOptions[idx]);
        }
      } else if (e.key === 'Enter') {
        handleAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const placement = useMemo(() => {
    if (answers.length === 0) return null;
    return calculatePlacement(answers);
  }, [answers]);

  // INTRO PHASE
  if (phase === 'intro') {
    return (
      <div className="max-w-3xl mx-auto px-5 sm:px-8 py-12 sm:py-16">
        <div className="bg-[#141619] border border-white/[0.08] rounded-xl p-7 sm:p-10 space-y-8">
          <div className="space-y-3">
            <p className="text-xs text-amber-400 font-medium">
              30-Word Adaptive Placement · Bangla Multiple Choice
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Calibrate your exact English vocabulary level
            </h1>
            <p className="text-base text-zinc-400 leading-relaxed max-w-2xl">
              Answer up to 30 adaptive words so SubGloss learns which words you already know. Every
              word you get right is saved to your local disk memory and will never appear again in
              future tests or subtitle translations.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 py-6 border-y border-white/[0.08]">
            <div>
              <p className="text-xs text-zinc-500">Current Level</p>
              <p className="font-display text-2xl font-bold text-white mt-1 font-mono-tabular">
                {cefrLevel}
              </p>
              <p className="text-xs text-zinc-400 mt-0.5">{CEFR_DESCRIPTIONS[cefrLevel].label}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Unseen Words Remaining</p>
              <p className="font-display text-2xl font-bold text-white mt-1 font-mono-tabular">
                {unmasteredPoolCount} / {VOCAB_BANK.length}
              </p>
              <p className="text-xs text-zinc-400 mt-0.5">
                {knownWordSet.size} mastered words skipped
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Tests Completed</p>
              <p className="font-display text-2xl font-bold text-white mt-1 font-mono-tabular">
                {testsCompleted}
              </p>
              <p className="text-xs text-zinc-400 mt-0.5">
                Score {proficiencyScore}/100 · Local disk
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-zinc-500">
              Stored locally on your device · Supports keys 1–5 &amp; Enter
            </p>
            {unmasteredPoolCount > 0 ? (
              <button
                type="button"
                onClick={startTest}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors cursor-pointer"
              >
                Start {Math.min(TOTAL_QUESTIONS, unmasteredPoolCount)}-Word Test
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('progress')}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-zinc-950 bg-emerald-400 rounded-lg hover:bg-emerald-300 transition-colors cursor-pointer"
              >
                All {VOCAB_BANK.length} Words Mastered · View Vault
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE QUIZ PHASE
  if (phase === 'active' && currentWord) {
    const questionNum = Math.min(sessionTotal, selectedOption ? answers.length : answers.length + 1);
    const correctSoFar = answers.filter((a) => a.isCorrect).length;
    const progressPct = (answers.length / Math.max(1, sessionTotal)) * 100;

    return (
      <div className="max-w-2xl mx-auto px-5 sm:px-8 py-10 sm:py-14">
        {/* Progress Header */}
        <div className="mb-6 space-y-3">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-mono-tabular">
            <span>
              Question {questionNum} of {sessionTotal}
            </span>
            <span className="flex items-center gap-2">
              <span>Band {currentWord.cefr}</span>
              <span aria-hidden="true">·</span>
              <span>{correctSoFar} correct</span>
            </span>
          </div>
          <div className="h-1.5 bg-[#1C1F24] rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Question Card */}
        <div className="bg-[#141619] border border-white/[0.08] rounded-xl p-6 sm:p-8 space-y-7">
          <div className="space-y-2">
            <p className="text-xs text-zinc-500 font-mono-tabular">
              {currentWord.pos} · CEFR {currentWord.cefr}
            </p>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white capitalize">
                {currentWord.word}
              </h2>
              {speechAvailable && (
                <button
                  type="button"
                  onClick={() =>
                    speakEnglishWord(currentWord.word, {
                      onStart: () => setIsSpeaking(true),
                      onEnd: () => setIsSpeaking(false),
                    })
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    isSpeaking
                      ? 'text-amber-300 bg-amber-500/15 border-amber-500/40'
                      : 'text-zinc-300 bg-[#0B0C0E] border-white/10 hover:text-white hover:border-white/25'
                  }`}
                  title="Pronounce English word (Shortcut: S)"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{isSpeaking ? 'Speaking' : 'Pronounce'}</span>
                </button>
              )}
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed pt-1">
              “{currentWord.example}”
            </p>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-medium text-zinc-400">
              Select the closest Bangla meaning:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentOptions.map((option, idx) => {
                const isSelected = selectedOption === option;
                const isRightOption = option === currentWord.bangla;
                const revealed = selectedOption !== null;

                let stateClasses =
                  'bg-[#0B0C0E] border-white/10 text-zinc-100 hover:border-amber-500/50 hover:bg-[#1C1F24]';
                if (revealed) {
                  if (isRightOption) {
                    stateClasses =
                      'bg-emerald-500/12 border-emerald-500/60 text-emerald-200';
                  } else if (isSelected && !isRightOption) {
                    stateClasses = 'bg-rose-500/12 border-rose-500/60 text-rose-200';
                  } else {
                    stateClasses = 'bg-[#0B0C0E]/60 border-white/[0.05] text-zinc-500';
                  }
                }

                return (
                  <button
                    key={option}
                    type="button"
                    disabled={revealed}
                    onClick={() => handleChooseOption(option)}
                    className={`flex items-center justify-between gap-3 px-4 py-4 rounded-xl border text-left transition-colors ${stateClasses} ${
                      revealed ? 'cursor-default' : 'cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-tabular text-xs text-zinc-500 w-5 shrink-0">
                        {idx + 1}.
                      </span>
                      <span className="font-bengali text-base font-medium truncate">{option}</span>
                    </div>
                    {revealed && isRightOption && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    {revealed && isSelected && !isRightOption && (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* 5th Option: Honest "Don't know" choice */}
            <button
              type="button"
              disabled={selectedOption !== null}
              onClick={() => handleChooseOption(DONT_KNOW_VALUE)}
              className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border text-left transition-colors ${
                selectedOption === DONT_KNOW_VALUE
                  ? 'bg-amber-500/12 border-amber-500/50 text-amber-200 cursor-default'
                  : selectedOption !== null
                    ? 'bg-[#0B0C0E]/50 border-white/[0.05] text-zinc-600 cursor-default'
                    : 'bg-[#0B0C0E] border-white/10 text-zinc-300 hover:border-white/25 hover:bg-[#1C1F24] hover:text-white cursor-pointer'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono-tabular text-xs text-zinc-500 w-5 shrink-0">5.</span>
                <span className="text-sm font-medium">Don’t know</span>
                <span className="text-xs text-zinc-500 hidden sm:inline">
                  · Queue for subtitle translation
                </span>
              </div>
              <HelpCircle className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>
          </div>

          {/* Feedback & Continue Bar */}
          <div className="pt-4 border-t border-white/[0.08] flex items-center justify-between gap-4 min-h-[52px]">
            {selectedOption !== null ? (
              <>
                <div className="text-sm">
                  {selectedOption === currentWord.bangla ? (
                    <span className="text-emerald-400 font-medium">
                      Correct — saved in memory, won’t appear again
                    </span>
                  ) : selectedOption === DONT_KNOW_VALUE ? (
                    <span className="text-amber-300 font-medium">
                      Marked unknown —{' '}
                      <span className="font-bengali text-white">{currentWord.bangla}</span>{' '}
                      queued for subtitles
                    </span>
                  ) : (
                    <span className="text-rose-300 font-medium">
                      Missed —{' '}
                      <span className="font-bengali text-white">{currentWord.bangla}</span>{' '}
                      queued for subtitles
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleAdvance}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {answers.length >= sessionTotal ? 'See My Level' : 'Next Word'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </>
            ) : (
              <span className="text-xs text-zinc-500">
                Choose an option above or press keys 1–5
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // RESULTS PHASE
  if (phase === 'results' && placement) {
    const correctCount = answers.filter((a) => a.isCorrect).length;
    const accuracyPct = Math.round((correctCount / Math.max(1, sessionTotal)) * 100);
    const missedItems = answers.filter((a) => !a.isCorrect);

    return (
      <div className="max-w-4xl mx-auto px-5 sm:px-8 py-10 sm:py-12 space-y-6">
        <div className="bg-[#141619] border border-white/[0.08] rounded-xl p-7 sm:p-9 space-y-7">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-amber-400 font-medium">
                Placement Complete · Saved to Local Disk Memory
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1">
                Level {placement.assignedLevel} — {CEFR_DESCRIPTIONS[placement.assignedLevel].label}
              </h1>
              <p className="text-sm text-zinc-400 mt-1.5">
                {CEFR_DESCRIPTIONS[placement.assignedLevel].summary}
              </p>
            </div>
            <div className="shrink-0 text-left sm:text-right">
              <p className="font-display text-4xl font-bold text-amber-400 font-mono-tabular">
                {correctCount}/{sessionTotal}
              </p>
              <p className="text-xs text-zinc-400 font-mono-tabular mt-1">
                {accuracyPct}% accuracy · Score {placement.proficiencyScore}/100
              </p>
            </div>
          </div>

          {/* CEFR Band Breakdown */}
          <div className="space-y-3 pt-5 border-t border-white/[0.08]">
            <h2 className="text-xs font-semibold text-zinc-300">Performance by Difficulty Band</h2>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              {placement.bandStats.map((band) => {
                const pct = band.total > 0 ? Math.round((band.correct / band.total) * 100) : null;
                return (
                  <div
                    key={band.level}
                    className="bg-[#0B0C0E] border border-white/[0.06] rounded-lg p-3"
                  >
                    <div className="flex items-center justify-between text-xs font-mono-tabular">
                      <span className="font-semibold text-zinc-200">{band.level}</span>
                      <span className="text-zinc-500">
                        {band.correct}/{band.total}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 bg-[#1C1F24] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-500 rounded-full"
                        style={{ width: `${pct ?? 0}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-zinc-500 font-mono-tabular mt-1.5">
                      {pct === null ? 'Not tested' : `${pct}%`}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Missed Words Queued for Subtitles */}
          {missedItems.length > 0 && (
            <div className="space-y-3 pt-5 border-t border-white/[0.08]">
              <h2 className="text-xs font-semibold text-zinc-300">
                Words Added to Your Active Subtitle Translations ({missedItems.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                {missedItems.map(({ item }) => (
                  <div
                    key={item.word}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-[#0B0C0E] border border-white/[0.06] rounded-lg"
                  >
                    <div className="min-w-0">
                      <span className="text-sm font-medium text-white capitalize">{item.word}</span>
                      <span className="text-xs text-zinc-500 font-mono-tabular ml-2">
                        {item.cefr}
                      </span>
                    </div>
                    <span className="font-bengali text-sm font-medium text-amber-400 shrink-0">
                      ({item.bangla})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={startTest}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-zinc-300 bg-[#1C1F24] rounded-lg hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retake Test
            </button>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('progress')}
                className="px-4 py-2.5 text-xs font-medium text-zinc-200 border border-white/10 rounded-lg hover:border-white/25 transition-colors cursor-pointer"
              >
                View Progress Chart
              </button>
              <button
                type="button"
                onClick={() => onNavigate('watch')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Watch Subtitles at {placement.assignedLevel}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
