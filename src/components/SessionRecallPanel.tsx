import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import type { SubtitleCue } from '../types';
import type { HardsubDetectedWord } from '../utils/hardsubOcr';
import { isSpeechSupported, speakEnglishWord } from '../utils/pronunciation';
import { convertSubtitleCues } from '../utils/subtitleExporter';
import { formatTimecode } from '../utils/subtitleParser';

interface SessionRecallPanelProps {
  sessionWords: HardsubDetectedWord[];
  rippedCues: SubtitleCue[];
  onClearSession: () => void;
}

export function SessionRecallPanel({
  sessionWords,
  rippedCues,
  onClearSession,
}: SessionRecallPanelProps) {
  const {
    cefrLevel,
    preferences,
    trackedWords,
    customGlosses,
    ignoredNames,
    toggleWordStatus,
    addIgnoredName,
    showToast,
  } = useLearner();

  const [expanded, setExpanded] = useState(false);
  const [quizActive, setQuizActive] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [quizMasteredCount, setQuizMasteredCount] = useState(0);
  const speechAvailable = isSpeechSupported();

  // Filter out words the learner already marked Known
  const activeSessionWords = useMemo(
    () =>
      sessionWords.filter(
        (w) => trackedWords[w.word.toLowerCase()]?.status !== 'known'
      ),
    [sessionWords, trackedWords]
  );

  const exportRipped = (format: 'ass' | 'srt') => {
    if (rippedCues.length === 0) {
      showToast('Scan a few subtitle lines first before exporting.');
      return;
    }
    const result = convertSubtitleCues(rippedCues, format, {
      cefrLevel,
      sensitivity: preferences.sensitivity,
      translationColor: preferences.translationColor,
      translationFontSize: preferences.translationFontSize,
      baseFontSize: preferences.baseFontSize,
      bracketStyle: preferences.bracketStyle,
      trackedWords,
      customGlosses,
      ignoredNames,
    });
    const blob = new Blob([result.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `subgloss-hardsubs.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(
      `Exported ${result.cuesCount} ripped hardsub lines (${result.translatedWordsCount} Bangla glosses) as .${format.toUpperCase()}.`
    );
  };

  const startQuiz = () => {
    if (activeSessionWords.length === 0) return;
    setExpanded(true);
    setQuizIndex(0);
    setRevealed(false);
    setQuizMasteredCount(0);
    setQuizActive(true);
  };

  const currentQuizWord = activeSessionWords[quizIndex] || null;

  const handleQuizAction = (action: 'known' | 'learning') => {
    if (!currentQuizWord) return;
    toggleWordStatus(
      currentQuizWord.word,
      currentQuizWord.bangla,
      currentQuizWord.cefr,
      action,
      'subtitle'
    );
    if (action === 'known') {
      setQuizMasteredCount((n) => n + 1);
      // Since activeSessionWords shrinks by 1 when marked known, keep index or wrap cleanly
      setRevealed(false);
      if (quizIndex >= activeSessionWords.length - 1) {
        setQuizActive(false);
        showToast('Episode recall complete — mastered words are saved to local memory.');
      }
      return;
    }
    setRevealed(false);
    if (quizIndex + 1 >= activeSessionWords.length) {
      setQuizActive(false);
      showToast('Episode recall complete — practice words saved to your Flashcard Deck.');
    } else {
      setQuizIndex((i) => i + 1);
    }
  };

  return (
    <div className="bg-[#141619] border border-white/[0.08] rounded-xl overflow-hidden">
      {/* Quiet Collapsible Shelf Header — never interrupts playback */}
      <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="inline-flex items-center gap-2.5 text-left cursor-pointer group"
        >
          <span className="font-display text-sm font-semibold text-zinc-100 group-hover:text-white">
            Episode Hardsub Shelf
          </span>
          <span className="text-xs text-zinc-400 font-mono-tabular">
            {activeSessionWords.length} words · {rippedCues.length} lines captured
          </span>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-zinc-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-400" />
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {activeSessionWords.length > 0 && (
            <button
              type="button"
              onClick={startQuiz}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              60s Recall Quiz
            </button>
          )}
          <button
            type="button"
            disabled={rippedCues.length === 0}
            onClick={() => exportRipped('ass')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-[#1C1F24] border border-white/10 hover:border-amber-500/50 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            Export .ASS
          </button>
          <button
            type="button"
            disabled={rippedCues.length === 0}
            onClick={() => exportRipped('srt')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-300 bg-[#1C1F24] border border-white/10 hover:border-white/25 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
          >
            Export .SRT
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-white/[0.06] p-5 space-y-5">
          {/* Optional 60-Second Post-Episode Recall Card */}
          {quizActive && currentQuizWord ? (
            <div className="bg-[#0F1115] border border-amber-500/30 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between text-xs text-zinc-400 font-mono-tabular">
                <span>
                  Episode Recall · Word {Math.min(quizIndex + 1, activeSessionWords.length)} of{' '}
                  {activeSessionWords.length}
                </span>
                <button
                  type="button"
                  onClick={() => setQuizActive(false)}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  Close Quiz
                </button>
              </div>

              <div className="py-4 text-center space-y-2">
                <div className="flex items-center justify-center gap-2.5">
                  <p className="font-display text-2xl font-bold text-white tracking-tight">
                    {currentQuizWord.word}
                  </p>
                  {speechAvailable && (
                    <button
                      type="button"
                      onClick={() => speakEnglishWord(currentQuizWord.word)}
                      className="p-1.5 text-zinc-400 hover:text-amber-300 bg-[#1C1F24] border border-white/10 rounded-lg transition-colors cursor-pointer"
                      aria-label={`Pronounce ${currentQuizWord.word}`}
                      title={`Pronounce "${currentQuizWord.word}"`}
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-zinc-500">
                  CEFR {currentQuizWord.cefr}
                  {currentQuizWord.pos ? ` · ${currentQuizWord.pos}` : ''}
                </p>

                {revealed ? (
                  <p
                    className="font-bengali text-2xl font-semibold pt-2"
                    style={{ color: preferences.translationColor }}
                  >
                    {currentQuizWord.bangla}
                  </p>
                ) : (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setRevealed(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-200 bg-[#1C1F24] border border-white/10 hover:border-white/25 rounded-lg transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Reveal Bangla Word
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => handleQuizAction('learning')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-zinc-200 bg-[#1C1F24] border border-white/10 hover:border-white/25 rounded-lg transition-colors cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-amber-400" />
                  Keep Practicing
                </button>
                <button
                  type="button"
                  onClick={() => handleQuizAction('known')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  I Know This (Hide Forever)
                </button>
              </div>
            </div>
          ) : null}

          {quizMasteredCount > 0 && !quizActive && (
            <p className="text-xs text-emerald-400">
              {quizMasteredCount} episode {quizMasteredCount === 1 ? 'word' : 'words'} locked into
              local memory — they will stay hidden in future episodes.
            </p>
          )}

          {/* Session Words List */}
          {activeSessionWords.length === 0 && rippedCues.length === 0 ? (
            <p className="text-xs text-zinc-400 leading-relaxed">
              As Hardsub Vision reads burned-in subtitles, unique hard words and timestamped lines
              quietly collect here so you can review them after the episode or export a styled{' '}
              <span className="text-zinc-200">.ass</span> / <span className="text-zinc-200">.srt</span>{' '}
              subtitle file for MX Player and VLC.
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Left: Unique Episode Hard Words */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-zinc-200">
                    Hard Words Seen This Episode ({activeSessionWords.length})
                  </h3>
                  {(sessionWords.length > 0 || rippedCues.length > 0) && (
                    <button
                      type="button"
                      onClick={onClearSession}
                      className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Clear
                    </button>
                  )}
                </div>

                {activeSessionWords.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    All words from this episode are already marked Known.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] border border-white/[0.06] rounded-lg max-h-56 overflow-y-auto bg-[#0F1115]">
                    {activeSessionWords.map((item) => (
                      <div
                        key={item.word}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex items-center gap-1.5">
                          {speechAvailable && (
                            <button
                              type="button"
                              onClick={() => speakEnglishWord(item.word)}
                              className="p-1 text-zinc-500 hover:text-amber-300 rounded transition-colors cursor-pointer shrink-0"
                              aria-label={`Pronounce ${item.word}`}
                              title={`Pronounce "${item.word}"`}
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <span className="text-sm font-medium text-zinc-100">{item.word}</span>
                          <span className="text-xs text-zinc-500">·</span>
                          <span
                            className="font-bengali text-sm font-medium"
                            style={{ color: preferences.translationColor }}
                          >
                            {item.bangla}
                          </span>
                          <span className="text-[11px] text-zinc-500 ml-1 font-mono-tabular">
                            {item.cefr}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              toggleWordStatus(item.word, item.bangla, item.cefr, 'known', 'subtitle')
                            }
                            className="px-2 py-1 text-[11px] font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 rounded transition-colors cursor-pointer"
                            title="Mark known permanently"
                          >
                            Known
                          </button>
                          <button
                            type="button"
                            onClick={() => addIgnoredName(item.word)}
                            className="p-1 text-zinc-500 hover:text-zinc-200 rounded transition-colors cursor-pointer"
                            title="Ignore as character name"
                            aria-label={`Ignore ${item.word} as character name`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right: Timestamped Ripped Hardsub Lines */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-zinc-200">
                  Captured Hardsub Lines ({rippedCues.length})
                </h3>
                {rippedCues.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No subtitle lines captured yet. Start the scanner or click Snap Frame.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] border border-white/[0.06] rounded-lg max-h-56 overflow-y-auto bg-[#0F1115]">
                    {rippedCues.map((cue) => (
                      <div key={cue.id} className="px-3.5 py-2 text-xs space-y-0.5">
                        <span className="text-[11px] font-mono-tabular text-amber-400/90">
                          {formatTimecode(cue.startSec)} → {formatTimecode(cue.endSec)}
                        </span>
                        <p className="text-zinc-300 leading-snug">{cue.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
