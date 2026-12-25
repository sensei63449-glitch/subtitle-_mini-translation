import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  Crop,
  Eye,
  EyeOff,
  Film,
  GripVertical,
  Loader2,
  Monitor,
  Move,
  Pause,
  PictureInPicture2,
  Play,
  ScanText,
  Sliders,
  Square,
  UserX,
} from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import { getBrackets, type SubtitleCue } from '../types';
import {
  analyzeStripActivity,
  appendHardsubCue,
  captureAndPreprocessSubtitleBand,
  computeStripFingerprint,
  extractHardsubGlosses,
  findUnseenHardWords,
  loadSavedScanRegion,
  saveScanRegion,
  SCAN_REGION_PRESETS,
  scanHardsubCanvas,
  type HardsubDetectedWord,
  type OcrFilterPreset,
  type OcrWorkerProgress,
  type ScanRegion,
} from '../utils/hardsubOcr';
import { formatTimecode } from '../utils/subtitleParser';
import { SessionRecallPanel } from './SessionRecallPanel';

type HardsubSource = 'demo' | 'file' | 'screen';
type DisplayPlacement = 'below' | 'whisper';

interface DemoHardsubLine {
  startSec: number;
  endSec: number;
  line1: string;
  line2?: string;
  skyTop: string;
  skyBottom: string;
}

const DEMO_HARDSUB_LINES: DemoHardsubLine[] = [
  {
    startSec: 0,
    endSec: 4.8,
    line1: 'Asta stood at the precipice,',
    line2: 'facing a formidable ancient power.',
    skyTop: '#0F172A',
    skyBottom: '#1E293B',
  },
  {
    startSec: 4.8,
    endSec: 9.6,
    line1: 'Liebe warned that their relentless',
    line2: 'assault could prove catastrophic.',
    skyTop: '#1A1325',
    skyBottom: '#2B1B2E',
  },
  {
    startSec: 9.6,
    endSec: 14.4,
    line1: 'Their resilience was unprecedented,',
    line2: 'yet victory remained elusive.',
    skyTop: '#0C1A22',
    skyBottom: '#152C38',
  },
  {
    startSec: 14.4,
    endSec: 19.2,
    line1: 'It is just a normal training day',
    line2: 'before we head home for dinner.',
    skyTop: '#161B26',
    skyBottom: '#242B3D',
  },
];

const DEMO_DURATION = 19.2;

type DocumentPiPWindow = Window & {
  documentPictureInPicture?: {
    requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
  };
};

const OVERLAY_POS_STORAGE_KEY = 'subgloss_hardsub_overlay_pos_v1';

interface OverlayPos {
  x: number;
  y: number;
}

const OVERLAY_POS_PRESETS: Array<{ id: string; label: string; pos: OverlayPos }> = [
  { id: 'top', label: 'Top', pos: { x: 50, y: 12 } },
  { id: 'above', label: 'Above Subs', pos: { x: 50, y: 68 } },
  { id: 'bottom', label: 'Bottom', pos: { x: 50, y: 88 } },
  { id: 'top-left', label: 'Top-Left', pos: { x: 22, y: 14 } },
  { id: 'top-right', label: 'Top-Right', pos: { x: 78, y: 14 } },
];

function loadSavedOverlayPos(): OverlayPos {
  try {
    const raw = localStorage.getItem(OVERLAY_POS_STORAGE_KEY);
    if (!raw) return { x: 50, y: 68 };
    const p = JSON.parse(raw) as Partial<OverlayPos>;
    const x = Math.min(90, Math.max(10, Number(p.x ?? 50)));
    const y = Math.min(92, Math.max(8, Number(p.y ?? 68)));
    if (Number.isNaN(x) || Number.isNaN(y)) return { x: 50, y: 68 };
    return { x, y };
  } catch {
    return { x: 50, y: 68 };
  }
}

export function HardsubVisionPanel() {
  const {
    cefrLevel,
    preferences,
    trackedWords,
    customGlosses,
    ignoredNames,
    toggleWordStatus,
    addIgnoredName,
    mergeCustomGlosses,
    showToast,
  } = useLearner();

  // Source & playback state
  const [sourceMode, setSourceMode] = useState<HardsubSource>('demo');
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [localVideoName, setLocalVideoName] = useState('');
  const [screenStreamActive, setScreenStreamActive] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0.5);
  const [duration, setDuration] = useState(DEMO_DURATION);

  // Scanner & zero-intrusion UI state
  const [scannerEnabled, setScannerEnabled] = useState(false);
  const [displayPlacement, setDisplayPlacement] = useState<DisplayPlacement>('below');
  const [overlayPos, setOverlayPos] = useState<OverlayPos>(loadSavedOverlayPos);
  const [draggingOverlay, setDraggingOverlay] = useState(false);
  const [scanRegion, setScanRegion] = useState<ScanRegion>(loadSavedScanRegion);
  const [showRegionGuide, setShowRegionGuide] = useState(true);
  const [filterPreset, setFilterPreset] = useState<OcrFilterPreset>('anime-bright');
  const [showVisionPreview, setShowVisionPreview] = useState(false);

  // OCR status & output state
  const [workerProgress, setWorkerProgress] = useState<OcrWorkerProgress | null>(null);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [lastOcrText, setLastOcrText] = useState('');
  const [lastOcrConfidence, setLastOcrConfidence] = useState(0);
  const [lastElapsedMs, setLastElapsedMs] = useState(0);
  const [currentHardWords, setCurrentHardWords] = useState<HardsubDetectedWord[]>([]);
  const [selectedWordKey, setSelectedWordKey] = useState<string | null>(null);

  // Silent session collector (for 60s recall quiz + ASS/SRT ripper)
  const [sessionWords, setSessionWords] = useState<HardsubDetectedWord[]>([]);
  const [rippedCues, setRippedCues] = useState<SubtitleCue[]>([]);

  // Detachable Picture-in-Picture mini bar (or in-page pinned mini strip fallback)
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [pinnedMiniBar, setPinnedMiniBar] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const demoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const prevFingerprintRef = useRef<Uint8Array | null>(null);
  const ocrLockRef = useRef(false);
  const lookedUpUnseenRef = useRef<Set<string>>(new Set());
  const lastFrameTimeRef = useRef<number | null>(null);
  const sessionClockStartRef = useRef<number>(Date.now());

  const [openBracket, closeBracket] = getBrackets(preferences.bracketStyle);

  // Re-filter current OCR line immediately whenever learner marks a word Known, changes CEFR, or ignores a name
  const liveVisibleHardWords = useMemo(() => {
    if (lastOcrText) {
      return extractHardsubGlosses(
        lastOcrText,
        cefrLevel,
        trackedWords,
        customGlosses,
        preferences.sensitivity,
        ignoredNames
      );
    }
    return currentHardWords.filter(
      (w) =>
        trackedWords[w.word.toLowerCase()]?.status !== 'known' &&
        !ignoredNames.some((n) => n.toLowerCase() === w.word.toLowerCase())
    );
  }, [
    lastOcrText,
    currentHardWords,
    cefrLevel,
    trackedWords,
    customGlosses,
    preferences.sensitivity,
    ignoredNames,
  ]);

  // Persist scan region & overlay position changes
  useEffect(() => {
    saveScanRegion(scanRegion);
  }, [scanRegion]);

  useEffect(() => {
    try {
      localStorage.setItem(OVERLAY_POS_STORAGE_KEY, JSON.stringify(overlayPos));
    } catch {
      // Ignore storage quota errors
    }
  }, [overlayPos]);

  const handleOverlayDragStart = (e: React.PointerEvent<HTMLButtonElement>) => {
    const stage = stageRef.current;
    if (!stage) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    setDraggingOverlay(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors
    }

    const onMove = (me: PointerEvent) => {
      const nextX = Math.round(
        Math.min(90, Math.max(10, ((me.clientX - rect.left) / rect.width) * 100))
      );
      const nextY = Math.round(
        Math.min(92, Math.max(8, ((me.clientY - rect.top) / rect.height) * 100))
      );
      setOverlayPos({ x: nextX, y: nextY });
    };

    const onUp = () => {
      setDraggingOverlay(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Auto-hide the dashed scan box shortly after scanning starts so it never clutters the video
  useEffect(() => {
    if (!scannerEnabled || !isPlaying) return;
    const timer = window.setTimeout(() => setShowRegionGuide(false), 1200);
    return () => window.clearTimeout(timer);
  }, [scannerEnabled, isPlaying]);

  // Clean up object URLs, screen streams, and PiP window on unmount
  useEffect(() => {
    return () => {
      if (localVideoUrl) URL.revokeObjectURL(localVideoUrl);
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [localVideoUrl]);

  useEffect(() => {
    return () => {
      if (pipWindow && !pipWindow.closed) {
        pipWindow.close();
      }
    };
  }, [pipWindow]);

  // Demo Hardsub Anime Canvas renderer — actually burns crisp outlined English subtitles into pixels!
  useEffect(() => {
    if (sourceMode !== 'demo') return;

    let rafId = 0;
    const renderDemo = (now: number) => {
      let nextSec = currentTime;
      if (isPlaying) {
        if (lastFrameTimeRef.current !== null) {
          const delta = (now - lastFrameTimeRef.current) / 1000;
          setCurrentTime((prev) => {
            const updated = prev + delta;
            return updated >= DEMO_DURATION ? 0 : updated;
          });
        }
        lastFrameTimeRef.current = now;
      } else {
        lastFrameTimeRef.current = null;
      }

      const canvas = demoCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const activeLine =
            DEMO_HARDSUB_LINES.find((l) => nextSec >= l.startSec && nextSec < l.endSec) ||
            DEMO_HARDSUB_LINES[0];

          // Cinematic animated twilight anime backdrop
          const grad = ctx.createLinearGradient(0, 0, 0, h);
          grad.addColorStop(0, activeLine.skyTop);
          grad.addColorStop(1, activeLine.skyBottom);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);

          // Subtle drifting architectural silhouette & moon glow
          const drift = Math.sin(now / 1800) * 14;
          const moonGrad = ctx.createRadialGradient(
            w * 0.72 + drift,
            h * 0.28,
            10,
            w * 0.72 + drift,
            h * 0.28,
            190
          );
          moonGrad.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
          moonGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = moonGrad;
          ctx.fillRect(0, 0, w, h);

          // Distant skyline silhouettes
          ctx.fillStyle = 'rgba(7, 9, 14, 0.72)';
          ctx.beginPath();
          ctx.moveTo(0, h);
          ctx.lineTo(0, h * 0.66);
          ctx.lineTo(w * 0.14, h * 0.54);
          ctx.lineTo(w * 0.28, h * 0.63);
          ctx.lineTo(w * 0.45, h * 0.46);
          ctx.lineTo(w * 0.62, h * 0.61);
          ctx.lineTo(w * 0.8, h * 0.51);
          ctx.lineTo(w, h * 0.64);
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.fill();

          // Burned-in Hardcoded Anime Subtitle Pixels (white text + thick black outline)
          ctx.font = '700 40px "Plus Jakarta Sans", Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';
          ctx.lineWidth = 8;
          ctx.strokeStyle = '#050608';
          ctx.fillStyle = '#FFFFFF';

          const y1 = activeLine.line2 ? h * 0.815 : h * 0.86;
          ctx.strokeText(activeLine.line1, w / 2, y1);
          ctx.fillText(activeLine.line1, w / 2, y1);

          if (activeLine.line2) {
            const y2 = h * 0.895;
            ctx.strokeText(activeLine.line2, w / 2, y2);
            ctx.fillText(activeLine.line2, w / 2, y2);
          }
        }
      }

      if (isPlaying) {
        rafId = requestAnimationFrame(renderDemo);
      }
    };

    rafId = requestAnimationFrame(renderDemo);
    return () => cancelAnimationFrame(rafId);
  }, [sourceMode, isPlaying, currentTime]);

  // Sync play/pause to native <video> element for local file mode
  useEffect(() => {
    if (sourceMode !== 'file' || !videoRef.current) return;
    if (isPlaying) {
      videoRef.current.play().catch(() => setIsPlaying(false));
    } else {
      videoRef.current.pause();
    }
  }, [sourceMode, isPlaying]);

  const stopScreenCapture = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScreenStreamActive(false);
    setScannerEnabled(false);
  }, []);

  const startScreenCapture = async () => {
    setScreenError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setScreenError(
        'Window/Tab capture is available in desktop Chrome, Edge, or Brave. On phones, open a local video file directly below.'
      );
      return;
    }
    try {
      stopScreenCapture();
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 15, max: 30 } },
        audio: false,
      });
      screenStreamRef.current = stream;
      setSourceMode('screen');
      setScreenStreamActive(true);
      setIsPlaying(true);
      sessionClockStartRef.current = Date.now();
      prevFingerprintRef.current = null;

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopScreenCapture();
      });

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);

      setScannerEnabled(true);
      showToast('Live window capture active — click Pop Out Mini Bar to float glosses over VLC or anime tabs.');
    } catch {
      setScreenError('Screen capture was cancelled. Pick any VLC window or anime tab to start.');
    }
  };

  const handleLocalVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopScreenCapture();
    if (localVideoUrl) URL.revokeObjectURL(localVideoUrl);
    const url = URL.createObjectURL(file);
    setLocalVideoUrl(url);
    setLocalVideoName(file.name);
    setSourceMode('file');
    setCurrentTime(0);
    setIsPlaying(true);
    prevFingerprintRef.current = null;
    setScannerEnabled(true);
    showToast(`Loaded "${file.name}" — offline Hardsub Vision is scanning locally.`);
  };

  // Core frame scanner (used by both the 550ms live loop and 1-click Snap Frame)
  const runSingleFrameScan = useCallback(
    async (force: boolean) => {
      if (ocrLockRef.current) return;

      const sourceEl =
        sourceMode === 'demo' ? demoCanvasRef.current : videoRef.current;
      if (!sourceEl) return;

      if (!workCanvasRef.current) {
        workCanvasRef.current = document.createElement('canvas');
      }

      const dims = captureAndPreprocessSubtitleBand(
        sourceEl,
        scanRegion,
        filterPreset,
        workCanvasRef.current
      );
      if (!dims) return;

      // Update optional inspector preview thumbnail
      if (showVisionPreview && previewCanvasRef.current) {
        const pCtx = previewCanvasRef.current.getContext('2d');
        if (pCtx) {
          previewCanvasRef.current.width = dims.width;
          previewCanvasRef.current.height = dims.height;
          pCtx.drawImage(workCanvasRef.current, 0, 0);
        }
      }

      const fp = computeStripFingerprint(workCanvasRef.current);
      const { diffRatio, inkRatio } = analyzeStripActivity(
        fp,
        prevFingerprintRef.current
      );

      // Gatekeeper: skip OCR if frame hasn't changed meaningfully (0% CPU between lines!)
      if (!force && diffRatio < 0.032) {
        return;
      }

      prevFingerprintRef.current = fp;

      // If almost blank white (no subtitle ink in region), clear strip silently with zero OCR work
      if (!force && inkRatio < 0.008) {
        setLastOcrText('');
        setCurrentHardWords([]);
        return;
      }

      ocrLockRef.current = true;
      setOcrBusy(true);
      try {
        const result = await scanHardsubCanvas(workCanvasRef.current, {
          userLevel: cefrLevel,
          trackedWords,
          customGlosses,
          sensitivity: preferences.sensitivity,
          ignoredNames,
          onWorkerProgress: (p) => {
            setWorkerProgress(p.progress >= 100 ? null : p);
          },
        });

        setWorkerProgress(null);
        setLastOcrText(result.cleanText);
        setLastOcrConfidence(result.confidence);
        setLastElapsedMs(result.elapsedMs);
        setCurrentHardWords(result.hardWords);

        // Silently collect timestamped cues & unique hard words for post-episode recall & ripper
        if (result.cleanText.length >= 5 && result.confidence >= 35) {
          const tsSec =
            sourceMode === 'screen'
              ? (Date.now() - sessionClockStartRef.current) / 1000
              : sourceMode === 'file' && videoRef.current
                ? videoRef.current.currentTime
                : currentTime;

          setRippedCues((prev) => appendHardsubCue(prev, result.cleanText, tsSec));
        }

        if (result.hardWords.length > 0) {
          setSessionWords((prev) => {
            const existing = new Set(prev.map((w) => w.word.toLowerCase()));
            const added = result.hardWords.filter(
              (w) => !existing.has(w.word.toLowerCase())
            );
            return added.length > 0 ? [...added, ...prev] : prev;
          });
        }
        // Auto-translate any unseen difficult OCR words via /api/translate-words and cache locally
        if (result.cleanText.length >= 4 && result.confidence >= 28) {
          const unseen = findUnseenHardWords(
            result.cleanText,
            cefrLevel,
            trackedWords,
            customGlosses,
            preferences.sensitivity,
            ignoredNames
          ).filter((w) => !lookedUpUnseenRef.current.has(w));
          if (unseen.length > 0) {
            unseen.forEach((w) => lookedUpUnseenRef.current.add(w));
            void fetch('/api/translate-words', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ words: unseen }),
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((payload: { words?: Array<{ word: string; bangla: string; cefr: 'B2' }> } | null) => {
                if (payload?.words && payload.words.length > 0) {
                  mergeCustomGlosses(payload.words);
                }
              })
              .catch(() => {});
          }
        }
      } catch {
        // Non-fatal OCR frame error — skip silently so video playback is never disrupted
      } finally {
        ocrLockRef.current = false;
        setOcrBusy(false);
      }
    },
    [
      sourceMode,
      scanRegion,
      filterPreset,
      showVisionPreview,
      cefrLevel,
      trackedWords,
      customGlosses,
      preferences.sensitivity,
      ignoredNames,
      currentTime,
    ]
  );

  // Live 550ms gated scan loop
  useEffect(() => {
    if (!scannerEnabled) return;
    // Run an immediate scan on activation
    void runSingleFrameScan(true);
    const id = window.setInterval(() => {
      void runSingleFrameScan(false);
    }, 550);
    return () => window.clearInterval(id);
  }, [scannerEnabled, runSingleFrameScan]);

  // Detachable Always-on-Top Mini Gloss Bar (Document Picture-in-Picture with safe in-page fallback)
  const toggleFloatingMiniBar = async () => {
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
      setPipWindow(null);
      return;
    }

    const docPiP = (window as DocumentPiPWindow).documentPictureInPicture;
    if (docPiP?.requestWindow) {
      try {
        const win = await docPiP.requestWindow({ width: 480, height: 112 });
        win.document.title = 'SubGloss — Mini Gloss Bar';
        const style = win.document.createElement('style');
        style.textContent = `
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            background: #0B0C0E;
            color: #F3F4F6;
            font-family: "Plus Jakarta Sans", "Noto Sans Bengali", system-ui, sans-serif;
            padding: 12px 14px;
            display: flex;
            flex-direction: column;
            justify-content: center;
            min-height: 100vh;
            overflow: hidden;
          }
          .sg-pip-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
          .sg-pip-chip {
            display: inline-flex; align-items: center; gap: 6px;
            background: #141619; border: 1px solid rgba(255,255,255,0.12);
            border-radius: 8px; padding: 5px 10px; font-size: 14px;
          }
          .sg-pip-en { font-weight: 600; color: #FFFFFF; }
          .sg-pip-bn { font-weight: 600; }
          .sg-pip-btn {
            background: rgba(52,211,153,0.14); color: #6EE7B7; border: 0;
            border-radius: 5px; padding: 2px 6px; font-size: 11px; cursor: pointer;
          }
          .sg-pip-btn:hover { background: rgba(52,211,153,0.26); }
          .sg-pip-ignore {
            background: transparent; color: #9CA3AF; border: 0;
            font-size: 11px; cursor: pointer; padding: 2px 4px;
          }
          .sg-pip-ignore:hover { color: #F87171; }
          .sg-pip-quiet { font-size: 12px; color: #71717A; }
        `;
        win.document.head.appendChild(style);
        win.addEventListener('pagehide', () => setPipWindow(null));
        setPipWindow(win);
        setPinnedMiniBar(false);
        return;
      } catch {
        // Fall through to compact pinned bar if blocked inside sandboxed iframe
      }
    }

    setPinnedMiniBar((p) => !p);
    showToast(
      pinnedMiniBar
        ? 'Closed pinned mini bar.'
        : 'Pinned compact gloss bar at bottom-right (open SubGloss directly in Chrome/Edge for OS always-on-top Picture-in-Picture).'
    );
  };

  const handleMarkKnown = (w: HardsubDetectedWord) => {
    toggleWordStatus(w.word, w.bangla, w.cefr, 'known', 'subtitle');
    setSelectedWordKey(null);
  };

  const handleIgnoreName = (w: HardsubDetectedWord) => {
    addIgnoredName(w.word);
    setSelectedWordKey(null);
  };

  const renderGlossTokens = (compact = false) => {
    if (liveVisibleHardWords.length === 0) {
      return (
        <p className="text-xs text-zinc-500">
          {scannerEnabled
            ? 'No hard words on this line — staying out of your way.'
            : 'Start Offline Hardsub Scanner or click Snap Frame to read burned-in subtitles.'}
        </p>
      );
    }

    return (
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        {liveVisibleHardWords.map((item) => {
          const isOpen = selectedWordKey === item.word;
          return (
            <div key={item.word} className="relative inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedWordKey(isOpen ? null : item.word)}
                className={`inline-flex items-baseline gap-1.5 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  isOpen
                    ? 'bg-[#1C1F24] border border-amber-500/50'
                    : 'hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <span
                  className={`font-medium text-white ${compact ? 'text-sm' : 'text-[15px]'}`}
                >
                  {item.word}
                </span>
                <span
                  className={`font-bengali font-semibold ${compact ? 'text-sm' : 'text-[15px]'}`}
                  style={{ color: preferences.translationColor }}
                >
                  {openBracket}
                  {item.bangla}
                  {closeBracket}
                </span>
              </button>

              {isOpen && (
                <div className="inline-flex items-center gap-1 pl-1">
                  <button
                    type="button"
                    onClick={() => handleMarkKnown(item)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                    Known
                  </button>
                  <button
                    type="button"
                    onClick={() => handleIgnoreName(item)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-zinc-300 bg-white/[0.06] hover:bg-rose-500/20 hover:text-rose-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <UserX className="w-3 h-3" />
                    Name
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] gap-6 items-start">
        {/* LEFT ZONE: Zero-Intrusion Cinema Frame + Below-Frame Gloss Strip */}
        <div className="space-y-5 min-w-0">
          <div className="bg-[#141619] border border-white/[0.08] rounded-xl overflow-hidden">
            {/* 16:9 Video Stage */}
            <div ref={stageRef} className="relative aspect-video bg-black overflow-hidden select-none">
              {sourceMode === 'demo' ? (
                <canvas
                  ref={demoCanvasRef}
                  width={1280}
                  height={720}
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <video
                  ref={videoRef}
                  src={sourceMode === 'file' ? localVideoUrl || undefined : undefined}
                  className="w-full h-full object-contain bg-black"
                  onLoadedMetadata={(e) => {
                    if (sourceMode === 'file') {
                      setDuration(e.currentTarget.duration || 60);
                    }
                  }}
                  onTimeUpdate={(e) => {
                    if (sourceMode === 'file') {
                      setCurrentTime(e.currentTarget.currentTime);
                    }
                  }}
                  onEnded={() => setIsPlaying(false)}
                  playsInline
                  muted={sourceMode === 'screen'}
                />
              )}

              {/* Auto-Hiding Scan Region Box (disappears cleanly during playback so it never clutters the video) */}
              {showRegionGuide && (
                <div
                  className="absolute border border-dashed border-amber-400/80 bg-amber-500/[0.06] pointer-events-none transition-opacity duration-200"
                  style={{
                    top: `${scanRegion.top * 100}%`,
                    left: `${scanRegion.left * 100}%`,
                    width: `${scanRegion.width * 100}%`,
                    height: `${scanRegion.height * 100}%`,
                  }}
                >
                  <span className="absolute -top-5 left-0 text-[10px] font-mono-tabular text-amber-300 bg-black/80 px-1.5 py-0.5 rounded">
                    Hardsub Scan Zone (auto-hides)
                  </span>
                </div>
              )}

              {/* Draggable & Shiftable Overlay Mode (positionable anywhere on video!) */}
              {displayPlacement === 'whisper' && (
                <div
                  className="absolute z-20 max-w-[92%] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{
                    left: `${overlayPos.x}%`,
                    top: `${overlayPos.y}%`,
                  }}
                >
                  <div
                    className={`pointer-events-auto inline-flex items-center gap-1.5 bg-[#0B0C0E]/86 backdrop-blur-md border rounded-lg px-2.5 py-1.5 shadow-xl ${
                      draggingOverlay ? 'border-amber-400' : 'border-white/15'
                    }`}
                  >
                    <button
                      type="button"
                      onPointerDown={handleOverlayDragStart}
                      title="Drag to shift translation position"
                      aria-label="Drag to shift translation position"
                      className="p-1 text-zinc-400 hover:text-amber-400 cursor-grab active:cursor-grabbing touch-none shrink-0"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </button>
                    {liveVisibleHardWords.length > 0 ? (
                      renderGlossTokens(true)
                    ) : (
                      <span className="text-xs text-zinc-300 pr-1.5 whitespace-nowrap">
                        Drag handle to place ·{' '}
                        <span
                          className="font-bengali font-semibold"
                          style={{ color: preferences.translationColor }}
                        >
                          {openBracket}অনুবাদ{closeBracket}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* First-time offline OCR model download progress (only shown once during init) */}
              {workerProgress && (
                <div className="absolute top-3 right-3 z-20 bg-[#0B0C0E]/90 border border-white/15 rounded-lg px-3 py-1.5 text-xs text-zinc-200 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  <span className="font-mono-tabular">
                    Offline OCR setup {workerProgress.progress}%
                  </span>
                </div>
              )}
            </div>

            {/* BELOW-FRAME CINEMA GLOSS STRIP (Default — 0% overlap over your video!) */}
            {displayPlacement === 'below' && (
              <div className="px-5 py-3.5 bg-[#0E1013] border-t border-white/[0.08] min-h-[58px] flex items-center justify-center">
                {renderGlossTokens(false)}
              </div>
            )}

            {/* Transport & Scanner Action Bar */}
            <div className="px-5 py-4 bg-[#141619] border-t border-white/[0.08] space-y-3">
              {sourceMode !== 'screen' && (
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.1}
                  value={Math.min(duration, currentTime)}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setCurrentTime(next);
                    if (sourceMode === 'file' && videoRef.current) {
                      videoRef.current.currentTime = next;
                    }
                    prevFingerprintRef.current = null;
                  }}
                  aria-label="Seek video timeline"
                  className="cinema-slider w-full cursor-pointer"
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {sourceMode !== 'screen' ? (
                    <button
                      type="button"
                      onClick={() => setIsPlaying((p) => !p)}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 transition-colors cursor-pointer"
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                    >
                      {isPlaying ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4 ml-0.5" />
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopScreenCapture}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-200 bg-rose-500/15 border border-rose-500/30 hover:bg-rose-500/25 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" />
                      Stop Window Capture
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      prevFingerprintRef.current = null;
                      setScannerEnabled((s) => !s);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      scannerEnabled
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                        : 'bg-[#1C1F24] text-white border border-white/15 hover:border-amber-500/50'
                    }`}
                  >
                    <ScanText className="w-3.5 h-3.5" />
                    {scannerEnabled ? 'Pause Live OCR' : 'Start Live OCR'}
                  </button>

                  <button
                    type="button"
                    disabled={ocrBusy}
                    onClick={() => void runSingleFrameScan(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-200 bg-[#1C1F24] border border-white/10 hover:border-white/25 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
                    title="Scan just the current paused frame (0% background CPU)"
                  >
                    {ocrBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                    ) : (
                      <Camera className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    Snap Frame
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleFloatingMiniBar()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-200 bg-[#1C1F24] border border-white/10 hover:border-amber-500/50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    title="Detach a tiny always-on-top gloss bar over VLC or anime browser tabs"
                  >
                    <PictureInPicture2 className="w-3.5 h-3.5 text-amber-400" />
                    {pipWindow && !pipWindow.closed ? 'Close Mini Bar' : 'Pop Out Mini Bar'}
                  </button>
                </div>

                <div className="text-xs text-zinc-400 font-mono-tabular flex items-center gap-2">
                  {sourceMode !== 'screen' && (
                    <>
                      <span>
                        {formatTimecode(currentTime)} / {formatTimecode(duration)}
                      </span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>100% Offline OCR</span>
                  {lastElapsedMs > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{lastElapsedMs}ms</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Silent Session Shelf: 60s Episode Recall Quiz + Export Ripped .ASS / .SRT */}
          <SessionRecallPanel
            sessionWords={sessionWords}
            rippedCues={rippedCues}
            onClearSession={() => {
              setSessionWords([]);
              setRippedCues([]);
              showToast('Cleared episode hardsub shelf.');
            }}
          />
        </div>

        {/* RIGHT ZONE: Hardsub Source & Scan Zone Controls */}
        <aside className="bg-[#141619] border border-white/[0.08] rounded-xl p-5 space-y-6">
          {/* Step 1: Choose Video Source */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold text-zinc-200">1. Choose Hardsub Source</h2>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={startScreenCapture}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-left rounded-lg border transition-colors cursor-pointer ${
                  sourceMode === 'screen' && screenStreamActive
                    ? 'bg-amber-500/10 border-amber-500/50 text-white'
                    : 'bg-[#0B0C0E] border-white/10 hover:border-amber-500/40 text-zinc-200'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">Scan VLC or Anime Browser Tab</p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Reads burned-in subs from any open window locally
                  </p>
                </div>
                <Monitor className="w-4 h-4 text-amber-400 shrink-0" />
              </button>

              <label
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                  sourceMode === 'file' && localVideoUrl
                    ? 'bg-amber-500/10 border-amber-500/50 text-white'
                    : 'bg-[#0B0C0E] border-white/10 hover:border-amber-500/40 text-zinc-200'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">
                    {sourceMode === 'file' && localVideoName
                      ? localVideoName
                      : 'Open Hardsubbed Video File'}
                  </p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    MP4, WebM, or MKV on PC or mobile — zero upload
                  </p>
                </div>
                <Film className="w-4 h-4 text-amber-400 shrink-0" />
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleLocalVideoUpload}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  stopScreenCapture();
                  setSourceMode('demo');
                  setDuration(DEMO_DURATION);
                  setCurrentTime(0.5);
                  setIsPlaying(true);
                  prevFingerprintRef.current = null;
                }}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-left rounded-lg border transition-colors cursor-pointer ${
                  sourceMode === 'demo'
                    ? 'bg-[#1C1F24] border-white/25 text-white'
                    : 'bg-[#0B0C0E] border-white/10 hover:border-white/20 text-zinc-300'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">Interactive Demo Hardsub Scene</p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Test live pixel OCR with real burned-in anime subtitles
                  </p>
                </div>
                <ScanText className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>
            </div>

            {screenError && (
              <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2 leading-relaxed">
                {screenError}
              </p>
            )}
          </div>

          <hr className="border-white/[0.06]" />

          {/* Step 2: Zero-Intrusion Placement & Shift Controls */}
          <div className="space-y-3">
            <label className="text-xs font-semibold text-zinc-200 block">
              2. Translation Position (Shiftable)
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setDisplayPlacement('below')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  displayPlacement === 'below'
                    ? 'bg-[#1C1F24] text-amber-400'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Below Video (0% Cover)
              </button>
              <button
                type="button"
                onClick={() => setDisplayPlacement('whisper')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  displayPlacement === 'whisper'
                    ? 'bg-[#1C1F24] text-amber-400'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Shiftable On-Video
              </button>
            </div>

            {displayPlacement === 'whisper' && (
              <div className="p-3 bg-[#0B0C0E] border border-white/[0.06] rounded-lg space-y-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-300 font-medium inline-flex items-center gap-1.5">
                    <Move className="w-3.5 h-3.5 text-amber-400" />
                    Drag handle on video or pick preset
                  </span>
                  <span className="font-mono-tabular text-amber-400">
                    {overlayPos.x}%, {overlayPos.y}%
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-1">
                  {OVERLAY_POS_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setOverlayPos(preset.pos)}
                      className={`py-1.5 px-1 text-[10px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        overlayPos.x === preset.pos.x && overlayPos.y === preset.pos.y
                          ? 'bg-amber-500 text-zinc-950 font-semibold'
                          : 'bg-[#141619] text-zinc-300 hover:text-white border border-white/[0.06]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="overlay-y-slider" className="text-zinc-400">
                      Vertical Shift (↑ / ↓)
                    </label>
                    <span className="font-mono-tabular text-zinc-300">{overlayPos.y}%</span>
                  </div>
                  <input
                    id="overlay-y-slider"
                    type="range"
                    min={8}
                    max={92}
                    value={overlayPos.y}
                    onChange={(e) =>
                      setOverlayPos((prev) => ({ ...prev, y: Number(e.target.value) }))
                    }
                    className="cinema-slider w-full cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="overlay-x-slider" className="text-zinc-400">
                      Horizontal Shift (← / →)
                    </label>
                    <span className="font-mono-tabular text-zinc-300">{overlayPos.x}%</span>
                  </div>
                  <input
                    id="overlay-x-slider"
                    type="range"
                    min={10}
                    max={90}
                    value={overlayPos.x}
                    onChange={(e) =>
                      setOverlayPos((prev) => ({ ...prev, x: Number(e.target.value) }))
                    }
                    className="cinema-slider w-full cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>

          <hr className="border-white/[0.06]" />

          {/* Step 3: Subtitle Scan Zone & Font Filter */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5">
                <Crop className="w-3.5 h-3.5 text-amber-400" />
                3. Subtitle Scan Zone
              </span>
              <button
                type="button"
                onClick={() => setShowRegionGuide((g) => !g)}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                {showRegionGuide ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" /> Hide Box
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" /> Show Box
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.06]">
              {(Object.keys(SCAN_REGION_PRESETS) as Array<keyof typeof SCAN_REGION_PRESETS>).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setScanRegion(SCAN_REGION_PRESETS[key].region);
                      setShowRegionGuide(true);
                      prevFingerprintRef.current = null;
                    }}
                    className="py-1.5 px-1 text-[11px] font-medium text-zinc-300 hover:text-white hover:bg-[#1C1F24] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {SCAN_REGION_PRESETS[key].label}
                  </button>
                )
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="scan-top-slider" className="text-zinc-400">
                  Vertical Position
                </label>
                <span className="font-mono-tabular text-zinc-300">
                  {Math.round(scanRegion.top * 100)}%
                </span>
              </div>
              <input
                id="scan-top-slider"
                type="range"
                min={0}
                max={82}
                value={Math.round(scanRegion.top * 100)}
                onChange={(e) => {
                  const top = Number(e.target.value) / 100;
                  setScanRegion((prev) => ({
                    ...prev,
                    top,
                    height: Math.min(prev.height, Math.max(0.12, 1 - top)),
                  }));
                  setShowRegionGuide(true);
                  prevFingerprintRef.current = null;
                }}
                className="cinema-slider w-full cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="scan-height-slider" className="text-zinc-400">
                  Band Height
                </label>
                <span className="font-mono-tabular text-zinc-300">
                  {Math.round(scanRegion.height * 100)}%
                </span>
              </div>
              <input
                id="scan-height-slider"
                type="range"
                min={12}
                max={36}
                value={Math.round(scanRegion.height * 100)}
                onChange={(e) => {
                  const height = Number(e.target.value) / 100;
                  setScanRegion((prev) => ({
                    ...prev,
                    height: Math.min(height, 1 - prev.top),
                  }));
                  setShowRegionGuide(true);
                  prevFingerprintRef.current = null;
                }}
                className="cinema-slider w-full cursor-pointer"
              />
            </div>

            {/* Font Contrast Filter Preset */}
            <div className="space-y-2 pt-1">
              <label className="text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                Subtitle Contrast Filter
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.06]">
                {(
                  [
                    { id: 'anime-bright', label: 'Anime Outline' },
                    { id: 'high-contrast', label: 'Cinema Soft' },
                    { id: 'raw', label: 'Raw Signs' },
                  ] as Array<{ id: OcrFilterPreset; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setFilterPreset(opt.id);
                      prevFingerprintRef.current = null;
                    }}
                    className={`py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      filterPreset === opt.id
                        ? 'bg-[#1C1F24] text-amber-400'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Last Read Line + Optional OCR Crop Preview */}
            <div className="pt-2 border-t border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">
                  Last Read Line{' '}
                  {lastOcrConfidence > 0 && (
                    <span className="font-mono-tabular text-zinc-500">
                      ({lastOcrConfidence}% conf)
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setShowVisionPreview((v) => !v)}
                  className="text-[11px] text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  {showVisionPreview ? 'Hide OCR Crop' : 'Inspect OCR Crop'}
                </button>
              </div>
              <p className="text-xs text-zinc-300 bg-[#0B0C0E] border border-white/[0.06] rounded-lg px-3 py-2 min-h-[40px] leading-relaxed">
                {lastOcrText || 'Waiting for next subtitle line...'}
              </p>
              {showVisionPreview && (
                <canvas
                  ref={previewCanvasRef}
                  className="w-full h-16 object-contain bg-white rounded-md border border-white/15"
                />
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Document Picture-in-Picture Portal (True Always-on-Top Window over VLC / Streaming Tabs) */}
      {pipWindow &&
        !pipWindow.closed &&
        createPortal(
          <div className="sg-pip-row">
            {liveVisibleHardWords.length === 0 ? (
              <span className="sg-pip-quiet">
                SubGloss Hardsub Bar · Listening quietly (no hard words on screen)
              </span>
            ) : (
              liveVisibleHardWords.map((item) => (
                <div key={item.word} className="sg-pip-chip">
                  <span className="sg-pip-en">{item.word}</span>
                  <span
                    className="sg-pip-bn"
                    style={{ color: preferences.translationColor }}
                  >
                    {openBracket}
                    {item.bangla}
                    {closeBracket}
                  </span>
                  <button
                    type="button"
                    className="sg-pip-btn"
                    onClick={() => handleMarkKnown(item)}
                  >
                    Known
                  </button>
                  <button
                    type="button"
                    className="sg-pip-ignore"
                    onClick={() => handleIgnoreName(item)}
                    title="Ignore character name"
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>,
          pipWindow.document.body
        )}

      {/* Compact In-Page Pinned Fallback Mini Bar */}
      {pinnedMiniBar && (!pipWindow || pipWindow.closed) && (
        <div className="fixed bottom-18 md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-lg z-40 bg-[#0B0C0E]/95 backdrop-blur-md border border-white/15 rounded-xl px-4 py-3 shadow-2xl space-y-2">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span className="font-medium text-zinc-200">SubGloss Mini Gloss Bar</span>
            <button
              type="button"
              onClick={() => setPinnedMiniBar(false)}
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
          {renderGlossTokens(true)}
        </div>
      )}
    </div>
  );
}
