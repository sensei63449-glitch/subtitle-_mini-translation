import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Film,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ScanText,
  Sliders,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { DEMO_SCENES } from '../data/demoScenes';
import {
  CEFR_DESCRIPTIONS,
  CEFR_ORDER,
  DEFAULT_PREFERENCES,
  type AppView,
  type BracketStyle,
  type SensitivityMode,
  type SubtitleCue,
  type WordGloss,
} from '../types';
import {
  annotateSubtitleLine,
  formatTimecode,
  parseSubtitles,
  toSingleBanglaWord,
} from '../utils/subtitleParser';
import { HardsubVisionPanel } from './HardsubVisionPanel';
import { SubtitleOverlay } from './SubtitleOverlay';

interface WatchWorkspaceProps {
  onNavigate: (view: AppView) => void;
}

type InspectorTab = 'style' | 'transcript' | 'media';

const COLOR_SWATCHES = [
  { hex: '#F59E0B', name: 'Warm Amber' },
  { hex: '#FCD34D', name: 'Soft Gold' },
  { hex: '#34D399', name: 'Emerald Mint' },
  { hex: '#38BDF8', name: 'Cinema Sky' },
  { hex: '#FB7185', name: 'Coral Rose' },
  { hex: '#C084FC', name: 'Soft Violet' },
];

export function WatchWorkspace({ onNavigate }: WatchWorkspaceProps) {
  const {
    cefrLevel,
    preferences,
    trackedWords,
    customGlosses,
    ignoredNames,
    testsCompleted,
    updatePreferences,
    setManualCefrLevel,
    mergeCustomGlosses,
    showToast,
  } = useLearner();

  const [studioMode, setStudioMode] = useState<'softsub' | 'hardsub'>('softsub');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('style');
  const [activeSceneId, setActiveSceneId] = useState<string>(DEMO_SCENES[0].id);
  const [isCustomMedia, setIsCustomMedia] = useState(false);
  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);
  const [customVideoName, setCustomVideoName] = useState<string>('');
  const [customCues, setCustomCues] = useState<SubtitleCue[]>([]);
  const [pastedSubs, setPastedSubs] = useState('');
  const [analyzingSubs, setAnalyzingSubs] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});

  // Playback state
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(6.4); // Starts right on cue 2 with rich translations visible
  const [videoDuration, setVideoDuration] = useState(DEMO_SCENES[0].durationSec);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastFrameRef = useRef<number | null>(null);

  const activeScene = useMemo(
    () => DEMO_SCENES.find((s) => s.id === activeSceneId) || DEMO_SCENES[0],
    [activeSceneId]
  );

  const activeCues = isCustomMedia && customCues.length > 0 ? customCues : activeScene.cues;
  const duration = isCustomMedia
    ? videoDuration || Math.max(10, (activeCues[activeCues.length - 1]?.endSec || 30))
    : activeScene.durationSec;

  // Find current active cue
  const activeCueIndex = useMemo(() => {
    return activeCues.findIndex((c) => currentTime >= c.startSec && currentTime <= c.endSec);
  }, [activeCues, currentTime]);

  const activeCue = activeCueIndex >= 0 ? activeCues[activeCueIndex] : null;

  // Count how many words are being translated vs total words across active script
  const scriptStats = useMemo(() => {
    let totalWords = 0;
    let translatedWords = 0;
    for (const cue of activeCues) {
      const tokens = annotateSubtitleLine(
        cue.text,
        cefrLevel,
        trackedWords,
        customGlosses,
        preferences.sensitivity,
        ignoredNames
      );
      for (const tok of tokens) {
        if (tok.raw.trim()) {
          totalWords += 1;
          if (tok.showTranslation) translatedWords += 1;
        }
      }
    }
    return { totalWords, translatedWords };
  }, [activeCues, cefrLevel, trackedWords, customGlosses, preferences.sensitivity, ignoredNames]);

  // Smooth demo playback loop when not playing a real HTML5 video element
  useEffect(() => {
    if (isCustomMedia && customVideoUrl) return;
    if (!isPlaying) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;
    const tick = (now: number) => {
      if (lastFrameRef.current !== null) {
        const deltaSec = (now - lastFrameRef.current) / 1000;
        setCurrentTime((prev) => {
          const next = prev + deltaSec;
          return next >= duration ? 0 : next;
        });
      }
      lastFrameRef.current = now;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isCustomMedia, customVideoUrl, duration]);

  // Sync play/pause to native <video> if custom video is loaded
  useEffect(() => {
    if (!isCustomMedia || !customVideoUrl || !videoRef.current) return;
    if (isPlaying) {
      videoRef.current.play().catch(() => setIsPlaying(false));
    } else {
      videoRef.current.pause();
    }
  }, [isPlaying, isCustomMedia, customVideoUrl]);

  // Clean up object URL on unmount
  useEffect(() => {
    return () => {
      if (customVideoUrl) URL.revokeObjectURL(customVideoUrl);
    };
  }, [customVideoUrl]);

  const seekTo = (timeSec: number) => {
    const clamped = Math.min(duration, Math.max(0, timeSec));
    setCurrentTime(clamped);
    if (isCustomMedia && customVideoUrl && videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
  };

  const handleSelectScene = (sceneId: string) => {
    const scene = DEMO_SCENES.find((s) => s.id === sceneId);
    if (!scene) return;
    setIsCustomMedia(false);
    setActiveSceneId(sceneId);
    setVideoDuration(scene.durationSec);
    setCurrentTime(scene.cues[0]?.startSec || 0);
    setIsPlaying(true);
  };

  const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (customVideoUrl) URL.revokeObjectURL(customVideoUrl);
    const url = URL.createObjectURL(file);
    setCustomVideoUrl(url);
    setCustomVideoName(file.name);
    setIsCustomMedia(true);
    setCurrentTime(0);
    setIsPlaying(true);
    showToast(`Loaded video "${file.name}". Add an .srt or .vtt file to see Bangla glosses.`);
  };

  const runAiSubtitleAnalysis = async (cues: SubtitleCue[]) => {
    setAnalyzingSubs(true);
    setAnalyzeError(null);
    try {
      const res = await fetch('/api/analyze-subs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lines: cues.map((c) => c.text),
          userLevel: cefrLevel,
        }),
      });
      const data = (await res.json()) as { words?: WordGloss[]; error?: string };
      if (!res.ok) {
        setAnalyzeError(data.error || 'Could not run AI word detection; built-in lexicon is active.');
        return;
      }
      if (Array.isArray(data.words) && data.words.length > 0) {
        mergeCustomGlosses(data.words);
        showToast(`Detected ${data.words.length} contextual Bangla word meanings.`);
      }
    } catch {
      setAnalyzeError('Network error analyzing subtitles; built-in lexicon remains active.');
    } finally {
      setAnalyzingSubs(false);
    }
  };

  const handleSubtitleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseSubtitles(text);
    if (parsed.length === 0) {
      setAnalyzeError('No readable subtitle lines found in that file.');
      return;
    }
    setCustomCues(parsed);
    setIsCustomMedia(true);
    if (!customVideoUrl) {
      setCustomVideoName(file.name);
      setVideoDuration(Math.max(15, parsed[parsed.length - 1].endSec + 1));
    }
    setCurrentTime(parsed[0].startSec);
    setIsPlaying(true);
    showToast(`Loaded ${parsed.length} subtitle cues from ${file.name}.`);
    await runAiSubtitleAnalysis(parsed);
  };

  const handlePasteAnalyze = async () => {
    const parsed = parseSubtitles(pastedSubs);
    if (parsed.length === 0) {
      setAnalyzeError('Paste at least one line of English subtitles or SRT text.');
      return;
    }
    setCustomCues(parsed);
    setIsCustomMedia(true);
    if (!customVideoUrl) {
      setCustomVideoName('Custom Pasted Subtitles');
      setVideoDuration(Math.max(15, parsed[parsed.length - 1].endSec + 1));
    }
    setCurrentTime(parsed[0].startSec);
    setIsPlaying(true);
    await runAiSubtitleAnalysis(parsed);
  };

  const jumpCue = (delta: number) => {
    if (activeCues.length === 0) return;
    const baseIdx = activeCueIndex >= 0 ? activeCueIndex : 0;
    const nextIdx = Math.min(activeCues.length - 1, Math.max(0, baseIdx + delta));
    seekTo(activeCues[nextIdx].startSec + 0.05);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-6 lg:py-8">
      {/* Compact Workspace Heading Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {studioMode === 'hardsub'
              ? 'Offline Hardsub Vision'
              : isCustomMedia
                ? customVideoName || 'Custom Screening'
                : activeScene.title}
          </h1>
          <p className="text-sm text-zinc-400 mt-1 flex flex-wrap items-center gap-2">
            <span>Level {cefrLevel}</span>
            <span aria-hidden="true">·</span>
            {studioMode === 'hardsub' ? (
              <>
                <span>100% on-device OCR</span>
                <span aria-hidden="true">·</span>
                <span>Zero video obstruction</span>
              </>
            ) : (
              <>
                <span className="font-mono-tabular">
                  {scriptStats.translatedWords} of {scriptStats.totalWords} words translated
                </span>
                <span aria-hidden="true">·</span>
                <span>Tap any subtitle word for instant Bangla lookup</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          <div
            role="tablist"
            aria-label="Subtitle mode"
            className="inline-flex items-center gap-1 p-1 bg-[#141619] border border-white/[0.08] rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'softsub'}
              onClick={() => setStudioMode('softsub')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                studioMode === 'softsub'
                  ? 'bg-[#1C1F24] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Film className="w-3.5 h-3.5 text-amber-400" />
              Softsub Studio
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'hardsub'}
              onClick={() => setStudioMode('hardsub')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                studioMode === 'hardsub'
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ScanText className="w-3.5 h-3.5" />
              Hardsub Vision
            </button>
          </div>

          {testsCompleted === 0 && (
            <button
              type="button"
              onClick={() => onNavigate('test')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg hover:bg-amber-500/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              30-Word Level Test
            </button>
          )}
        </div>
      </div>

      {studioMode === 'hardsub' ? (
        <HardsubVisionPanel />
      ) : (
        /* Two-Zone Cinema Sandbox */
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] gap-6 items-start">
        {/* LEFT ZONE: Cinema Player Stage + Scene Switcher */}
        <div className="space-y-5 min-w-0">
          <div className="bg-[#141619] border border-white/[0.08] rounded-xl overflow-hidden">
            {/* 16:9 Cinema Frame */}
            <div className="relative aspect-video bg-black overflow-hidden select-none">
              {isCustomMedia && customVideoUrl ? (
                <video
                  ref={videoRef}
                  src={customVideoUrl}
                  className="w-full h-full object-contain bg-black"
                  onLoadedMetadata={(e) => setVideoDuration(e.currentTarget.duration || 60)}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onEnded={() => setIsPlaying(false)}
                  playsInline
                />
              ) : (
                <>
                  {!imgFailed[activeScene.id] ? (
                    <img
                      src={activeScene.backdropUrl}
                      alt={activeScene.title}
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed((prev) => ({ ...prev, [activeScene.id]: true }))}
                      className={`w-full h-full object-cover transition-transform duration-[12000ms] ease-linear ${
                        isPlaying ? 'scale-105' : 'scale-100'
                      }`}
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#161922] via-[#0F1115] to-[#1D160B] flex items-center justify-center">
                      <div className="text-center space-y-2">
                        <Film className="w-10 h-10 text-amber-500/60 mx-auto" />
                        <p className="font-display text-lg text-zinc-300">{activeScene.title}</p>
                      </div>
                    </div>
                  )}
                  {/* Measured Cinema Scrim for WCAG AA Subtitle Contrast */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15 pointer-events-none" />
                </>
              )}

              {/* Subtle Top Scene Metadata Inside Frame */}
              <div className="absolute top-4 left-4 right-4 flex items-center justify-between text-xs text-zinc-300/90 pointer-events-none">
                <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  {isCustomMedia ? 'Local Media' : activeScene.genre}
                </span>
                <span className="font-mono-tabular drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  Translating above {cefrLevel}
                </span>
              </div>

              {/* Live Selective Bangla Subtitle Overlay */}
              <div className="absolute inset-x-0 bottom-5 sm:bottom-7 z-20">
                <SubtitleOverlay
                  text={activeCue?.text || (activeCues[0]?.text ?? null)}
                  onPauseForInspect={() => setIsPlaying(false)}
                />
              </div>
            </div>

            {/* Cinema Transport Controls */}
            <div className="px-5 py-4 bg-[#141619] border-t border-white/[0.08] space-y-3">
              {/* Scrub Timeline with Cue Markers */}
              <div className="relative flex items-center">
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.1}
                  value={Math.min(duration, currentTime)}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  aria-label="Seek video timeline"
                  className="cinema-slider w-full cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 transition-colors cursor-pointer"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => jumpCue(-1)}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-zinc-300 hover:text-white bg-[#1C1F24] hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    title="Previous subtitle line"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev Line
                  </button>

                  <button
                    type="button"
                    onClick={() => jumpCue(1)}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-zinc-300 hover:text-white bg-[#1C1F24] hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    title="Next subtitle line"
                  >
                    Next Line
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-3 text-xs text-zinc-400 font-mono-tabular">
                  <span>
                    {formatTimecode(currentTime)} / {formatTimecode(duration)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Line {Math.max(1, activeCueIndex + 1)}/{activeCues.length}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Demo Cinema Reels Switcher */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-semibold text-zinc-200">
                Sample Cinema Scenes
              </h2>
              <span className="text-xs text-zinc-500">
                Switch scenes to preview selective Bangla translation
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {DEMO_SCENES.map((scene) => {
                const selected = !isCustomMedia && activeSceneId === scene.id;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => handleSelectScene(scene.id)}
                    className={`group text-left rounded-xl overflow-hidden border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#1C1F24] border-amber-500/60'
                        : 'bg-[#141619] border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    <div className="aspect-[16/9] bg-zinc-900 overflow-hidden relative">
                      {!imgFailed[scene.id] ? (
                        <img
                          src={scene.backdropUrl}
                          alt={scene.title}
                          referrerPolicy="no-referrer"
                          onError={() => setImgFailed((prev) => ({ ...prev, [scene.id]: true }))}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-zinc-800 to-zinc-950" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    </div>
                    <div className="p-3">
                      <p
                        className={`text-sm font-semibold truncate ${
                          selected ? 'text-amber-400' : 'text-zinc-100'
                        }`}
                      >
                        {scene.title}
                      </p>
                      <p className="text-xs text-zinc-500 mt-0.5 truncate">{scene.genre}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT ZONE: Studio Inspector Deck */}
        <aside className="bg-[#141619] border border-white/[0.08] rounded-xl overflow-hidden">
          {/* Segmented Deck Tabs */}
          <div className="p-2 border-b border-white/[0.08] grid grid-cols-3 gap-1 bg-[#101215]">
            <button
              type="button"
              onClick={() => setInspectorTab('style')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                inspectorTab === 'style'
                  ? 'bg-[#1C1F24] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              Style
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('transcript')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                inspectorTab === 'transcript'
                  ? 'bg-[#1C1F24] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Transcript
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('media')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                inspectorTab === 'media'
                  ? 'bg-[#1C1F24] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Load Media
            </button>
          </div>

          {/* TAB 1: Subtitle Appearance & Threshold Customizer */}
          {inspectorTab === 'style' && (
            <div className="p-5 space-y-6">
              {/* English Level Threshold */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-200">
                    Your English Level Threshold
                  </label>
                  <span className="text-xs text-amber-400 font-mono-tabular">{cefrLevel}</span>
                </div>
                <div className="grid grid-cols-6 gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.06]">
                  {CEFR_ORDER.map((lvl) => {
                    const active = cefrLevel === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setManualCefrLevel(lvl)}
                        className={`py-1.5 text-xs font-mono-tabular font-semibold rounded-md transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500 text-zinc-950'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  {CEFR_DESCRIPTIONS[cefrLevel].summary}
                </p>
              </div>

              {/* Translation Sensitivity */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-200">
                    Translation Sensitivity
                  </label>
                  <span className="text-xs text-zinc-400 capitalize">{preferences.sensitivity}</span>
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.06]">
                  {(
                    [
                      { id: 'fewer', label: 'Fewer Words' },
                      { id: 'balanced', label: 'Balanced' },
                      { id: 'more', label: 'More Words' },
                    ] as Array<{ id: SensitivityMode; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePreferences({ sensitivity: opt.id })}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        preferences.sensitivity === opt.id
                          ? 'bg-[#1C1F24] text-amber-400'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <hr className="border-white/[0.06]" />

              {/* Translation Color */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label htmlFor="custom-hex-color" className="text-xs font-semibold text-zinc-200">
                    Translation Color
                  </label>
                  <span className="text-xs text-zinc-400 font-mono-tabular uppercase">
                    {preferences.translationColor}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {COLOR_SWATCHES.map((swatch) => {
                      const isSelected =
                        preferences.translationColor.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => updatePreferences({ translationColor: swatch.hex })}
                          title={swatch.name}
                          aria-label={`Set translation color to ${swatch.name}`}
                          className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                            isSelected
                              ? 'ring-2 ring-white ring-offset-2 ring-offset-[#141619] scale-105'
                              : 'hover:scale-110'
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        />
                      );
                    })}
                  </div>

                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-zinc-300 bg-[#1C1F24] border border-white/10 rounded-lg hover:border-white/25 cursor-pointer">
                    <input
                      id="custom-hex-color"
                      type="color"
                      value={preferences.translationColor}
                      onChange={(e) => updatePreferences({ translationColor: e.target.value })}
                      className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                    />
                    Custom
                  </label>
                </div>
              </div>

              {/* Translation Font Size */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="trans-size-slider" className="text-xs font-semibold text-zinc-200">
                    Translation Font Size
                  </label>
                  <span className="text-xs text-zinc-300 font-mono-tabular">
                    {preferences.translationFontSize}px
                  </span>
                </div>
                <input
                  id="trans-size-slider"
                  type="range"
                  min={12}
                  max={28}
                  value={preferences.translationFontSize}
                  onChange={(e) =>
                    updatePreferences({ translationFontSize: Number(e.target.value) })
                  }
                  className="cinema-slider w-full cursor-pointer"
                />
              </div>

              {/* Base English Subtitle Size */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="base-size-slider" className="text-xs font-semibold text-zinc-200">
                    English Subtitle Size
                  </label>
                  <span className="text-xs text-zinc-300 font-mono-tabular">
                    {preferences.baseFontSize}px
                  </span>
                </div>
                <input
                  id="base-size-slider"
                  type="range"
                  min={14}
                  max={34}
                  value={preferences.baseFontSize}
                  onChange={(e) => updatePreferences({ baseFontSize: Number(e.target.value) })}
                  className="cinema-slider w-full cursor-pointer"
                />
              </div>

              {/* Bracket Style */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-200 block">Bracket Style</label>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.06]">
                  {(
                    [
                      { id: 'round', label: '( বাংলা )' },
                      { id: 'square', label: '[ বাংলা ]' },
                      { id: 'curly', label: '{ বাংলা }' },
                    ] as Array<{ id: BracketStyle; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePreferences({ bracketStyle: opt.id })}
                      className={`py-1.5 text-xs font-bengali font-medium rounded-md transition-colors cursor-pointer ${
                        preferences.bracketStyle === opt.id
                          ? 'bg-[#1C1F24] text-amber-400'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Backdrop Opacity */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="backdrop-slider" className="text-xs font-semibold text-zinc-200">
                    Subtitle Backdrop Opacity
                  </label>
                  <span className="text-xs text-zinc-300 font-mono-tabular">
                    {preferences.backdropOpacity}%
                  </span>
                </div>
                <input
                  id="backdrop-slider"
                  type="range"
                  min={0}
                  max={95}
                  value={preferences.backdropOpacity}
                  onChange={(e) => updatePreferences({ backdropOpacity: Number(e.target.value) })}
                  className="cinema-slider w-full cursor-pointer"
                />
              </div>

              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    updatePreferences(DEFAULT_PREFERENCES);
                    showToast('Reset subtitle styles to cinema defaults.');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('extension')}
                  className="text-xs font-medium text-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
                >
                  Export to Extension →
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: Interactive Synced Transcript */}
          {inspectorTab === 'transcript' && (
            <div className="max-h-[540px] overflow-y-auto divide-y divide-white/[0.06]">
              {activeCues.map((cue, idx) => {
                const isActive = idx === activeCueIndex;
                const tokens = annotateSubtitleLine(
                  cue.text,
                  cefrLevel,
                  trackedWords,
                  customGlosses,
                  preferences.sensitivity,
                  ignoredNames
                );
                const hardWords = tokens.filter((t) => t.showTranslation && t.gloss);
                return (
                  <button
                    key={cue.id}
                    type="button"
                    onClick={() => seekTo(cue.startSec + 0.05)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      isActive ? 'bg-amber-500/10' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-zinc-500 mb-1">
                      <span className={isActive ? 'text-amber-400 font-semibold' : ''}>
                        {formatTimecode(cue.startSec)}
                      </span>
                      <span>
                        {hardWords.length}{' '}
                        {hardWords.length === 1 ? 'hard word' : 'hard words'}
                      </span>
                    </div>
                    <p
                      className={`text-sm leading-relaxed ${
                        isActive ? 'text-white' : 'text-zinc-300'
                      }`}
                    >
                      {cue.text}
                    </p>
                    {hardWords.length > 0 && (
                      <p className="text-xs mt-1.5 font-bengali text-zinc-400 truncate">
                        {hardWords.map((t, i) => (
                          <span key={i}>
                            {i > 0 ? ' · ' : ''}
                            <span className="text-zinc-300">{t.gloss?.word}</span>{' '}
                            <span style={{ color: preferences.translationColor }}>
                              ({t.gloss ? toSingleBanglaWord(t.gloss.bangla) : ''})
                            </span>
                          </span>
                        ))}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* TAB 3: Load Local Video + SRT/VTT + AI Contextual Word Detection */}
          {inspectorTab === 'media' && (
            <div className="p-5 space-y-5">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-200 block">
                  1. Open Local PC Video
                </label>
                <label className="flex items-center justify-between gap-3 px-4 py-3 bg-[#0B0C0E] border border-dashed border-white/15 rounded-lg hover:border-amber-500/50 transition-colors cursor-pointer">
                  <div className="min-w-0">
                    <p className="text-sm text-zinc-200 truncate">
                      {customVideoUrl ? customVideoName : 'Choose MP4, WebM, or MKV video'}
                    </p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Plays locally in your browser — never uploaded
                    </p>
                  </div>
                  <Film className="w-4 h-4 text-amber-400 shrink-0" />
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleVideoFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-2">
                  <label className="text-xs font-semibold text-zinc-200 block">
                  2. Load Subtitle Track (.srt, .vtt, or .ass)
                </label>
                <label className="flex items-center justify-between gap-3 px-4 py-3 bg-[#0B0C0E] border border-dashed border-white/15 rounded-lg hover:border-amber-500/50 transition-colors cursor-pointer">
                  <div className="min-w-0">
                    <p className="text-sm text-zinc-200 truncate">
                      {customCues.length > 0
                        ? `${customCues.length} subtitle lines loaded`
                        : 'Select .srt, .vtt, or .ass subtitle file'}
                    </p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Works offline using your local Bangla dictionary
                    </p>
                  </div>
                  <Upload className="w-4 h-4 text-amber-400 shrink-0" />
                  <input
                    type="file"
                    accept=".srt,.vtt,.ass,.ssa,.txt"
                    onChange={handleSubtitleFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <label htmlFor="paste-subs" className="text-xs font-semibold text-zinc-200 block">
                  Or Paste Subtitle / Dialogue Lines
                </label>
                <textarea
                  id="paste-subs"
                  rows={5}
                  value={pastedSubs}
                  onChange={(e) => setPastedSubs(e.target.value)}
                  placeholder={
                    'Paste .srt cues or plain English lines, e.g.:\nThe expedition faced an unprecedented storm.\nTheir resilience proved truly formidable.'
                  }
                  className="w-full px-3 py-2.5 text-sm text-zinc-100 bg-[#0B0C0E] border border-white/10 rounded-lg focus:outline-none focus:border-amber-500 placeholder:text-zinc-600 resize-none"
                />
                <button
                  type="button"
                  disabled={analyzingSubs || !pastedSubs.trim()}
                  onClick={handlePasteAnalyze}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-zinc-950 bg-amber-500 rounded-lg hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {analyzingSubs ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Detecting Hard Words...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Load &amp; Detect Hard Words
                    </>
                  )}
                </button>
              </div>

              {analyzeError && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2.5 leading-relaxed">
                  {analyzeError}
                </p>
              )}
            </div>
          )}
        </aside>
        </div>
      )}
    </div>
  );
}
