import React, { useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  Check,
  Chrome,
  Copy,
  Download,
  FileCode2,
  FolderSync,
  HardDriveDownload,
  Loader2,
  Power,
  ScanText,
  ShieldOff,
  Sliders,
  Smartphone,
  Subtitles,
  Upload,
  X,
} from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { getBrackets, type AppView, type CefrLevel } from '../types';
import { convertSubtitleFile } from '../utils/subtitleExporter';
import { findUnseenHardWords } from '../utils/hardsubOcr';
import { annotateSubtitleLine, toSingleBanglaWord } from '../utils/subtitleParser';
import { AndroidApkStudio } from './AndroidApkStudio';
import { PWAInstallButton } from './PWAInstallButton';

interface ExtensionStudioViewProps {
  onNavigate: (view: AppView) => void;
}

type ToolsTab = 'android' | 'converter' | 'extension' | 'sync';

interface QueuedSubFile {
  name: string;
  rawText: string;
}

const SIMULATED_WEB_VIDEOS = [
  {
    id: 'anime-site',
    site: 'anime-player-iframe/episode-1',
    title: 'Solo Leveling — Episode 1 (Embedded Player)',
    cue: "Hey Liebe, they have a similar application, but they're less potent.",
  },
  {
    id: 'youtube-doc',
    site: 'youtube.com/watch?v=alpine-doc',
    title: 'How High-Altitude Climbers Survive the Death Zone',
    cue: 'Their resilience helped them endure the treacherous ridge despite inevitable exhaustion.',
  },
  {
    id: 'coursera-econ',
    site: 'coursera.org/learn/macro-policy',
    title: 'Module 4: Unintended Policy Repercussions',
    cue: 'Regulators must mitigate that anomaly before unprecedented market repercussions emerge.',
  },
];

const SAMPLE_MX_VLC_SRT = `1
00:00:02,000 --> 00:00:06,200
Hey Liebe, they have a similar application, but they're less potent.

2
00:00:06,600 --> 00:00:11,000
Asta won't surrender even when facing an insurmountable adversary.

3
00:00:11,500 --> 00:00:16,200
Their resilience helped them endure the treacherous storm with unwavering resolve.`;

export function ExtensionStudioView({ onNavigate }: ExtensionStudioViewProps) {
  const {
    cefrLevel,
    preferences,
    trackedWords,
    customGlosses,
    ignoredNames,
    updatePreferences,
    setManualCefrLevel,
    mergeCustomGlosses,
    addIgnoredName,
    removeIgnoredName,
    exportLocalBackup,
    importLocalBackup,
    showToast,
  } = useLearner();

  const [activeTab, setActiveTab] = useState<ToolsTab>('android');
  const [downloadingExt, setDownloadingExt] = useState(false);
  const [downloadingUserscript, setDownloadingUserscript] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [simId, setSimId] = useState(SIMULATED_WEB_VIDEOS[0].id);
  const [extShowcaseMode, setExtShowcaseMode] = useState<'menu' | 'overlay'>('menu');
  const [popupTab, setPopupTab] = useState<'controls' | 'style' | 'vault'>('controls');
  const [simHardsubOn, setSimHardsubOn] = useState(true);
  const [simRibbonX, setSimRibbonX] = useState(50);
  const [simRibbonY, setSimRibbonY] = useState(62);
  const [simScanTop, setSimScanTop] = useState(74);
  const [popupIgnoreInput, setPopupIgnoreInput] = useState('');
  const [simOcrMsg, setSimOcrMsg] = useState('Connected to video · 4 softsub glosses active.');

  // MX Player & VLC Offline Converter state
  const [subFormat, setSubFormat] = useState<'ass' | 'srt'>('ass');
  const [queuedFiles, setQueuedFiles] = useState<QueuedSubFile[]>([]);
  const [convertingBatch, setConvertingBatch] = useState(false);

  // Sync & Ignored Names state
  const [newIgnoreName, setNewIgnoreName] = useState('');
  const [lastMergeMsg, setLastMergeMsg] = useState<string | null>(null);

  const activeSim =
    SIMULATED_WEB_VIDEOS.find((s) => s.id === simId) || SIMULATED_WEB_VIDEOS[0];

  const knownWordsList = useMemo(
    () =>
      Object.values(trackedWords)
        .filter((w) => w.status === 'known')
        .map((w) => w.word),
    [trackedWords]
  );

  const [openBracket, closeBracket] = getBrackets(preferences.bracketStyle);
  const simTokens = annotateSubtitleLine(
    activeSim.cue,
    cefrLevel,
    trackedWords,
    customGlosses,
    preferences.sensitivity,
    ignoredNames
  );

  // Live offline preview for MX Player & VLC converter
  const converterPreview = useMemo(() => {
    const sampleSource = queuedFiles[0]?.rawText || SAMPLE_MX_VLC_SRT;
    return convertSubtitleFile(sampleSource, subFormat, {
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
  }, [
    queuedFiles,
    subFormat,
    cefrLevel,
    preferences,
    trackedWords,
    customGlosses,
    ignoredNames,
  ]);

  const handleSelectConverterFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const loaded: QueuedSubFile[] = [];
    for (const f of files) {
      const rawText = await f.text();
      loaded.push({ name: f.name, rawText });
    }
    setQueuedFiles(loaded);
    showToast(`Loaded ${loaded.length} subtitle ${loaded.length === 1 ? 'file' : 'files'} offline.`);
    e.currentTarget.value = '';
  };

  const handleExportMxVlcSubtitles = async () => {
    setConvertingBatch(true);
    try {
      const sources: QueuedSubFile[] =
        queuedFiles.length > 0
          ? queuedFiles
          : [{ name: 'sample-episode.srt', rawText: SAMPLE_MX_VLC_SRT }];

      // Enrich unseen difficult words via local server translator (silently falls back to offline lexicon if offline)
      const effectiveCustomGlosses = { ...customGlosses };
      try {
        const combinedText = sources.map((s) => s.rawText).join('\n');
        const unseen = findUnseenHardWords(
          combinedText,
          cefrLevel,
          trackedWords,
          effectiveCustomGlosses,
          preferences.sensitivity,
          ignoredNames,
          60
        );
        if (unseen.length > 0) {
          const addedEntries: Array<{ word: string; bangla: string; cefr: 'B2'; pos?: string }> = [];
          for (let offset = 0; offset < unseen.length; offset += 30) {
            const batch = unseen.slice(offset, offset + 30);
            const res = await fetch('/api/translate-words', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ words: batch }),
            });
            if (res.ok) {
              const data = (await res.json()) as {
                words?: Array<{ word: string; bangla: string; cefr?: 'B2'; pos?: string }>;
              };
              for (const item of data.words || []) {
                const single = toSingleBanglaWord(item.bangla);
                if (single) {
                  effectiveCustomGlosses[item.word] = {
                    word: item.word,
                    bangla: single,
                    cefr: 'B2',
                    pos: item.pos || 'word',
                  };
                  addedEntries.push({
                    word: item.word,
                    bangla: single,
                    cefr: 'B2',
                    pos: item.pos || 'word',
                  });
                }
              }
            }
          }
          if (addedEntries.length > 0) {
            mergeCustomGlosses(addedEntries);
          }
        }
      } catch {
        // Offline — continue smoothly with bundled local Bangla lexicon
      }

      const exportOpts = {
        cefrLevel,
        sensitivity: preferences.sensitivity,
        translationColor: preferences.translationColor,
        translationFontSize: preferences.translationFontSize,
        baseFontSize: preferences.baseFontSize,
        bracketStyle: preferences.bracketStyle,
        trackedWords,
        customGlosses: effectiveCustomGlosses,
        ignoredNames,
      };

      if (sources.length === 1) {
        const src = sources[0];
        const result = convertSubtitleFile(src.rawText, subFormat, exportOpts);
        const baseName = src.name.replace(/\.(srt|vtt|ass|ssa|txt)$/i, '');
        const outName = `${baseName}.subgloss.${subFormat}`;
        const blob = new Blob([result.content], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = outName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast(
          `Saved ${outName} (${result.translatedWordsCount} difficult words glossed) — open in MX Player or VLC.`
        );
      } else {
        const zip = new JSZip();
        let totalWords = 0;
        for (const src of sources) {
          const result = convertSubtitleFile(src.rawText, subFormat, exportOpts);
          totalWords += result.translatedWordsCount;
          const baseName = src.name.replace(/\.(srt|vtt|ass|ssa|txt)$/i, '');
          zip.file(`${baseName}.subgloss.${subFormat}`, result.content);
        }
        const blob = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `subgloss-mx-vlc-batch-${subFormat}.zip`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast(
          `Converted ${sources.length} episodes (${totalWords} words glossed) into a single ZIP.`
        );
      }
    } finally {
      setConvertingBatch(false);
    }
  };

  const handleDownloadExtension = async () => {
    setDownloadingExt(true);
    setDownloadError(null);
    try {
      const response = await fetch('/api/extension/zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cefrLevel,
          translationColor: preferences.translationColor,
          translationFontSize: preferences.translationFontSize,
          bracketStyle: preferences.bracketStyle,
          autoActivate: preferences.autoActivate,
          sensitivity: preferences.sensitivity,
          knownWords: knownWordsList,
          ignoredNames,
          customGlosses,
        }),
      });

      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not generate extension archive.');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'subgloss-extension-v3.8.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Downloaded subgloss-extension-v3.8.zip — remove old version in chrome://extensions, load v3.8, then refresh your video tab.');
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloadingExt(false);
    }
  };

  const handleDownloadUserscript = async () => {
    setDownloadingUserscript(true);
    setDownloadError(null);
    try {
      const response = await fetch('/api/extension/userscript', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cefrLevel,
          translationColor: preferences.translationColor,
          translationFontSize: preferences.translationFontSize,
          bracketStyle: preferences.bracketStyle,
          autoActivate: preferences.autoActivate,
          sensitivity: preferences.sensitivity,
          knownWords: knownWordsList,
          ignoredNames,
          customGlosses,
        }),
      });

      if (!response.ok) {
        throw new Error('Could not generate mobile userscript.');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'subgloss.user.js';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Downloaded subgloss.user.js — import into Violentmonkey or Tampermonkey.');
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloadingUserscript(false);
    }
  };

  const handleCopyExtensionsUrl = async () => {
    try {
      await navigator.clipboard.writeText('chrome://extensions');
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      showToast('Open chrome://extensions in a new browser tab.');
    }
  };

  const handleSyncImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const summary = await importLocalBackup(file);
    if (summary) {
      setLastMergeMsg(
        `Merged ${summary.addedKnown} known words, ${summary.addedGlosses} saved translations, and ${summary.addedIgnored} ignored names.`
      );
    }
    e.currentTarget.value = '';
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      {/* Header + Offline PWA Install Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            MX Player, VLC, Mobile &amp; Extension Tools
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            100% offline local disk workflow · Styled subtitles for MX Player &amp; VLC · Auto-active
            extension for PC &amp; Android browsers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <PWAInstallButton variant="banner" />
        </div>
      </div>

      {/* Segmented Tool Switcher */}
      <div className="flex items-center gap-1 p-1 bg-[#141619] border border-white/[0.08] rounded-xl overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab('android')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'android'
              ? 'bg-amber-500 text-zinc-950'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          Android APK (OLED)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('converter')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'converter'
              ? 'bg-amber-500 text-zinc-950'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Subtitles className="w-4 h-4" />
          MX Player &amp; VLC Converter
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('extension')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'extension'
              ? 'bg-amber-500 text-zinc-950'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Chrome className="w-4 h-4" />
          Extension v3.8 (Any Site · Soft + Hardsub)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sync')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'sync'
              ? 'bg-amber-500 text-zinc-950'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <FolderSync className="w-4 h-4" />
          Local Sync &amp; Ignored Names
        </button>
      </div>

      {/* TAB 0: NATIVE ANDROID APK STUDIO (PITCH-BLACK OLED) */}
      {activeTab === 'android' && <AndroidApkStudio />}

      {/* TAB 1: MX PLAYER & VLC OFFLINE SUBTITLE CONVERTER */}
      {activeTab === 'converter' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <section className="lg:col-span-5 bg-[#141619] border border-white/[0.08] rounded-xl p-6 space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <p className="text-xs text-amber-400 font-medium">
                Works 100% Offline · Single Episode or Whole Season Batch
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                Convert subtitles for MX Player, VLC &amp; MPV
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Pick one or multiple <span className="font-mono-tabular text-zinc-300">.srt</span>,{' '}
                <span className="font-mono-tabular text-zinc-300">.vtt</span>, or{' '}
                <span className="font-mono-tabular text-zinc-300">.ass</span> subtitle files on your
                phone or PC. SubGloss injects your exact color, font size, and 1-word Bangla brackets
                offline — ready to open straight inside MX Player or VLC.
              </p>

              {/* File Picker */}
              <label className="flex flex-col items-center justify-center gap-2 px-5 py-6 bg-[#0B0C0E] border border-dashed border-white/15 rounded-xl hover:border-amber-500/50 transition-colors cursor-pointer text-center">
                <Upload className="w-5 h-5 text-amber-400" />
                <span className="text-sm font-medium text-white">
                  {queuedFiles.length > 0
                    ? `${queuedFiles.length} ${queuedFiles.length === 1 ? 'file' : 'files'} ready to convert`
                    : 'Tap to choose .srt, .vtt, or .ass subtitle files'}
                </span>
                <span className="text-xs text-zinc-500">
                  Select multiple episodes at once for instant batch ZIP conversion
                </span>
                <input
                  type="file"
                  multiple
                  accept=".srt,.vtt,.ass,.ssa,.txt"
                  onChange={handleSelectConverterFiles}
                  className="hidden"
                />
              </label>

              {queuedFiles.length > 0 && (
                <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
                  <span className="truncate max-w-[260px]">
                    {queuedFiles.map((f) => f.name).join(', ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQueuedFiles([])}
                    className="text-zinc-400 hover:text-white cursor-pointer shrink-0 ml-2"
                  >
                    Clear
                  </button>
                </div>
              )}

              {/* Output Format Toggle */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-200 block">
                  Output Format for MX Player &amp; VLC
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setSubFormat('ass')}
                    className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      subFormat === 'ass'
                        ? 'bg-[#1C1F24] text-amber-400'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Styled .ASS (Best Color &amp; Size)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubFormat('srt')}
                    className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      subFormat === 'srt'
                        ? 'bg-[#1C1F24] text-amber-400'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Styled .SRT (Universal)
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="button"
                disabled={convertingBatch}
                onClick={handleExportMxVlcSubtitles}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {convertingBatch ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Converting Offline...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    {queuedFiles.length > 1
                      ? `Convert & Download ${queuedFiles.length} Episodes (.zip)`
                      : `Convert & Download Styled .${subFormat.toUpperCase()}`}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('watch')}
                className="w-full py-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                Change Color ({preferences.translationColor}), Size ({preferences.translationFontSize}
                px), or Level ({cefrLevel}) →
              </button>
            </div>
          </section>

          {/* Right: Live MX Player / VLC Output Preview + How-To */}
          <section className="lg:col-span-7 bg-[#141619] border border-white/[0.08] rounded-xl p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-white">
                  Live Offline Output Preview
                </h3>
                <span className="text-xs font-mono-tabular text-zinc-400">
                  {converterPreview.cuesCount} cues · {converterPreview.translatedWordsCount} difficult
                  words · Level {cefrLevel} ({preferences.sensitivity})
                </span>
              </div>

              <div className="bg-gradient-to-br from-[#12151B] via-[#0B0C0E] to-[#17130C] border border-white/[0.06] rounded-xl p-5 space-y-3">
                {converterPreview.previewLines.map((line, idx) => (
                  <div
                    key={idx}
                    className="px-4 py-2.5 rounded-lg bg-black/75 text-center text-sm sm:text-base text-white leading-relaxed"
                  >
                    {line.split(/(\([^)]+\)|\[[^\]]+\]|\{[^}]+\})/).map((seg, si) => {
                      const isGloss =
                        (seg.startsWith('(') && seg.endsWith(')')) ||
                        (seg.startsWith('[') && seg.endsWith(']')) ||
                        (seg.startsWith('{') && seg.endsWith('}'));
                      if (!isGloss) return <span key={si}>{seg}</span>;
                      return (
                        <span
                          key={si}
                          className="font-bengali font-semibold"
                          style={{
                            color: preferences.translationColor,
                            fontSize: `${preferences.translationFontSize}px`,
                          }}
                        >
                          {seg}
                        </span>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-white/[0.06] text-xs">
              <div className="space-y-1">
                <p className="font-semibold text-white">01. MX Player (Android)</p>
                <p className="text-zinc-400 leading-relaxed">
                  Play your video → tap <strong className="text-zinc-200">Subtitle → Open</strong>{' '}
                  and select the downloaded <span className="font-mono-tabular">.ass</span> file.
                  Colors &amp; size work automatically.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-white">02. VLC (Mobile &amp; PC)</p>
                <p className="text-zinc-400 leading-relaxed">
                  Tap the <strong className="text-zinc-200">Subtitle icon → Select subtitle file</strong>{' '}
                  (or drag-and-drop onto PC VLC). Both <span className="font-mono-tabular">.ass</span>{' '}
                  and <span className="font-mono-tabular">.srt</span> render in color.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-white">03. Auto-Load Tip</p>
                <p className="text-zinc-400 leading-relaxed">
                  Name the converted subtitle the same as your episode video file and MX Player / VLC
                  will auto-load it every time.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: BROWSER EXTENSION v2.0 & MOBILE USERSCRIPT */}
      {activeTab === 'extension' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Download Extension v2.0 + Mobile Userscript */}
            <section className="lg:col-span-5 bg-[#141619] border border-white/[0.08] rounded-xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <p className="text-xs text-amber-400 font-medium">
                  Extension v3.8 &amp; Userscript v3.0 · PC, Android Kiwi/Mises &amp; Firefox
                </p>
                <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                  Works on any anime or movie site — softsubs, embeds &amp; hardsubs
                </h2>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Uses direct video pixel capture first with automatic self-read masking so Hardsub
                  OCR (<span className="font-mono-tabular text-zinc-200">Alt+H</span>) never loops
                  on its own overlay. Auto-detects YouTube, JWPlayer, ArtPlayer, Video.js, Plyr,
                  Vidstack, ASS/canvas subs, and nested iframes with a draggable{' '}
                  <span className="font-mono-tabular text-zinc-200">⋮⋮</span> overlay.
                </p>
              </div>

              <div className="divide-y divide-white/[0.06] border-y border-white/[0.08] text-xs">
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-zinc-400">Calibrated Level &amp; Sensitivity</span>
                  <span className="font-mono-tabular font-semibold text-white capitalize">
                    {cefrLevel} · {preferences.sensitivity}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-zinc-400">Color &amp; Size</span>
                  <span className="inline-flex items-center gap-2 font-mono-tabular text-zinc-200">
                    <span
                      className="w-3 h-3 rounded-full inline-block"
                      style={{ backgroundColor: preferences.translationColor }}
                    />
                    {preferences.translationColor} · {preferences.translationFontSize}px
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-zinc-400">Known Words &amp; Ignored Names</span>
                  <span className="font-mono-tabular text-zinc-200">
                    {knownWordsList.length} known · {ignoredNames.length} ignored
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-zinc-400">Auto-Activate on Videos</span>
                  <button
                    type="button"
                    onClick={() => updatePreferences({ autoActivate: !preferences.autoActivate })}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      preferences.autoActivate
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    {preferences.autoActivate ? 'Enabled' : 'Paused'}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={downloadingExt}
                  onClick={handleDownloadExtension}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {downloadingExt ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Packaging Extension v3.8 + Offline OCR...
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      Download Extension v3.8 (.zip)
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={downloadingUserscript}
                  onClick={handleDownloadUserscript}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-zinc-100 bg-[#1C1F24] border border-white/10 rounded-lg hover:border-amber-500/50 transition-colors cursor-pointer"
                >
                  {downloadingUserscript ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileCode2 className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  Download Mobile &amp; Firefox Userscript v3.0 (.user.js)
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('watch')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  Customize Style Before Downloading
                </button>

                {downloadError && (
                  <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                    {downloadError}
                  </p>
                )}
              </div>
            </section>

            {/* Right: Interactive Extension Menu & Video Overlay Showcase */}
            <section className="lg:col-span-7 bg-[#141619] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 bg-[#101215] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Chrome className="w-4 h-4 text-zinc-400 shrink-0" />
                  <span className="text-xs font-mono-tabular text-zinc-400 truncate">
                    {extShowcaseMode === 'menu'
                      ? 'SubGloss Extension Popup · Live Preview'
                      : `https://${activeSim.site}`}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setExtShowcaseMode('menu')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        extShowcaseMode === 'menu'
                          ? 'bg-[#1C1F24] text-white'
                          : 'text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      Extension Menu
                    </button>
                    <button
                      type="button"
                      onClick={() => setExtShowcaseMode('overlay')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        extShowcaseMode === 'overlay'
                          ? 'bg-[#1C1F24] text-white'
                          : 'text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      Video Overlay
                    </button>
                  </div>

                  {extShowcaseMode === 'overlay' && (
                    <div className="flex items-center gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.06]">
                      {SIMULATED_WEB_VIDEOS.map((vid, i) => (
                        <button
                          key={vid.id}
                          type="button"
                          onClick={() => setSimId(vid.id)}
                          className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            simId === vid.id
                              ? 'bg-[#1C1F24] text-white'
                              : 'text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          Site {i + 1}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {extShowcaseMode === 'menu' ? (
                <div className="flex-1 bg-gradient-to-br from-[#0B0D12] via-[#07080B] to-[#110E0A] p-5 sm:p-6 flex items-center justify-center">
                  {/* Live Replica of the Redesigned 360px OLED Extension Popup */}
                  <div
                    className="w-full max-w-[360px] bg-[#050608] border border-white/[0.12] rounded-2xl overflow-hidden shadow-2xl"
                    style={{ boxShadow: '0 24px 60px rgba(0,0,0,0.75)' }}
                  >
                    {/* Popup Header */}
                    <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3 bg-gradient-to-b from-white/[0.03] to-transparent">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-[10px] bg-[#0D0F14] border border-white/15 flex items-center justify-center shrink-0">
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
                            <rect
                              x="3"
                              y="5"
                              width="18"
                              height="3.2"
                              rx="1.6"
                              fill={preferences.translationColor}
                            />
                            <rect x="3" y="10.4" width="13" height="3.2" rx="1.6" fill="#FFFFFF" />
                            <rect
                              x="3"
                              y="15.8"
                              width="9"
                              height="3.2"
                              rx="1.6"
                              fill={preferences.translationColor}
                            />
                          </svg>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[15px] font-bold tracking-tight text-white leading-tight">
                            SubGloss
                          </p>
                          <p className="text-[11px] font-mono-tabular text-zinc-400 truncate mt-0.5">
                            {knownWordsList.length} known · {Object.keys(customGlosses).length}{' '}
                            learned · Level {cefrLevel}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={preferences.autoActivate}
                        aria-label="Toggle Auto-Activate SubGloss"
                        onClick={() =>
                          updatePreferences({ autoActivate: !preferences.autoActivate })
                        }
                        className="relative w-[42px] h-6 rounded-full border transition-colors shrink-0 cursor-pointer"
                        style={{
                          backgroundColor: preferences.autoActivate
                            ? preferences.translationColor
                            : '#1C2029',
                          borderColor: preferences.autoActivate
                            ? preferences.translationColor
                            : 'rgba(255,255,255,0.1)',
                        }}
                      >
                        <span
                          className="block w-[18px] h-[18px] rounded-full shadow transition-transform"
                          style={{
                            transform: preferences.autoActivate
                              ? 'translateX(20px)'
                              : 'translateX(2px)',
                            backgroundColor: preferences.autoActivate ? '#050608' : '#D1D5DB',
                          }}
                        />
                      </button>
                    </div>

                    {/* 3-Tab Segmented Bar */}
                    <div className="px-4 pb-3">
                      <div className="grid grid-cols-3 gap-1 p-1 bg-[#0D0F14] border border-white/[0.08] rounded-[11px]">
                        {(
                          [
                            { id: 'controls', label: 'Controls' },
                            { id: 'style', label: 'Style & Position' },
                            { id: 'vault', label: 'Vault & Sync' },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setPopupTab(t.id)}
                            className={`py-1.5 px-1 text-[11.5px] font-semibold rounded-[8px] transition-colors whitespace-nowrap cursor-pointer ${
                              popupTab === t.id
                                ? 'bg-[#141720] text-white shadow-sm'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Popup Body */}
                    <div className="px-4 pb-4 space-y-3">
                      {popupTab === 'controls' && (
                        <>
                          {/* Mini Cinema Stage */}
                          <div className="relative h-[96px] rounded-[14px] bg-gradient-to-b from-[#0E1118] to-[#07080B] border border-white/[0.08] p-3 flex flex-col justify-between overflow-hidden">
                            <div className="flex items-center justify-between text-[10px] text-zinc-500">
                              <span>Live Subtitle Preview</span>
                              <span className="font-mono-tabular capitalize">
                                {preferences.sensitivity} · {preferences.translationFontSize}px
                              </span>
                            </div>
                            <p className="text-center text-[13.5px] font-medium text-white leading-snug">
                              They&apos;re less potent{' '}
                              <span
                                className="font-bengali font-semibold"
                                style={{
                                  color: preferences.translationColor,
                                  fontSize: `${Math.min(22, preferences.translationFontSize)}px`,
                                }}
                              >
                                {openBracket}শক্তিশালী{closeBracket}
                              </span>
                              .
                            </p>
                          </div>

                          {/* Live Hardsub OCR Card */}
                          <div className="bg-[#0D0F14] border border-white/[0.08] rounded-[14px] p-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <p className="text-[12.5px] font-semibold text-white">
                                  Live Hardsub OCR
                                </p>
                                <p className="text-[10.5px] text-zinc-400">
                                  100% offline pixel scan · Direct video &amp; iframe
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={simHardsubOn}
                                aria-label="Toggle Live Hardsub OCR"
                                onClick={() => setSimHardsubOn((v) => !v)}
                                className="relative w-[42px] h-6 rounded-full border transition-colors shrink-0 cursor-pointer"
                                style={{
                                  backgroundColor: simHardsubOn
                                    ? preferences.translationColor
                                    : '#1C2029',
                                  borderColor: simHardsubOn
                                    ? preferences.translationColor
                                    : 'rgba(255,255,255,0.1)',
                                }}
                              >
                                <span
                                  className="block w-[18px] h-[18px] rounded-full shadow transition-transform"
                                  style={{
                                    transform: simHardsubOn
                                      ? 'translateX(20px)'
                                      : 'translateX(2px)',
                                    backgroundColor: simHardsubOn ? '#050608' : '#D1D5DB',
                                  }}
                                />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setSimHardsubOn(true);
                                setSimOcrMsg(
                                  'Read: "Their resilience endured the treacherous storm." (2 words)'
                                );
                              }}
                              className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 rounded-[10px] text-xs font-semibold text-[#050608] hover:opacity-95 transition-opacity cursor-pointer"
                              style={{ backgroundColor: preferences.translationColor }}
                            >
                              <ScanText className="w-3.5 h-3.5" />
                              Scan Current Video Frame
                            </button>

                            <p className="text-[10.5px] text-emerald-400 pt-2 border-t border-white/[0.07] leading-snug">
                              {simOcrMsg}
                            </p>
                          </div>

                          {/* 6-Level CEFR Segmented Bar */}
                          <div className="bg-[#0D0F14] border border-white/[0.08] rounded-[14px] p-3 space-y-2">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-zinc-200">English Level</span>
                              <span
                                className="font-semibold font-mono-tabular"
                                style={{ color: preferences.translationColor }}
                              >
                                Level {cefrLevel}
                              </span>
                            </div>
                            <div className="grid grid-cols-6 gap-1 p-1 bg-[#07080B] border border-white/[0.07] rounded-[10px]">
                              {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as CefrLevel[]).map((lvl) => (
                                <button
                                  key={lvl}
                                  type="button"
                                  onClick={() => setManualCefrLevel(lvl)}
                                  className="py-1.5 text-[11px] font-semibold rounded-[7px] transition-colors cursor-pointer"
                                  style={{
                                    backgroundColor:
                                      cefrLevel === lvl
                                        ? preferences.translationColor
                                        : 'transparent',
                                    color: cefrLevel === lvl ? '#050608' : '#8E95A3',
                                  }}
                                >
                                  {lvl}
                                </button>
                              ))}
                            </div>
                          </div>
                        </>
                      )}

                      {popupTab === 'style' && (
                        <>
                          {/* Interactive 16:9 Placement Map */}
                          <div className="bg-[#0D0F14] border border-white/[0.08] rounded-[14px] p-3 space-y-2.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-zinc-200">
                                Hardsub Overlay Placement
                              </span>
                              <span
                                className="font-mono-tabular font-semibold"
                                style={{ color: preferences.translationColor }}
                              >
                                {simRibbonX}%, {simRibbonY}%
                              </span>
                            </div>

                            <div
                              onClick={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                const x = Math.max(
                                  10,
                                  Math.min(
                                    90,
                                    Math.round(((e.clientX - rect.left) / rect.width) * 100)
                                  )
                                );
                                const y = Math.max(
                                  8,
                                  Math.min(
                                    92,
                                    Math.round(((e.clientY - rect.top) / rect.height) * 100)
                                  )
                                );
                                setSimRibbonX(x);
                                setSimRibbonY(y);
                              }}
                              className="relative w-full aspect-video rounded-[11px] bg-[#07080B] border border-white/[0.08] overflow-hidden cursor-crosshair select-none"
                            >
                              <span className="absolute top-1.5 left-2 text-[9.5px] text-zinc-500 pointer-events-none">
                                Click anywhere to place
                              </span>
                              <div
                                className="absolute left-[6%] w-[88%] h-[22%] border border-dashed rounded-[5px] flex items-center justify-center text-[9px] pointer-events-none"
                                style={{
                                  top: `${simScanTop}%`,
                                  borderColor: `${preferences.translationColor}88`,
                                  backgroundColor: `${preferences.translationColor}14`,
                                  color: preferences.translationColor,
                                }}
                              >
                                OCR Scan Band
                              </div>
                              <div
                                className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-[6px] bg-black/95 border text-[10px] font-semibold text-white whitespace-nowrap pointer-events-none shadow-lg"
                                style={{
                                  left: `${simRibbonX}%`,
                                  top: `${simRibbonY}%`,
                                  borderColor: preferences.translationColor,
                                }}
                              >
                                potent{' '}
                                <span
                                  className="font-bengali"
                                  style={{ color: preferences.translationColor }}
                                >
                                  {openBracket}শক্তিশালী{closeBracket}
                                </span>
                              </div>
                            </div>

                            <div className="grid grid-cols-4 gap-1 p-1 bg-[#07080B] border border-white/[0.07] rounded-[9px]">
                              {[
                                { lbl: 'Top', x: 50, y: 14 },
                                { lbl: 'Above', x: 50, y: 62 },
                                { lbl: 'Bottom', x: 50, y: 86 },
                                { lbl: 'Corner', x: 82, y: 16 },
                              ].map((p) => {
                                const active =
                                  Math.abs(simRibbonX - p.x) <= 4 &&
                                  Math.abs(simRibbonY - p.y) <= 4;
                                return (
                                  <button
                                    key={p.lbl}
                                    type="button"
                                    onClick={() => {
                                      setSimRibbonX(p.x);
                                      setSimRibbonY(p.y);
                                    }}
                                    className="py-1 text-[10.5px] font-semibold rounded-[6px] transition-colors cursor-pointer"
                                    style={{
                                      backgroundColor: active
                                        ? preferences.translationColor
                                        : 'transparent',
                                      color: active ? '#050608' : '#8E95A3',
                                    }}
                                  >
                                    {p.lbl}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="space-y-1.5 pt-1">
                              <div className="flex justify-between text-[11px] text-zinc-300">
                                <span>OCR Scan Band Top</span>
                                <span
                                  className="font-mono-tabular font-semibold"
                                  style={{ color: preferences.translationColor }}
                                >
                                  {simScanTop}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min={5}
                                max={80}
                                value={simScanTop}
                                onChange={(e) => setSimScanTop(Number(e.target.value))}
                                className="w-full accent-amber-500 cursor-pointer"
                              />
                            </div>
                          </div>

                          {/* Color, Size & Brackets */}
                          <div className="bg-[#0D0F14] border border-white/[0.08] rounded-[14px] p-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              {['#F59E0B', '#FCD34D', '#34D399', '#38BDF8', '#FB7185', '#C084FC'].map(
                                (hex) => {
                                  const active =
                                    preferences.translationColor.toLowerCase() ===
                                    hex.toLowerCase();
                                  return (
                                    <button
                                      key={hex}
                                      type="button"
                                      onClick={() => updatePreferences({ translationColor: hex })}
                                      aria-label={`Color ${hex}`}
                                      className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                                        active
                                          ? 'ring-2 ring-white ring-offset-2 ring-offset-[#050608] scale-105'
                                          : ''
                                      }`}
                                      style={{ backgroundColor: hex }}
                                    />
                                  );
                                }
                              )}
                            </div>

                            <div className="grid grid-cols-3 gap-1 p-1 bg-[#07080B] border border-white/[0.07] rounded-[9px]">
                              {(
                                [
                                  { id: 'round', lbl: '( বাংলা )' },
                                  { id: 'square', lbl: '[ বাংলা ]' },
                                  { id: 'curly', lbl: '{ বাংলা }' },
                                ] as const
                              ).map((b) => (
                                <button
                                  key={b.id}
                                  type="button"
                                  onClick={() => updatePreferences({ bracketStyle: b.id })}
                                  className="py-1 text-[11px] font-bengali font-semibold rounded-[6px] transition-colors cursor-pointer"
                                  style={{
                                    backgroundColor:
                                      preferences.bracketStyle === b.id
                                        ? preferences.translationColor
                                        : 'transparent',
                                    color:
                                      preferences.bracketStyle === b.id ? '#050608' : '#8E95A3',
                                  }}
                                >
                                  {b.lbl}
                                </button>
                              ))}
                            </div>
                          </div>
                        </>
                      )}

                      {popupTab === 'vault' && (
                        <>
                          <div className="grid grid-cols-3 bg-[#0D0F14] border border-white/[0.08] rounded-[14px] divide-x divide-white/[0.08] text-center py-2.5">
                            <div>
                              <p className="text-base font-bold font-mono-tabular text-white">
                                {knownWordsList.length}
                              </p>
                              <p className="text-[10px] text-zinc-400">Known</p>
                            </div>
                            <div>
                              <p className="text-base font-bold font-mono-tabular text-white">
                                {Object.keys(customGlosses).length}
                              </p>
                              <p className="text-[10px] text-zinc-400">Learned</p>
                            </div>
                            <div>
                              <p className="text-base font-bold font-mono-tabular text-white">
                                {ignoredNames.length}
                              </p>
                              <p className="text-[10px] text-zinc-400">Blocked</p>
                            </div>
                          </div>

                          <div className="bg-[#0D0F14] border border-white/[0.08] rounded-[14px] p-3 space-y-2">
                            <p className="text-[11px] font-semibold text-zinc-200">
                              Blocked Character Names
                            </p>
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!popupIgnoreInput.trim()) return;
                                addIgnoredName(popupIgnoreInput);
                                setPopupIgnoreInput('');
                              }}
                              className="flex gap-1.5"
                            >
                              <input
                                type="text"
                                value={popupIgnoreInput}
                                onChange={(e) => setPopupIgnoreInput(e.target.value)}
                                placeholder="e.g. Liebe, Asta"
                                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#07080B] border border-white/15 rounded-lg text-white focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="px-3 py-1.5 text-[11px] font-semibold bg-[#141720] border border-white/15 rounded-lg text-white hover:border-amber-400 cursor-pointer"
                              >
                                Block
                              </button>
                            </form>
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {ignoredNames.length === 0 ? (
                                <span className="text-[10.5px] text-zinc-500">
                                  Proper nouns are already auto-skipped.
                                </span>
                              ) : (
                                ignoredNames.slice(0, 8).map((name) => (
                                  <span
                                    key={name}
                                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#141720] border border-white/[0.08] text-[10.5px] text-zinc-200"
                                  >
                                    {name}
                                    <button
                                      type="button"
                                      onClick={() => removeIgnoredName(name)}
                                      className="text-zinc-400 hover:text-rose-400 cursor-pointer"
                                      aria-label={`Unblock ${name}`}
                                    >
                                      ×
                                    </button>
                                  </span>
                                ))
                              )}
                            </div>
                          </div>

                          <div className="bg-[#0D0F14] border border-white/[0.08] rounded-[14px] px-3 py-2 divide-y divide-white/[0.06] text-[10.5px] text-zinc-400">
                            <div className="py-1.5 flex justify-between">
                              <span>Toggle SubGloss</span>
                              <span className="font-mono-tabular text-zinc-200">Alt + S</span>
                            </div>
                            <div className="py-1.5 flex justify-between">
                              <span>Toggle Hardsub OCR</span>
                              <span className="font-mono-tabular text-zinc-200">Alt + H</span>
                            </div>
                            <div className="py-1.5 flex justify-between">
                              <span>Move Overlay on Video</span>
                              <span className="font-mono-tabular text-zinc-200">Drag ⋮⋮</span>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-1 bg-gradient-to-br from-[#12151B] via-[#0B0C0E] to-[#17130C] p-6 sm:p-8 flex flex-col justify-between min-h-[300px]">
                  <div className="flex items-center justify-between gap-3 text-xs text-zinc-400">
                    <span className="font-medium text-zinc-200 truncate">{activeSim.title}</span>
                    <span className="font-mono-tabular shrink-0">
                      {preferences.autoActivate ? 'Alt+S · Active' : 'Paused'}
                    </span>
                  </div>

                  <div className="my-auto py-8 flex justify-center">
                    <div
                      className="px-5 py-3.5 rounded-lg text-center max-w-2xl leading-relaxed"
                      style={{
                        backgroundColor: `rgba(8, 9, 12, ${preferences.backdropOpacity / 100})`,
                        fontSize: `${Math.min(24, preferences.baseFontSize)}px`,
                      }}
                    >
                      <p className="text-white font-medium">
                        {simTokens.map((tok, i) => (
                          <span key={i}>
                            {tok.raw}
                            {preferences.autoActivate && tok.showTranslation && tok.gloss && (
                              <span
                                className="ml-1 font-bengali font-semibold"
                                style={{
                                  color: preferences.translationColor,
                                  fontSize: `${preferences.translationFontSize}px`,
                                }}
                              >
                                {openBracket}
                                {toSingleBanglaWord(tok.gloss.bangla)}
                                {closeBracket}
                              </span>
                            )}
                          </span>
                        ))}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-500 text-center">
                    Notice how character names like “Liebe” are skipped while real difficult words
                    show 1 Bangla word in your chosen color
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Install Guides for PC & Mobile Browsers */}
          <section className="bg-[#141619] border border-white/[0.08] rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  Install on PC Chrome/Edge or Android Mobile Browsers
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Standard Android Chrome blocks extensions — use Kiwi, Mises, or Firefox Android for
                  automatic background subtitles on mobile websites
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyExtensionsUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono-tabular text-zinc-200 bg-[#1C1F24] border border-white/10 rounded-lg hover:border-white/25 transition-colors self-start sm:self-auto cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    Copied chrome://extensions
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-zinc-400" />
                    Copy chrome://extensions
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-3 border-t border-white/[0.06] text-xs">
              <div className="space-y-1.5">
                <h4 className="text-sm font-semibold text-white">PC (Chrome, Edge, Brave)</h4>
                <p className="text-zinc-400 leading-relaxed">
                  Unzip <span className="font-mono-tabular text-zinc-300">subgloss-extension-v3.8.zip</span>{' '}
                  → open <span className="font-mono-tabular text-zinc-300">chrome://extensions</span>{' '}
                  → Remove old version → Load unpacked →{' '}
                  <strong className="text-zinc-200">refresh your anime/movie tab once</strong>.
                  Press <span className="font-mono-tabular text-zinc-200">Alt+H</span> or click Scan
                  Now in the popup for hardsubs.
                </p>
              </div>
              <div className="space-y-1.5">
                <h4 className="text-sm font-semibold text-white flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                  Android (Kiwi / Mises / Lemur)
                </h4>
                <p className="text-zinc-400 leading-relaxed">
                  Open Extensions inside Kiwi or Mises Browser → tap{' '}
                  <strong className="text-zinc-200">+(from .zip/.crx)</strong> → pick{' '}
                  <span className="font-mono-tabular text-zinc-300">subgloss-extension-v3.8.zip</span>{' '}
                  directly (no unzip needed). Refresh your video tab once and it runs automatically!
                </p>
              </div>
              <div className="space-y-1.5">
                <h4 className="text-sm font-semibold text-white">Firefox Android &amp; Safari iOS</h4>
                <p className="text-zinc-400 leading-relaxed">
                  Install <strong className="text-zinc-200">Violentmonkey</strong> or{' '}
                  <strong className="text-zinc-200">Tampermonkey</strong> add-on, then import{' '}
                  <span className="font-mono-tabular text-zinc-300">subgloss.user.js</span>. Runs
                  automatically on every video frame.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: 1-CLICK LOCAL SYNC & IGNORED NAMES */}
      {activeTab === 'sync' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Bidirectional App <-> Extension Local Sync */}
          <section className="lg:col-span-7 bg-[#141619] border border-white/[0.08] rounded-xl p-6 sm:p-8 space-y-5">
            <div className="space-y-2">
              <p className="text-xs text-amber-400 font-medium">
                Zero Cloud · Smart Union-Merge Local Disk Sync
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                Sync Known Words Between App &amp; Extension
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Both this offline app and the Extension v2.0 popup use the exact same{' '}
                <span className="font-mono-tabular text-zinc-200">subgloss-sync.json</span> file.
                Importing merges your known words, learned translations, ignored names, and level
                without ever erasing words mastered on the other device.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={exportLocalBackup}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors cursor-pointer"
              >
                <HardDriveDownload className="w-4 h-4" />
                Export Sync File (.json)
              </button>

              <label className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#1C1F24] border border-white/15 rounded-lg hover:border-amber-500/50 transition-colors cursor-pointer">
                <Upload className="w-4 h-4 text-amber-400" />
                Import &amp; Merge Sync File
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleSyncImportFile}
                  className="hidden"
                />
              </label>
            </div>

            {lastMergeMsg && (
              <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-4 py-3">
                {lastMergeMsg}
              </p>
            )}

            <div className="pt-4 border-t border-white/[0.06] grid grid-cols-3 gap-4 text-xs">
              <div>
                <p className="text-zinc-500">Known Words</p>
                <p className="font-mono-tabular text-lg font-semibold text-white mt-0.5">
                  {knownWordsList.length}
                </p>
              </div>
              <div>
                <p className="text-zinc-500">Saved Meanings</p>
                <p className="font-mono-tabular text-lg font-semibold text-white mt-0.5">
                  {Object.keys(customGlosses).length}
                </p>
              </div>
              <div>
                <p className="text-zinc-500">Ignored Names</p>
                <p className="font-mono-tabular text-lg font-semibold text-white mt-0.5">
                  {ignoredNames.length}
                </p>
              </div>
            </div>
          </section>

          {/* Character Name Ignore List */}
          <section className="lg:col-span-5 bg-[#141619] border border-white/[0.08] rounded-xl p-6 space-y-4">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                <ShieldOff className="w-4 h-4 text-amber-400" />
                Ignored Character &amp; Place Names
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Names are already filtered automatically, and you can also pin any specific anime or
                movie name here so it is never translated.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newIgnoreName.trim()) return;
                addIgnoredName(newIgnoreName);
                setNewIgnoreName('');
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={newIgnoreName}
                onChange={(e) => setNewIgnoreName(e.target.value)}
                placeholder="e.g. Liebe, Asta, Jinwoo"
                className="flex-1 min-h-[40px] px-3 py-2 text-xs bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors cursor-pointer"
              >
                Ignore
              </button>
            </form>

            {ignoredNames.length === 0 ? (
              <p className="text-xs text-zinc-500 py-3">
                No manual ignored names yet — automatic English-dictionary filtering is already active.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {ignoredNames.map((name) => (
                  <div key={name} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="text-zinc-200 capitalize font-medium">{name}</span>
                    <button
                      type="button"
                      onClick={() => removeIgnoredName(name)}
                      className="inline-flex items-center gap-1 text-zinc-500 hover:text-rose-300 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
