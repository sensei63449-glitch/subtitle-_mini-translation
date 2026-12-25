import { useMemo, useState } from 'react';
import {
  Bell,
  BookmarkCheck,
  Check,
  Cpu,
  Download,
  GitBranch,
  HardDrive,
  HelpCircle,
  Home,
  Layers,
  Loader2,
  Power,
  ScanText,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { BASE_LEXICON } from '../data/lexicon';
import { CEFR_RANK, getBrackets, type CefrLevel } from '../types';
import { annotateSubtitleLine, toSingleBanglaWord } from '../utils/subtitleParser';

type PhoneTab = 'home' | 'quiz' | 'vault' | 'storage';
type DemoAppId = 'youtube' | 'mx' | 'vlc';

interface AndroidTargetApp {
  id: string;
  label: string;
  pkg: string;
  category: string;
}

const ANDROID_TARGET_APPS: AndroidTargetApp[] = [
  { id: 'youtube', label: 'YouTube', pkg: 'com.google.android.youtube', category: 'Streaming' },
  { id: 'mx', label: 'MX Player', pkg: 'com.mxtech.videoplayer.ad', category: 'Offline Player' },
  { id: 'mxpro', label: 'MX Player Pro', pkg: 'com.mxtech.videoplayer.pro', category: 'Offline Player' },
  { id: 'vlc', label: 'VLC Android', pkg: 'org.videolan.vlc', category: 'Offline Player' },
  { id: 'mpv', label: 'MPV Android', pkg: 'is.xyz.mpv', category: 'Offline Player' },
  { id: 'nova', label: 'Nova Player', pkg: 'org.courville.nova', category: 'Offline Player' },
  { id: 'chrome', label: 'Chrome Mobile', pkg: 'com.android.chrome', category: 'Browser' },
  { id: 'kiwi', label: 'Kiwi Browser', pkg: 'com.kiwibrowser.browser', category: 'Browser' },
  { id: 'mises', label: 'Mises Browser', pkg: 'site.mises.browser', category: 'Browser' },
  { id: 'brave', label: 'Brave', pkg: 'com.brave.browser', category: 'Browser' },
  { id: 'firefox', label: 'Firefox', pkg: 'org.mozilla.firefox', category: 'Browser' },
  { id: 'crunchy', label: 'Crunchyroll', pkg: 'com.crunchyroll.crunchyroid', category: 'Anime' },
  { id: 'netflix', label: 'Netflix', pkg: 'com.netflix.mediaclient', category: 'Streaming' },
  { id: 'prime', label: 'Prime Video', pkg: 'com.amazon.avod.thirdpartyclient', category: 'Streaming' },
  { id: 'disney', label: 'Disney+', pkg: 'com.disney.disneyplus', category: 'Streaming' },
  { id: 'stremio', label: 'Stremio', pkg: 'com.stremio.one', category: 'Streaming' },
];

const DEMO_MOBILE_PLAYERS: Record<
  DemoAppId,
  { name: string; title: string; modeHint: string; cue: string; isHardsub: boolean }
> = {
  youtube: {
    name: 'YouTube',
    title: 'Deep Ocean Mysteries · Auto Softsub',
    modeHint: 'Accessibility Softsub Auto',
    cue: 'Explorers discovered an unprecedented anomaly beneath the treacherous trench.',
    isHardsub: false,
  },
  mx: {
    name: 'MX Player',
    title: 'Solo Leveling Ep 04 · Local MKV',
    modeHint: 'Softsub Auto / Hardsub Toggle',
    cue: 'Asta faced a formidable adversary standing right at the precipice.',
    isHardsub: true,
  },
  vlc: {
    name: 'VLC Android',
    title: 'Sci-Fi Cinema · Burned-in Hardsub',
    modeHint: 'Notification Hardsub OCR',
    cue: 'Their unwavering resilience prevented a catastrophic system collapse.',
    isHardsub: true,
  },
};

const COLOR_PRESETS = ['#F59E0B', '#38BDF8', '#34D399', '#FCD34D', '#FB7185', '#C084FC'];

export function AndroidApkStudio() {
  const {
    cefrLevel,
    preferences,
    trackedWords,
    customGlosses,
    ignoredNames,
    updatePreferences,
    toggleWordStatus,
    exportLocalBackup,
    showToast,
  } = useLearner();

  // Interactive Android OLED Phone Simulator state
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('home');
  const [serviceActive, setServiceActive] = useState(true);
  const [hardsubOcrOn, setHardsubOcrOn] = useState(false);
  const [activePlayer, setActivePlayer] = useState<DemoAppId>('mx');

  // Android APK Build Settings
  const [powerMode, setPowerMode] = useState<'ultra-low' | 'balanced'>('ultra-low');
  const [overlayPosition, setOverlayPosition] = useState<'above-subs' | 'top-margin'>('above-subs');
  const [overlayOffsetPercent, setOverlayOffsetPercent] = useState<number>(60);
  const [allowAllApps, setAllowAllApps] = useState<boolean>(true);
  const [selectedPackages, setSelectedPackages] = useState<string[]>(
    ANDROID_TARGET_APPS.map((a) => a.pkg)
  );
  const [downloadingApk, setDownloadingApk] = useState(false);
  const [downloadErr, setDownloadErr] = useState<string | null>(null);
  const [simCacheKb, setSimCacheKb] = useState(340);

  // Manual Smart Episode MCQ Quiz state (never auto-interrupts)
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);
  const [quizMasteredCount, setQuizMasteredCount] = useState(0);

  const accent = preferences.translationColor;
  const [openB, closeB] = getBrackets(preferences.bracketStyle);

  const knownWordsList = useMemo(
    () =>
      Object.values(trackedWords)
        .filter((w) => w.status === 'known')
        .map((w) => w.word),
    [trackedWords]
  );

  // Build realistic high-impact episode MCQ candidates excluding already-mastered words
  const episodeQuizPool = useMemo(() => {
    const userRank = CEFR_RANK[cefrLevel];
    const items = Object.values(BASE_LEXICON)
      .filter((entry) => {
        const key = entry.word.toLowerCase();
        if (trackedWords[key]?.status === 'known') return false;
        if (ignoredNames.some((n) => n.toLowerCase() === key)) return false;
        return CEFR_RANK[entry.cefr] >= Math.min(5, userRank);
      })
      .slice(0, 14);
    return items.map((item, idx) => ({
      word: item.word,
      bangla: toSingleBanglaWord(item.bangla),
      cefr: item.cefr as CefrLevel,
      seenCount: Math.max(2, 7 - (idx % 5)),
    }));
  }, [cefrLevel, trackedWords, ignoredNames]);

  const currentQuizItem = episodeQuizPool[quizIndex] || null;

  const currentQuizOptions = useMemo(() => {
    if (!currentQuizItem) return [];
    const pool = Object.values(BASE_LEXICON)
      .map((e) => toSingleBanglaWord(e.bangla))
      .filter((bn) => bn && bn !== currentQuizItem.bangla);
    // Deterministic slice so options don't jump on unrelated renders
    const start = (quizIndex * 7 + currentQuizItem.word.length) % Math.max(1, pool.length - 4);
    const distractors = Array.from(new Set(pool.slice(start, start + 10))).slice(0, 3);
    const combined = [...distractors, currentQuizItem.bangla];
    // Deterministic shuffle
    return combined.sort(
      (a, b) =>
        ((a.charCodeAt(0) + quizIndex * 13) % 17) - ((b.charCodeAt(0) + quizIndex * 13) % 17)
    );
  }, [currentQuizItem, quizIndex]);

  const playerDemo = DEMO_MOBILE_PLAYERS[activePlayer];
  const overlayTokens = useMemo(
    () =>
      annotateSubtitleLine(
        playerDemo.cue,
        cefrLevel,
        trackedWords,
        customGlosses,
        preferences.sensitivity,
        ignoredNames
      ).filter((t) => t.showTranslation && t.gloss),
    [playerDemo.cue, cefrLevel, trackedWords, customGlosses, preferences.sensitivity, ignoredNames]
  );

  const togglePackage = (pkg: string) => {
    setSelectedPackages((prev) =>
      prev.includes(pkg) ? prev.filter((p) => p !== pkg) : [...prev, pkg]
    );
  };

  const handleQuizChoice = (choice: string | 'DONT_KNOW') => {
    if (!currentQuizItem) return;
    if (choice === 'DONT_KNOW') {
      toggleWordStatus(
        currentQuizItem.word,
        currentQuizItem.bangla,
        currentQuizItem.cefr,
        'learning',
        'subtitle',
        true
      );
      setQuizFeedback(
        `Don't Know · "${currentQuizItem.word}" means ${currentQuizItem.bangla} (kept in subtitles).`
      );
      setQuizIndex((i) => i + 1);
      return;
    }

    if (choice === currentQuizItem.bangla) {
      toggleWordStatus(
        currentQuizItem.word,
        currentQuizItem.bangla,
        currentQuizItem.cefr,
        'known',
        'test',
        true
      );
      setQuizMasteredCount((c) => c + 1);
      setQuizFeedback(
        `Correct · "${currentQuizItem.word}" saved to local memory — hidden in future subtitles.`
      );
      // Pool shrinks by 1 when marked known, so index stays valid unless at end
      if (quizIndex >= episodeQuizPool.length - 1) {
        setQuizIndex(0);
      }
    } else {
      toggleWordStatus(
        currentQuizItem.word,
        currentQuizItem.bangla,
        currentQuizItem.cefr,
        'learning',
        'test',
        true
      );
      setQuizFeedback(
        `Answer: "${currentQuizItem.word}" = ${currentQuizItem.bangla} (saved to review deck).`
      );
      setQuizIndex((i) => i + 1);
    }
  };

  const handleDownloadAndroidProject = async () => {
    setDownloadingApk(true);
    setDownloadErr(null);
    try {
      const response = await fetch('/api/android/apk-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cefrLevel,
          translationColor: preferences.translationColor,
          translationFontSize: preferences.translationFontSize,
          bracketStyle: preferences.bracketStyle,
          sensitivity: preferences.sensitivity,
          powerMode,
          overlayPosition,
          overlayOffsetPercent,
          allowAllApps,
          targetPackages: selectedPackages,
          knownWords: knownWordsList,
          ignoredNames,
          customGlosses,
        }),
      });
      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Failed to package Android project.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'SubGloss-Android-APK-Project.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(
        'Downloaded SubGloss-Android-APK-Project.zip — upload to GitHub for 1-click APK build or open in Android Studio.'
      );
    } catch (err) {
      setDownloadErr(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloadingApk(false);
    }
  };

  const estimatedRamMb = !serviceActive
    ? 0
    : hardsubOcrOn
      ? powerMode === 'ultra-low'
        ? 46
        : 62
      : powerMode === 'ultra-low'
        ? 19
        : 27;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT ZONE (lg:col-span-5): Interactive Pitch-Black OLED Android App & Notification Simulator */}
      <section className="lg:col-span-5 flex flex-col items-center">
        <div className="w-full max-w-[400px] bg-[#000000] border border-white/15 rounded-[28px] overflow-hidden shadow-2xl">
          {/* Android Status Bar + Persistent Notification Shade Preview */}
          <div className="px-4 pt-3 pb-3 bg-[#07080B] border-b border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-zinc-400">
              <span>Android · OLED</span>
              <span>
                {estimatedRamMb} MB RAM · {powerMode === 'ultra-low' ? 'Low-RAM' : 'Balanced'}
              </span>
            </div>

            {/* Interactive Foreground Notification Bar */}
            <div className="bg-[#0F1116] border border-white/10 rounded-2xl p-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Bell className="w-4 h-4 mt-0.5 shrink-0" style={{ color: accent }} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {!serviceActive
                        ? 'SubGloss · Stopped'
                        : hardsubOcrOn
                          ? 'SubGloss · Hardsub OCR (Local CPU)'
                          : `SubGloss · Softsub Auto (${playerDemo.name})`}
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {!serviceActive
                        ? 'Tap Start below to pin notification controller'
                        : hardsubOcrOn
                          ? 'Scanning burned-in pixels on-device · 0 cloud'
                          : 'Listening only to YouTube, MX Player & VLC'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!serviceActive) setServiceActive(true);
                    setHardsubOcrOn((h) => !h);
                  }}
                  className="flex-1 min-h-[36px] px-2.5 py-1.5 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: serviceActive && hardsubOcrOn ? accent : '#181B22',
                    color: serviceActive && hardsubOcrOn ? '#000000' : '#E5E7EB',
                  }}
                >
                  {serviceActive && hardsubOcrOn ? 'Hardsub OCR: ON' : 'Turn On Hardsub'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setServiceActive((s) => {
                      if (s) setHardsubOcrOn(false);
                      return !s;
                    });
                  }}
                  className="min-h-[36px] px-3 py-1.5 text-[11px] font-semibold text-zinc-300 bg-[#181B22] hover:bg-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  {serviceActive ? 'Stop' : 'Start'}
                </button>
              </div>
            </div>
          </div>

          {/* Scrollable Pitch-Black OLED App Body */}
          <div className="h-[470px] overflow-y-auto bg-[#000000] p-4 space-y-4">
            {phoneTab === 'home' && (
              <>
                {/* Live Video Floating Overlay Preview Switcher (YouTube / MX / VLC) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-200">
                      Live Floating Overlay Preview
                    </span>
                    <div className="flex items-center gap-1">
                      {(['youtube', 'mx', 'vlc'] as DemoAppId[]).map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setActivePlayer(id)}
                          className={`px-2 py-1 text-[10px] font-semibold rounded-md transition-colors cursor-pointer ${
                            activePlayer === id
                              ? 'bg-white/15 text-white'
                              : 'text-zinc-500 hover:text-zinc-300'
                          }`}
                        >
                          {DEMO_MOBILE_PLAYERS[id].name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#090B10] to-[#1A130A] border border-white/10 p-3.5 min-h-[132px] flex flex-col justify-between">
                    <div className="flex items-center justify-between text-[10px] text-zinc-400">
                      <span className="truncate">{playerDemo.title}</span>
                      <span className="font-mono-tabular shrink-0 ml-2">
                        {playerDemo.isHardsub && hardsubOcrOn
                          ? 'Hardsub OCR'
                          : !playerDemo.isHardsub
                            ? 'Auto Softsub'
                            : 'Tap Hardsub'}
                      </span>
                    </div>

                    {/* Click-through Floating Bangla Gloss Ribbon */}
                    {serviceActive &&
                      (!playerDemo.isHardsub || hardsubOcrOn) &&
                      overlayTokens.length > 0 && (
                        <div
                          className={`my-1.5 flex flex-wrap justify-center gap-x-2.5 gap-y-1 px-2.5 py-1.5 rounded-xl bg-black/85 border border-white/10 text-[11px] ${
                            overlayPosition === 'top-margin' ? 'order-first' : ''
                          }`}
                        >
                          {overlayTokens.slice(0, 3).map((tok, i) => (
                            <span key={i} className="inline-flex items-baseline gap-1">
                              <span className="text-white font-medium">{tok.gloss?.word}</span>
                              <span className="font-bengali font-semibold" style={{ color: accent }}>
                                {openB}
                                {tok.gloss ? toSingleBanglaWord(tok.gloss.bangla) : ''}
                                {closeB}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}

                    <p className="text-[11px] text-center text-white/95 font-medium leading-snug drop-shadow">
                      {playerDemo.cue}
                    </p>
                  </div>
                </div>

                {/* Horizontal Scrollable Supported Apps Carousel */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-200">
                      Auto-Active Video Apps
                    </span>
                    <span className="text-[11px] text-zinc-500 font-mono-tabular">
                      {selectedPackages.length} enabled
                    </span>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {ANDROID_TARGET_APPS.map((app) => {
                      const active = selectedPackages.includes(app.pkg);
                      return (
                        <button
                          key={app.pkg}
                          type="button"
                          onClick={() => togglePackage(app.pkg)}
                          className="shrink-0 min-h-[44px] px-3.5 py-2 rounded-2xl border text-left transition-colors cursor-pointer"
                          style={{
                            backgroundColor: active ? `${accent}1F` : '#0E1014',
                            borderColor: active ? accent : 'rgba(255,255,255,0.08)',
                          }}
                        >
                          <p
                            className="text-xs font-semibold whitespace-nowrap"
                            style={{ color: active ? accent : '#E5E7EB' }}
                          >
                            {app.label}
                          </p>
                          <p className="text-[10px] text-zinc-500 whitespace-nowrap">
                            {app.category}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Horizontal Scrollable OLED Accent Swatch Carousel */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-zinc-200 block">
                    OLED Gloss Color (Live Sync)
                  </span>
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                    {COLOR_PRESETS.map((hex) => {
                      const chosen = accent.toLowerCase() === hex.toLowerCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => updatePreferences({ translationColor: hex })}
                          aria-label={`Use gloss color ${hex}`}
                          className={`w-9 h-9 rounded-full shrink-0 transition-transform cursor-pointer ${
                            chosen ? 'ring-2 ring-white ring-offset-2 ring-offset-black scale-105' : ''
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Manual Smart Quiz Launch Card */}
                <div className="bg-[#0E1014] border border-white/[0.08] rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">Smart Episode MCQ Quiz</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Opens only when you tap · Top {episodeQuizPool.length} hard words ready
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPhoneTab('quiz')}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold text-black shrink-0 cursor-pointer"
                    style={{ backgroundColor: accent }}
                  >
                    Start
                  </button>
                </div>
              </>
            )}

            {phoneTab === 'quiz' && (
              <div className="space-y-3.5">
                <div>
                  <p className="text-sm font-bold text-white">Smart Episode MCQ Quiz</p>
                  <p className="text-[11px] text-zinc-400">
                    Correct answers lock into local memory and disappear from future subtitles.
                  </p>
                </div>

                {!currentQuizItem ? (
                  <div className="bg-[#0E1014] border border-white/10 rounded-2xl p-5 text-center space-y-2">
                    <p className="text-sm font-semibold text-white">Round Complete</p>
                    <p className="text-xs text-zinc-400">
                      {quizMasteredCount} words permanently saved to your local known vault.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuizIndex(0);
                        setQuizFeedback(null);
                      }}
                      className="px-4 py-2 text-xs font-semibold rounded-xl text-black cursor-pointer"
                      style={{ backgroundColor: accent }}
                    >
                      Practice Next Set
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="bg-[#0E1014] border border-white/[0.08] rounded-2xl p-4 text-center space-y-1">
                      <p className="text-[10px] font-mono-tabular text-zinc-500">
                        Word {quizIndex + 1} of {episodeQuizPool.length} · Seen{' '}
                        {currentQuizItem.seenCount}× · {currentQuizItem.cefr}
                      </p>
                      <p className="font-display text-2xl font-bold text-white">
                        {currentQuizItem.word}
                      </p>
                    </div>

                    <div className="space-y-2">
                      {currentQuizOptions.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleQuizChoice(opt)}
                          className="w-full min-h-[44px] text-left px-4 py-2.5 bg-[#0E1014] hover:bg-[#171A21] border border-white/[0.08] rounded-xl font-bengali text-sm font-medium text-white transition-colors cursor-pointer"
                        >
                          {opt}
                        </button>
                      ))}

                      <button
                        type="button"
                        onClick={() => handleQuizChoice('DONT_KNOW')}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer"
                        style={{
                          borderColor: `${accent}80`,
                          color: accent,
                          backgroundColor: `${accent}12`,
                        }}
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        Don&apos;t Know
                      </button>
                    </div>

                    {quizFeedback && (
                      <p className="text-[11px] font-bengali leading-relaxed" style={{ color: accent }}>
                        {quizFeedback}
                      </p>
                    )}
                  </>
                )}
              </div>
            )}

            {phoneTab === 'vault' && (
              <div className="space-y-3.5">
                <div>
                  <p className="text-sm font-bold text-white">Local Known Vault</p>
                  <p className="text-[11px] text-zinc-400">
                    {knownWordsList.length} mastered words · {ignoredNames.length} blocked character
                    names
                  </p>
                </div>
                <div className="bg-[#0E1014] border border-white/[0.08] rounded-2xl p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-zinc-200">
                    Never Shown in Subtitles Again
                  </p>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {knownWordsList.length > 0
                      ? knownWordsList.slice(0, 32).join(' · ')
                      : 'Answer words correctly in the Episode MCQ Quiz to hide them forever.'}
                  </p>
                </div>
                <div className="bg-[#0E1014] border border-white/[0.08] rounded-2xl p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-zinc-200">Blocked Character Names</p>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {ignoredNames.length > 0
                      ? ignoredNames.join(' · ')
                      : 'Proper nouns like Asta, Liebe, Jinwoo are auto-filtered.'}
                  </p>
                </div>
              </div>
            )}

            {phoneTab === 'storage' && (
              <div className="space-y-3.5">
                <div>
                  <p className="text-sm font-bold text-white">Android App Data &amp; Cache</p>
                  <p className="text-[11px] text-zinc-400">
                    100% local SQLite in internal storage · Zero cloud
                  </p>
                </div>
                <div className="bg-[#0E1014] border border-white/[0.08] rounded-2xl p-4 space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Internal App Data (SQLite)</span>
                    <span className="font-mono-tabular text-white">1.4 MB</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Temporary OCR Frame Cache</span>
                    <span className="font-mono-tabular text-white">{simCacheKb} KB</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Background RAM Usage</span>
                    <span className="font-mono-tabular" style={{ color: accent }}>
                      {estimatedRamMb} MB
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSimCacheKb(0);
                      showToast('Cleared temporary OCR cache (known words untouched).');
                    }}
                    className="w-full min-h-[40px] mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#171A21] hover:bg-white/10 text-zinc-200 rounded-xl font-medium cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear Temporary Cache
                  </button>
                </div>

                <button
                  type="button"
                  onClick={exportLocalBackup}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold text-black cursor-pointer"
                  style={{ backgroundColor: accent }}
                >
                  Export subgloss-sync.json
                </button>
              </div>
            )}
          </div>

          {/* OLED Bottom Thumb-Zone Navigation Bar */}
          <div className="grid grid-cols-4 bg-[#07080B] border-t border-white/[0.08]">
            {(
              [
                { id: 'home', label: 'Home', Icon: Home },
                { id: 'quiz', label: 'Quiz', Icon: Sparkles },
                { id: 'vault', label: 'Vault', Icon: BookmarkCheck },
                { id: 'storage', label: 'Storage', Icon: HardDrive },
              ] as Array<{ id: PhoneTab; label: string; Icon: typeof Home }>
            ).map(({ id, label, Icon }) => {
              const active = phoneTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPhoneTab(id)}
                  className="min-h-[54px] flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
                  style={{ color: active ? accent : '#71717A' }}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[10px] font-medium">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* RIGHT ZONE (lg:col-span-7): Native Android APK Builder & 3-Minute GitHub Actions Guide */}
      <section className="lg:col-span-7 space-y-5">
        <div className="bg-[#141619] border border-white/[0.08] rounded-xl p-6 space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-medium" style={{ color: accent }}>
              Native Android APK v2.0 · Android 14 &amp; 15 Compliant · Landscape &amp; Portrait ML Kit OCR
            </p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white">
              Download SubGloss Native Android APK Project
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Pre-bakes your current Level ({cefrLevel}), saved gloss color ({accent}),{' '}
              {knownWordsList.length} known words, {ignoredNames.length} ignored names, and local
              SQLite Bangla lexicon straight into the Android app—fixed for Android 14/15
              notifications, MediaProjection landscape rotation, and all players (YouTube, MX
              Player, VLC, MPV, Nova, browsers).
            </p>
          </div>

          {/* Pre-Build Android Settings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5" style={{ color: accent }} />
                Background RAM Profile
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setPowerMode('ultra-low')}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    powerMode === 'ultra-low' ? 'bg-[#1C1F24] text-white' : 'text-zinc-400'
                  }`}
                >
                  Ultra-Low RAM
                </button>
                <button
                  type="button"
                  onClick={() => setPowerMode('balanced')}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    powerMode === 'balanced' ? 'bg-[#1C1F24] text-white' : 'text-zinc-400'
                  }`}
                >
                  Balanced
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-200 inline-flex items-center justify-between w-full">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" style={{ color: accent }} />
                  Floating Overlay Position
                </span>
                <span className="font-mono-tabular text-[11px] text-zinc-400">
                  {overlayOffsetPercent}% from top
                </span>
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    setOverlayPosition('above-subs');
                    setOverlayOffsetPercent(60);
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    overlayPosition === 'above-subs' ? 'bg-[#1C1F24] text-white' : 'text-zinc-400'
                  }`}
                >
                  Above Subtitles
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOverlayPosition('top-margin');
                    setOverlayOffsetPercent(12);
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    overlayPosition === 'top-margin' ? 'bg-[#1C1F24] text-white' : 'text-zinc-400'
                  }`}
                >
                  Top Cinema Margin
                </button>
              </div>
              <input
                type="range"
                min={8}
                max={88}
                value={overlayOffsetPercent}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setOverlayOffsetPercent(val);
                  setOverlayPosition(val < 30 ? 'top-margin' : 'above-subs');
                }}
                aria-label="Android floating overlay vertical position"
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center justify-between bg-[#0B0C0E] border border-white/[0.06] rounded-lg px-3.5 py-2.5 text-xs">
            <div>
              <p className="font-medium text-zinc-200">Auto-detect ALL Android Video Apps</p>
              <p className="text-[11px] text-zinc-500">
                Works on YouTube, MX Player, VLC, MPV, Nova &amp; any other video player automatically
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAllowAllApps((v) => !v)}
              className="px-3 py-1.5 rounded-md font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: allowAllApps ? `${accent}26` : '#181B22',
                color: allowAllApps ? accent : '#9CA3AF',
              }}
            >
              {allowAllApps ? 'All Apps ON' : 'Selected Only'}
            </button>
          </div>

          {/* Primary Download CTA */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={downloadingApk}
              onClick={handleDownloadAndroidProject}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-zinc-950 rounded-lg hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
              style={{ backgroundColor: accent }}
            >
              {downloadingApk ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Packaging Native Kotlin Android Project...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  Download Native Android APK Project (.zip)
                </>
              )}
            </button>

            {downloadErr && (
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                {downloadErr}
              </p>
            )}
          </div>

          {/* What's Inside Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.06] text-xs text-zinc-400">
            <div className="flex items-start gap-2">
              <Power className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accent }} />
              <span>
                <strong className="text-zinc-200">Notification Bar Controls:</strong> Auto softsub
                engine plus 1-tap Hardsub OCR &amp; Stop right in Android notifications.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <ScanText className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accent }} />
              <span>
                <strong className="text-zinc-200">Offline ML Kit OCR:</strong> Crops bottom 24%
                band, pixel-diff gated, immediate bitmap recycling on mobile CPU.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <HardDrive className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accent }} />
              <span>
                <strong className="text-zinc-200">Real Android App Data:</strong> Local SQLite in
                internal storage + isolated cache folder with Clear Cache button.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accent }} />
              <span>
                <strong className="text-zinc-200">Manual Smart MCQ Quiz:</strong> Ranks top episode
                words with &quot;Don&apos;t Know&quot; — known words never translate again.
              </span>
            </div>
          </div>
        </div>

        {/* 3-Minute No-PC GitHub Actions APK Build Guide */}
        <div className="bg-[#141619] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-white inline-flex items-center gap-2">
              <GitBranch className="w-4 h-4" style={{ color: accent }} />
              Get Your Installable .APK in 3 Minutes (No PC Required)
            </h3>
            <span className="text-xs font-mono-tabular text-zinc-500">GitHub Actions Included</span>
          </div>

          <ol className="space-y-3 text-xs text-zinc-300 leading-relaxed">
            <li className="flex gap-3">
              <span className="font-mono-tabular font-semibold" style={{ color: accent }}>
                01.
              </span>
              <span>
                Download and unzip <span className="text-white font-medium">SubGloss-Android-APK-Project.zip</span>,
                then upload the folder to a new repository on GitHub (works from your phone browser
                or PC).
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-mono-tabular font-semibold" style={{ color: accent }}>
                02.
              </span>
              <span>
                Open the <span className="text-white font-medium">Actions</span> tab on GitHub — the
                included workflow automatically compiles the native Kotlin app with Gradle 8.11 and
                JDK 17 in about 3 minutes.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-mono-tabular font-semibold" style={{ color: accent }}>
                03.
              </span>
              <span>
                Tap the <span className="text-white font-medium">SubGloss-Android-APK</span> artifact
                to download <span className="font-mono-tabular text-zinc-200">app-debug.apk</span>,
                install it on Android, enable Overlay + Accessibility once, and control softsubs or
                hardsubs straight from your notification shade.
              </span>
            </li>
          </ol>

          <div className="pt-2 border-t border-white/[0.06] flex items-center gap-2 text-xs text-zinc-400">
            <Smartphone className="w-4 h-4 shrink-0 text-zinc-500" />
            <span>
              Prefer building on PC? Open the unzipped folder in Android Studio and click{' '}
              <span className="text-zinc-200">Build → Build APK(s)</span>.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
