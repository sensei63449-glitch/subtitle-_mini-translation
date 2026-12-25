import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Eye, HardDriveDownload, Layers, Plus, Search, Sparkles, Upload, Volume2 } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { BASE_LEXICON } from '../data/lexicon';
import { CEFR_DESCRIPTIONS, CEFR_ORDER, type AppView, type CefrLevel } from '../types';
import { isSpeechSupported, speakEnglishWord } from '../utils/pronunciation';
import { FlashcardReviewDeck } from './FlashcardReviewDeck';

interface ProgressViewProps {
  onNavigate: (view: AppView) => void;
}

type VaultFilter = 'all' | 'learning' | 'known';

export function ProgressView({ onNavigate }: ProgressViewProps) {
  const {
    cefrLevel,
    proficiencyScore,
    testsCompleted,
    testHistory,
    trackedWords,
    customGlosses,
    preferences,
    toggleWordStatus,
    updateWordCategory,
    exportLocalBackup,
    importLocalBackup,
  } = useLearner();

  const [activeSubView, setActiveSubView] = useState<'overview' | 'flashcards'>('overview');
  const [vaultFilter, setVaultFilter] = useState<VaultFilter>('all');
  const [cefrFilter, setCefrFilter] = useState<'ALL' | CefrLevel>('ALL');
  const [speakingWord, setSpeakingWord] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [newWord, setNewWord] = useState('');
  const [newBangla, setNewBangla] = useState('');
  const [newCefr, setNewCefr] = useState<CefrLevel>('B2');
  const [showAddForm, setShowAddForm] = useState(false);
  const speechAvailable = isSpeechSupported();

  const learningCount = useMemo(
    () => Object.values(trackedWords).filter((w) => w.status === 'learning').length,
    [trackedWords]
  );

  const trackedList = useMemo(() => {
    const entries = Object.values(trackedWords);
    // If user hasn't tracked any words yet, surface the audited base lexicon grouped cleanly
    if (entries.length === 0) {
      return Object.values(BASE_LEXICON).map((w) => {
        const overridden = customGlosses[w.word.toLowerCase()];
        return {
          word: w.word,
          bangla: overridden?.bangla || w.bangla,
          cefr: overridden?.cefr || w.cefr,
          status: 'learning' as const,
          source: 'manual' as const,
          updatedAt: '',
          isDefaultSuggestion: true,
        };
      });
    }
    return entries
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((e) => {
        const overridden = customGlosses[e.word.toLowerCase()];
        return {
          ...e,
          cefr: overridden?.cefr || e.cefr,
          bangla: overridden?.bangla || e.bangla,
          isDefaultSuggestion: false,
        };
      });
  }, [trackedWords, customGlosses]);

  const masteredCount = useMemo(
    () => Object.values(trackedWords).filter((w) => w.status === 'known').length,
    [trackedWords]
  );

  const filteredWords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trackedList
      .filter((item) => {
        if (vaultFilter !== 'all' && item.status !== vaultFilter) return false;
        if (cefrFilter !== 'ALL' && item.cefr !== cefrFilter) return false;
        if (q && !item.word.toLowerCase().includes(q) && !item.bangla.includes(q)) return false;
        return true;
      })
      .slice(0, 120);
  }, [trackedList, vaultFilter, cefrFilter, searchQuery]);

  const chartData = useMemo(() => {
    return testHistory.map((rec, idx) => ({
      attempt: `Test #${idx + 1}`,
      date: new Date(rec.createdAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      }),
      proficiency: rec.proficiencyScore,
      accuracy: rec.accuracyPercent,
      level: rec.assignedLevel,
      score: rec.score,
    }));
  }, [testHistory]);

  const handleAddWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWord.trim() || !newBangla.trim()) return;
    await toggleWordStatus(newWord.trim(), newBangla.trim(), newCefr, 'learning', 'manual');
    setNewWord('');
    setNewBangla('');
    setShowAddForm(false);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-8 space-y-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Vocabulary Progress
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Saved strictly on your device’s local disk (no cloud) · Mastered words never repeat in
            tests or subtitles
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-zinc-200 bg-[#141619] border border-white/10 rounded-lg hover:border-white/25 transition-colors whitespace-nowrap cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-zinc-400" />
            Restore Disk File
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importLocalBackup(f);
                e.currentTarget.value = '';
              }}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={exportLocalBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-zinc-200 bg-[#141619] border border-white/10 rounded-lg hover:border-white/25 transition-colors whitespace-nowrap cursor-pointer"
          >
            <HardDriveDownload className="w-3.5 h-3.5 text-amber-400" />
            Save Backup
          </button>
          <button
            type="button"
            onClick={() => onNavigate('test')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Take Test
          </button>
        </div>
      </div>

      {/* Mode Switcher: Overview & Vault vs Flashcard Review */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-[#141619] border border-white/[0.08] rounded-xl">
          <button
            type="button"
            onClick={() => setActiveSubView('overview')}
            className={`px-4 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeSubView === 'overview'
                ? 'bg-[#1C1F24] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Overview &amp; Word Vault
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('flashcards')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeSubView === 'flashcards'
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Flashcard Review{learningCount > 0 ? ` (${learningCount})` : ''}
          </button>
        </div>
      </div>

      {activeSubView === 'flashcards' ? (
        <FlashcardReviewDeck onNavigate={onNavigate} />
      ) : (
        <>
          {/* 4-Column Flat KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-[#141619] border border-white/[0.08] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
        <div className="p-5">
          <p className="text-xs text-zinc-500">Current English Level</p>
          <p className="font-display text-3xl font-bold text-amber-400 font-mono-tabular mt-1.5">
            {cefrLevel}
          </p>
          <p className="text-xs text-zinc-400 mt-1">{CEFR_DESCRIPTIONS[cefrLevel].label}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-zinc-500">Proficiency Score</p>
          <p className="font-display text-3xl font-bold text-white font-mono-tabular mt-1.5">
            {proficiencyScore}
            <span className="text-base font-normal text-zinc-500"> / 100</span>
          </p>
          <p className="text-xs text-zinc-400 mt-1">Adaptive CEFR index</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-zinc-500">Words Mastered</p>
          <p className="font-display text-3xl font-bold text-white font-mono-tabular mt-1.5">
            {masteredCount}
          </p>
          <p className="text-xs text-zinc-400 mt-1">Auto-hidden in subtitles</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-zinc-500">30-Word Tests Taken</p>
          <p className="font-display text-3xl font-bold text-white font-mono-tabular mt-1.5">
            {testsCompleted}
          </p>
          <p className="text-xs text-zinc-400 mt-1">
            {testHistory.length > 0
              ? `Latest accuracy ${testHistory[testHistory.length - 1].accuracyPercent}%`
              : 'Ready for your first baseline'}
          </p>
        </div>
      </div>

      {/* Longitudinal Growth Chart + Test History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-[#141619] border border-white/[0.08] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Improvement Over Time
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Proficiency score across every completed 30-word test
              </p>
            </div>
            {chartData.length > 0 && (
              <span className="text-xs text-zinc-400 font-mono-tabular">
                {chartData.length} {chartData.length === 1 ? 'session' : 'sessions'}
              </span>
            )}
          </div>

          {chartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center px-6 bg-[#0B0C0E] border border-white/[0.06] rounded-lg space-y-3">
              <p className="text-sm font-medium text-zinc-200">No placement tests recorded yet</p>
              <p className="text-xs text-zinc-500 max-w-sm leading-relaxed">
                Complete your first 30-word adaptive test to set your baseline CEFR level and start
                plotting your vocabulary improvement curve.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('test')}
                className="px-4 py-2 text-xs font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors cursor-pointer"
              >
                Start First 30-Word Test
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="amberFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="attempt"
                    stroke="#6B7280"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    stroke="#6B7280"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#141619',
                      borderColor: 'rgba(255,255,255,0.12)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F3F4F6',
                    }}
                    formatter={(value, name) => [
                      name === 'proficiency' ? `${value ?? 0} / 100` : `${value ?? 0}%`,
                      name === 'proficiency' ? 'Proficiency' : 'Accuracy',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="proficiency"
                    stroke="#F59E0B"
                    strokeWidth={2.5}
                    fill="url(#amberFill)"
                    activeDot={{ r: 5, fill: '#FBBF24' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Recent Test History Table */}
        <section className="lg:col-span-5 bg-[#141619] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="px-6 py-5 border-b border-white/[0.08]">
            <h2 className="font-display text-lg font-semibold text-white">Recent 30-Word Tests</h2>
            <p className="text-xs text-zinc-400 mt-0.5">Historical calibration log</p>
          </div>
          {testHistory.length === 0 ? (
            <div className="p-6 text-sm text-zinc-500">
              Completed test sessions will appear here with date, score, and CEFR tier.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] text-zinc-500">
                    <th className="py-3 px-4 font-medium">Date</th>
                    <th className="py-3 px-4 font-medium text-right">Score</th>
                    <th className="py-3 px-4 font-medium text-right">Accuracy</th>
                    <th className="py-3 px-4 font-medium text-right">Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] font-mono-tabular">
                  {[...testHistory].reverse().map((rec) => (
                    <tr key={rec.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 text-zinc-300 font-sans">
                        {new Date(rec.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-3 px-4 text-right text-zinc-200">
                        {rec.score}/{rec.totalQuestions}
                      </td>
                      <td className="py-3 px-4 text-right text-zinc-400">{rec.accuracyPercent}%</td>
                      <td className="py-3 px-4 text-right font-semibold text-amber-400">
                        {rec.assignedLevel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Vocabulary Vault */}
      <section className="bg-[#141619] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="p-6 border-b border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Word Vault</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Words marked Known stay pure English in subtitles; Translating words always display
              Bangla brackets
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search English or Bangla..."
                className="pl-8 pr-3 py-1.5 text-xs text-zinc-100 bg-[#0B0C0E] border border-white/10 rounded-lg focus:outline-none focus:border-amber-500 w-48"
              />
            </div>

            {/* Segmented Filter Controls */}
            <div className="flex items-center p-1 bg-[#0B0C0E] border border-white/[0.06] rounded-lg">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'learning', label: 'Translating' },
                  { id: 'known', label: 'Mastered' },
                ] as Array<{ id: VaultFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setVaultFilter(tab.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    vaultFilter === tab.id
                      ? 'bg-[#1C1F24] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg hover:bg-amber-500/15 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Word
            </button>
          </div>
        </div>

        {/* CEFR Category Band Filter Bar */}
        <div className="px-6 py-3 bg-[#101215] border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0C0E] border border-white/[0.06] rounded-lg">
            {(['ALL', ...CEFR_ORDER] as Array<'ALL' | CefrLevel>).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setCefrFilter(lvl)}
                className={`px-2.5 py-1 text-xs font-mono-tabular font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  cefrFilter === lvl
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {lvl === 'ALL' ? 'All Levels' : lvl}
              </button>
            ))}
          </div>
          <span className="text-xs text-zinc-500 font-mono-tabular">
            Showing {filteredWords.length} words · Adjust any word’s CEFR band inline
          </span>
        </div>

        {/* Inline Add Word Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddWord}
            className="px-6 py-4 bg-[#101215] border-b border-white/[0.08] flex flex-wrap items-end gap-3"
          >
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">English Word</label>
              <input
                type="text"
                required
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                placeholder="e.g. resilience"
                className="px-3 py-1.5 text-xs bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-amber-500 w-44"
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Bangla Meaning</label>
              <input
                type="text"
                required
                value={newBangla}
                onChange={(e) => setNewBangla(e.target.value)}
                placeholder="e.g. সহনশীলতা"
                className="px-3 py-1.5 text-xs font-bengali bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-amber-500 w-48"
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Level</label>
              <select
                value={newCefr}
                onChange={(e) => setNewCefr(e.target.value as CefrLevel)}
                className="px-3 py-1.5 text-xs font-mono-tabular bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-amber-500"
              >
                {CEFR_ORDER.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors cursor-pointer"
            >
              Save to Vault
            </button>
          </form>
        )}

        {/* Word Rows */}
        {filteredWords.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            No vocabulary words match your current filter.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {filteredWords.map((item) => {
              const isKnown = item.status === 'known';
              return (
                <div
                  key={item.word}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="min-w-0 flex flex-wrap items-center gap-x-3 gap-y-1">
                    {speechAvailable && (
                      <button
                        type="button"
                        onClick={() =>
                          speakEnglishWord(item.word, {
                            onStart: () => setSpeakingWord(item.word),
                            onEnd: () => setSpeakingWord((prev) => (prev === item.word ? null : prev)),
                          })
                        }
                        aria-label={`Pronounce ${item.word}`}
                        title={`Pronounce "${item.word}"`}
                        className={`p-1.5 rounded-md transition-colors cursor-pointer shrink-0 ${
                          speakingWord === item.word
                            ? 'text-amber-400 bg-amber-500/15'
                            : 'text-zinc-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <span className="text-sm font-semibold text-white capitalize">{item.word}</span>
                    <span
                      className="font-bengali text-sm font-medium"
                      style={{ color: preferences.translationColor }}
                    >
                      ({item.bangla})
                    </span>
                    <span className="text-xs text-zinc-500 font-mono-tabular">
                      {isKnown ? 'Mastered' : 'Translating'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={item.cefr}
                      onChange={(e) =>
                        updateWordCategory(item.word, e.target.value as CefrLevel, item.bangla)
                      }
                      aria-label={`CEFR category for ${item.word}`}
                      title="Change CEFR category"
                      className="px-2 py-1.5 text-xs font-mono-tabular bg-[#0B0C0E] border border-white/10 rounded-lg text-zinc-200 hover:border-white/25 focus:outline-none focus:border-amber-500 cursor-pointer"
                    >
                      {CEFR_ORDER.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        toggleWordStatus(
                          item.word,
                          item.bangla,
                          item.cefr,
                          isKnown ? 'learning' : 'known',
                          'manual'
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isKnown
                          ? 'text-zinc-300 bg-[#1C1F24] hover:text-white'
                          : 'text-emerald-300 bg-emerald-500/12 hover:bg-emerald-500/20'
                      }`}
                    >
                      {isKnown ? (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          Translate Again
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Mark Known
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
}
