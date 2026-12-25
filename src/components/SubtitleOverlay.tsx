import { useState } from 'react';
import { BookmarkPlus, Check, Eye, ShieldOff, Volume2, X } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { estimateWordCefr } from '../data/lexicon';
import { CEFR_ORDER, getBrackets, type CefrLevel, type WordGloss } from '../types';
import { isSpeechSupported, speakEnglishWord } from '../utils/pronunciation';
import { annotateSubtitleLine, toSingleBanglaWord } from '../utils/subtitleParser';

interface SubtitleOverlayProps {
  text: string | null;
  onPauseForInspect?: () => void;
}

interface InspectedToken {
  word: string;
  gloss: WordGloss | null;
  isProperNoun: boolean;
  isPhrase?: boolean;
}

export function SubtitleOverlay({ text, onPauseForInspect }: SubtitleOverlayProps) {
  const {
    cefrLevel,
    preferences,
    trackedWords,
    customGlosses,
    ignoredNames,
    toggleWordStatus,
    mergeCustomGlosses,
    updateWordCategory,
    addIgnoredName,
  } = useLearner();

  const [inspected, setInspected] = useState<InspectedToken | null>(null);
  const [customBanglaInput, setCustomBanglaInput] = useState('');
  const [customCefrInput, setCustomCefrInput] = useState<CefrLevel>('B2');
  const [isSpeaking, setIsSpeaking] = useState(false);

  if (!text) return null;

  const tokens = annotateSubtitleLine(
    text,
    cefrLevel,
    trackedWords,
    customGlosses,
    preferences.sensitivity,
    ignoredNames
  );
  const [openBracket, closeBracket] = getBrackets(preferences.bracketStyle);
  const bgAlpha = Math.min(0.95, Math.max(0, preferences.backdropOpacity / 100));

  const selectedKey = inspected?.word.toLowerCase() || '';
  const selectedStatus = selectedKey ? trackedWords[selectedKey]?.status : undefined;
  const selectedIsKnown = selectedStatus === 'known';
  const speechAvailable = isSpeechSupported();

  const handleSpeak = (phrase: string) => {
    speakEnglishWord(phrase, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
  };

  const handleSaveCustomMeaning = () => {
    if (!inspected || !customBanglaInput.trim()) return;
    const single = toSingleBanglaWord(customBanglaInput.trim());
    if (!single) return;
    mergeCustomGlosses([{ word: inspected.word, bangla: single, cefr: customCefrInput }]);
    toggleWordStatus(inspected.word, single, customCefrInput, 'learning', 'subtitle');
    setCustomBanglaInput('');
    setInspected(null);
  };

  const handleOpenInspect = (tokWord: string, gloss: WordGloss | null, isProperNoun: boolean, isPhrase?: boolean) => {
    onPauseForInspect?.();
    setCustomBanglaInput('');
    setCustomCefrInput(gloss?.cefr || estimateWordCefr(tokWord));
    setInspected({
      word: tokWord,
      gloss,
      isProperNoun,
      isPhrase,
    });
  };

  return (
    <div className="relative flex flex-col items-center w-full max-w-4xl mx-auto px-3 sm:px-4">
      {/* Contextual Tap-Any-Word / Phrase Inspector Popover */}
      {inspected && (
        <div
          className="mb-3 w-full max-w-sm bg-[#141619]/98 border border-white/15 rounded-xl p-4 shadow-2xl backdrop-blur-md text-left"
          role="dialog"
          aria-label={`Word details for ${inspected.word}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display text-lg font-semibold text-white capitalize">
                  {inspected.word}
                </span>
                {speechAvailable && (
                  <button
                    type="button"
                    onClick={() => handleSpeak(inspected.word)}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                      isSpeaking
                        ? 'text-amber-300 bg-amber-500/15 border-amber-500/40'
                        : 'text-zinc-300 bg-white/[0.04] border-white/10 hover:text-white hover:border-white/25'
                    }`}
                    title={`Pronounce "${inspected.word}"`}
                    aria-label={`Pronounce ${inspected.word}`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{isSpeaking ? 'Speaking' : 'Speak'}</span>
                  </button>
                )}
              </div>

              <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400 font-mono-tabular">
                {inspected.gloss ? (
                  <span>
                    {inspected.gloss.cefr}
                    {inspected.isPhrase || inspected.gloss.pos === 'phrase'
                      ? ' · phrase'
                      : inspected.gloss.pos
                        ? ` · ${inspected.gloss.pos}`
                        : ''}
                  </span>
                ) : (
                  <span className="font-sans">
                    {inspected.isProperNoun ? 'Detected name' : `Suggested ${customCefrInput}`}
                  </span>
                )}
              </div>

              {inspected.gloss ? (
                <p
                  className="font-bengali text-base font-semibold mt-1.5"
                  style={{ color: preferences.translationColor }}
                >
                  {toSingleBanglaWord(inspected.gloss.bangla)}
                </p>
              ) : (
                <p className="text-xs text-zinc-400 mt-1.5">
                  Add a 1-word Bangla meaning locally or mark it as a character name.
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setInspected(null);
                setCustomBanglaInput('');
              }}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-zinc-400 hover:text-white rounded-md hover:bg-white/5 transition-colors cursor-pointer shrink-0"
              aria-label="Close word details"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {inspected.gloss ? (
            <div className="mt-3 pt-3 border-t border-white/[0.08] space-y-3">
              {/* Inline CEFR Level Re-Categorizer */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-400">Category</span>
                <div className="inline-flex items-center p-0.5 bg-[#0B0C0E] border border-white/[0.08] rounded-lg">
                  {CEFR_ORDER.map((lvl) => {
                    const active = inspected.gloss?.cefr === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => {
                          if (!inspected.gloss) return;
                          updateWordCategory(inspected.gloss.word, lvl, inspected.gloss.bangla);
                          setInspected({
                            ...inspected,
                            gloss: { ...inspected.gloss, cefr: lvl },
                          });
                        }}
                        className={`px-2 py-1 text-[11px] font-mono-tabular font-semibold rounded-md transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500 text-zinc-950'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {!inspected.isPhrase && (
                  <button
                    type="button"
                    onClick={() => {
                      addIgnoredName(inspected.word);
                      setInspected(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs text-zinc-400 hover:text-white rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
                    title="Never translate this word (treat as character or place name)"
                  >
                    <ShieldOff className="w-3.5 h-3.5" />
                    Ignore Name
                  </button>
                )}

                <div className="flex items-center gap-2 ml-auto">
                  {selectedStatus !== 'learning' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!inspected.gloss) return;
                        toggleWordStatus(
                          inspected.gloss.word,
                          inspected.gloss.bangla,
                          inspected.gloss.cefr,
                          'learning',
                          'subtitle'
                        );
                        setInspected(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      Review Deck
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (!inspected.gloss) return;
                      toggleWordStatus(
                        inspected.gloss.word,
                        inspected.gloss.bangla,
                        inspected.gloss.cefr,
                        selectedIsKnown ? 'learning' : 'known',
                        'subtitle'
                      );
                      setInspected(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      selectedIsKnown
                        ? 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                        : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    }`}
                  >
                    {selectedIsKnown ? (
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
            </div>
          ) : (
            <div className="mt-3 pt-3 border-t border-white/[0.08] space-y-2.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customBanglaInput}
                  onChange={(e) => setCustomBanglaInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveCustomMeaning();
                  }}
                  placeholder="1-word Bangla (e.g. শক্তিশালী)"
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-bengali bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-amber-500"
                />
                <select
                  value={customCefrInput}
                  onChange={(e) => setCustomCefrInput(e.target.value as CefrLevel)}
                  aria-label="CEFR level"
                  className="px-2 py-2 text-xs font-mono-tabular bg-[#0B0C0E] border border-white/10 rounded-lg text-zinc-200 focus:outline-none focus:border-amber-500"
                >
                  {CEFR_ORDER.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!customBanglaInput.trim()}
                  onClick={handleSaveCustomMeaning}
                  className="px-3 py-2 text-xs font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Save
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  addIgnoredName(inspected.word);
                  setInspected(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
              >
                <ShieldOff className="w-3.5 h-3.5" />
                Always skip "{inspected.word}" as a character name
              </button>
            </div>
          )}
        </div>
      )}

      {/* Active Subtitle Caption Box */}
      <div
        className="px-4 sm:px-5 py-2.5 sm:py-3 rounded-lg text-center leading-relaxed transition-colors duration-150 max-w-full"
        style={{
          backgroundColor: `rgba(10, 11, 14, ${bgAlpha})`,
          fontSize: `${preferences.baseFontSize}px`,
        }}
      >
        <p className="text-white font-medium drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] break-words">
          {tokens.map((tok, idx) => {
            if (!tok.raw.trim() || !tok.cleanKey || (!tok.isPhrase && tok.cleanKey.length < 3)) {
              return <span key={idx}>{tok.raw}</span>;
            }

            return (
              <span key={idx} className="inline">
                <button
                  type="button"
                  onClick={() =>
                    handleOpenInspect(
                      tok.gloss ? tok.gloss.word : tok.cleanKey,
                      tok.gloss,
                      tok.isProperNoun,
                      tok.isPhrase
                    )
                  }
                  title={
                    tok.gloss
                      ? `${toSingleBanglaWord(tok.gloss.bangla)} (${tok.gloss.cefr}${tok.isPhrase ? ' phrase' : ''}) — Tap to listen or edit`
                      : `Tap to listen, inspect, or save "${tok.cleanKey}"`
                  }
                  className={`inline p-0 m-0 bg-transparent border-0 text-inherit font-inherit cursor-pointer transition-colors ${
                    tok.showTranslation
                      ? tok.isPhrase
                        ? 'underline decoration-dotted decoration-amber-400/70 underline-offset-4 hover:decoration-amber-400'
                        : 'underline decoration-white/25 underline-offset-4 hover:decoration-amber-400'
                      : 'hover:text-amber-200'
                  }`}
                >
                  {tok.raw}
                </button>
                {tok.showTranslation && tok.gloss && (
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenInspect(tok.gloss!.word, tok.gloss, false, tok.isPhrase)
                    }
                    className="inline ml-1 font-bengali font-semibold bg-transparent border-0 p-0 cursor-pointer hover:opacity-85 transition-opacity"
                    style={{
                      color: preferences.translationColor,
                      fontSize: `${preferences.translationFontSize}px`,
                    }}
                    title={`Tap to pronounce or edit "${tok.gloss.word}"`}
                  >
                    {openBracket}
                    {toSingleBanglaWord(tok.gloss.bangla)}
                    {closeBracket}
                  </button>
                )}
              </span>
            );
          })}
        </p>
      </div>
    </div>
  );
}
