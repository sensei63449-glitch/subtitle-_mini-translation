import { createWorker, PSM, type Worker } from 'tesseract.js';
import {
  BASE_LEXICON,
  isAnimeOrSlangNoise,
  isCommonEasyWord,
} from '../data/lexicon';
import type {
  CefrLevel,
  SensitivityMode,
  SubtitleCue,
  TrackedWord,
  WordGloss,
} from '../types';
import {
  annotateSubtitleLine,
  lookupGloss,
  shouldTranslateWord,
  toSingleBanglaWord,
} from './subtitleParser';

export interface ScanRegion {
  /** Normalized 0..1 from top edge */
  top: number;
  /** Normalized 0..1 from left edge */
  left: number;
  /** Normalized 0..1 width */
  width: number;
  /** Normalized 0..1 height */
  height: number;
}

export type OcrFilterPreset = 'anime-bright' | 'high-contrast' | 'raw';

export interface HardsubDetectedWord {
  word: string;
  bangla: string;
  cefr: CefrLevel;
  pos?: string;
}

export interface HardsubScanResult {
  rawText: string;
  cleanText: string;
  confidence: number;
  hardWords: HardsubDetectedWord[];
  elapsedMs: number;
}

export const SCAN_REGION_PRESETS: Record<
  'bottom-subs' | 'wide-bottom' | 'top-notes',
  { label: string; region: ScanRegion }
> = {
  'bottom-subs': {
    label: 'Bottom Subs',
    region: { top: 0.74, left: 0.08, width: 0.84, height: 0.22 },
  },
  'wide-bottom': {
    label: 'Full Bottom',
    region: { top: 0.68, left: 0.04, width: 0.92, height: 0.28 },
  },
  'top-notes': {
    label: 'Top Notes / Signs',
    region: { top: 0.04, left: 0.08, width: 0.84, height: 0.2 },
  },
};

const REGION_STORAGE_KEY = 'subgloss_hardsub_region_v1';

export function loadSavedScanRegion(): ScanRegion {
  try {
    const raw = localStorage.getItem(REGION_STORAGE_KEY);
    if (!raw) return SCAN_REGION_PRESETS['bottom-subs'].region;
    const parsed = JSON.parse(raw) as Partial<ScanRegion>;
    const top = Math.min(0.85, Math.max(0, Number(parsed.top ?? 0.74)));
    const left = Math.min(0.4, Math.max(0, Number(parsed.left ?? 0.08)));
    const width = Math.min(1 - left, Math.max(0.25, Number(parsed.width ?? 0.84)));
    const height = Math.min(1 - top, Math.max(0.1, Number(parsed.height ?? 0.22)));
    return { top, left, width, height };
  } catch {
    return SCAN_REGION_PRESETS['bottom-subs'].region;
  }
}

export function saveScanRegion(region: ScanRegion): void {
  try {
    localStorage.setItem(REGION_STORAGE_KEY, JSON.stringify(region));
  } catch {
    // Ignore storage quota issues
  }
}

let sharedWorker: Worker | null = null;
let workerInitPromise: Promise<Worker> | null = null;

export type OcrWorkerProgress = {
  status: string;
  progress: number;
};

/**
 * Lazily creates and caches a single 100% local on-device Tesseract.js WebWorker.
 * After first load, eng.traineddata is cached locally in IndexedDB / Workbox.
 */
export async function getHardsubWorker(
  onProgress?: (p: OcrWorkerProgress) => void
): Promise<Worker> {
  if (sharedWorker) return sharedWorker;
  if (workerInitPromise) return workerInitPromise;

  workerInitPromise = (async () => {
    const worker = await createWorker('eng', 1, {
      langPath: '/api/ocr',
      gzip: true,
      logger: (msg) => {
        if (onProgress && typeof msg.progress === 'number') {
          onProgress({
            status: msg.status || 'Loading offline OCR model',
            progress: Math.round(msg.progress * 100),
          });
        }
      },
    });
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      preserve_interword_spaces: '1',
      tessedit_char_whitelist:
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'’.,!?-—:;()\" ",
    });
    sharedWorker = worker;
    return worker;
  })();

  try {
    return await workerInitPromise;
  } catch (err) {
    workerInitPromise = null;
    throw err;
  }
}

export async function terminateHardsubWorker(): Promise<void> {
  if (sharedWorker) {
    const w = sharedWorker;
    sharedWorker = null;
    workerInitPromise = null;
    await w.terminate().catch(() => {});
  }
}

/**
 * Crops the configured subtitle band from any <video> or <canvas> source into a target canvas
 * and applies anime/movie subtitle preprocessing (isolating bright text with dark outlines).
 */
export function captureAndPreprocessSubtitleBand(
  source: HTMLVideoElement | HTMLCanvasElement,
  region: ScanRegion,
  preset: OcrFilterPreset,
  outputCanvas: HTMLCanvasElement
): { width: number; height: number } | null {
  const srcWidth =
    source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const srcHeight =
    source instanceof HTMLVideoElement ? source.videoHeight : source.height;

  if (!srcWidth || !srcHeight) return null;

  const sx = Math.round(srcWidth * region.left);
  const sy = Math.round(srcHeight * region.top);
  const sw = Math.max(32, Math.round(srcWidth * region.width));
  const sh = Math.max(24, Math.round(srcHeight * region.height));

  // Upscale small subtitle crops to ~960px wide so Tesseract reads anime fonts crisply
  const targetWidth = Math.min(1120, Math.max(640, sw));
  const scale = targetWidth / sw;
  const targetHeight = Math.max(48, Math.round(sh * scale));

  outputCanvas.width = targetWidth;
  outputCanvas.height = targetHeight;

  const ctx = outputCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);

  if (preset === 'raw') {
    return { width: targetWidth, height: targetHeight };
  }

  const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const data = imgData.data;

  if (preset === 'anime-bright') {
    // Keep a raw copy so we can fall back cleanly if strict outline-filtering misses non-outlined VLC/movie subs
    const rawCopy = new Uint8ClampedArray(data);
    const totalPixels = targetWidth * targetHeight;
    const isBright = new Uint8Array(totalPixels);
    const isDark = new Uint8Array(totalPixels);

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      // Crisp white/light-gray subtitle fill OR warm yellow cinema/anime subtitle fill
      const whiteLike = luma >= 175 && maxC - minC <= 64;
      const yellowLike = r >= 180 && g >= 155 && b <= 140 && luma >= 152;
      if (whiteLike || yellowLike) {
        isBright[p] = 1;
      } else if (luma <= 100) {
        isDark[p] = 1;
      }
    }

    let inkCount = 0;
    for (let y = 0; y < targetHeight; y++) {
      const rowOffset = y * targetWidth;
      for (let x = 0; x < targetWidth; x++) {
        const idx = rowOffset + x;
        const di = idx * 4;
        if (!isBright[idx]) {
          data[di] = 255;
          data[di + 1] = 255;
          data[di + 2] = 255;
          data[di + 3] = 255;
          continue;
        }

        let hasOutlineNearby = false;
        const rMinY = Math.max(0, y - 6);
        const rMaxY = Math.min(targetHeight - 1, y + 6);
        const rMinX = Math.max(0, x - 6);
        const rMaxX = Math.min(targetWidth - 1, x + 6);

        outer: for (let ny = rMinY; ny <= rMaxY; ny += 2) {
          const nRow = ny * targetWidth;
          for (let nx = rMinX; nx <= rMaxX; nx += 2) {
            if (isDark[nRow + nx]) {
              hasOutlineNearby = true;
              break outer;
            }
          }
        }

        const out = hasOutlineNearby ? 15 : 255;
        if (hasOutlineNearby) inkCount++;
        data[di] = out;
        data[di + 1] = out;
        data[di + 2] = out;
        data[di + 3] = 255;
      }
    }

    // Adaptive fallback for non-outlined VLC / cinema / tinted hardsubs
    const inkRatio = inkCount / Math.max(1, totalPixels);
    if (inkRatio < 0.005 || inkRatio > 0.52) {
      for (let i = 0; i < rawCopy.length; i += 4) {
        const luma = 0.299 * rawCopy[i] + 0.587 * rawCopy[i + 1] + 0.114 * rawCopy[i + 2];
        const c = Math.max(0, Math.min(255, Math.round((luma - 128) * 1.65 + 128)));
        data[i] = c;
        data[i + 1] = c;
        data[i + 2] = c;
        data[i + 3] = 255;
      }
    }
  } else {
    // High-contrast adaptive threshold for soft/non-outlined cinema subtitles
    let lumaSum = 0;
    const totalPixels = targetWidth * targetHeight;
    const lumas = new Uint8Array(totalPixels);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const l = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      lumas[p] = l;
      lumaSum += l;
    }
    const mean = lumaSum / Math.max(1, totalPixels);
    const threshold = Math.min(225, Math.max(165, mean + 55));

    for (let p = 0, i = 0; p < totalPixels; p++, i += 4) {
      const val = lumas[p] >= threshold ? 12 : 255;
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return { width: targetWidth, height: targetHeight };
}

/**
 * Downsamples a preprocessed subtitle canvas to a tiny 40x14 grayscale vector.
 * Comparing consecutive fingerprints takes <0.2ms and prevents redundant OCR work.
 */
export function computeStripFingerprint(canvas: HTMLCanvasElement): Uint8Array {
  const fw = 40;
  const fh = 14;
  const mini = document.createElement('canvas');
  mini.width = fw;
  mini.height = fh;
  const ctx = mini.getContext('2d', { willReadFrequently: true });
  const fp = new Uint8Array(fw * fh);
  if (!ctx) return fp;

  ctx.drawImage(canvas, 0, 0, fw, fh);
  const d = ctx.getImageData(0, 0, fw, fh).data;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    fp[p] = d[i];
  }
  return fp;
}

/**
 * Returns normalized pixel difference (0..1) and dark-ink coverage ratio (0..1).
 */
export function analyzeStripActivity(
  current: Uint8Array,
  previous: Uint8Array | null
): { diffRatio: number; inkRatio: number } {
  let darkCount = 0;
  let diffSum = 0;

  for (let i = 0; i < current.length; i++) {
    if (current[i] < 210) darkCount++;
    if (previous) {
      diffSum += Math.abs(current[i] - previous[i]);
    }
  }

  const inkRatio = darkCount / Math.max(1, current.length);
  const diffRatio = previous ? diffSum / (Math.max(1, current.length) * 255) : 1;
  return { diffRatio, inkRatio };
}

/**
 * Cleans raw OCR output by stripping stray artifacts and normalizing spacing.
 */
export function cleanOcrSubtitleText(raw: string): string {
  return raw
    .replace(/[|_~`^\\[\]{}<>*=+@#]/g, ' ')
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^\W+|\W+$/g, '')
    .trim();
}

/**
 * Light fuzzy OCR recovery strictly bounded to our verified English lexicon
 * (handles common anime font confusions like l/I/1, 0/o, rn/m) without ever
 * hallucinating character names or non-English noise.
 */
function fuzzyLookupOcrWord(
  token: string,
  customGlosses: Record<string, WordGloss>
): WordGloss | null {
  const direct = lookupGloss(token, customGlosses);
  if (direct) return direct;

  const lower = token.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (lower.length < 4) return null;

  const candidates = new Set<string>();
  candidates.add(lower.replace(/0/g, 'o').replace(/1/g, 'l').replace(/5/g, 's'));
  candidates.add(lower.replace(/0/g, 'o').replace(/1/g, 'i'));
  candidates.add(lower.replace(/rn/g, 'm'));
  candidates.add(lower.replace(/vv/g, 'w'));
  candidates.add(lower.replace(/cl/g, 'd'));

  for (const cand of candidates) {
    if (cand === lower) continue;
    const hit = lookupGloss(cand, customGlosses);
    if (hit) return hit;
  }

  // Single-character substitution check for longer words (>= 6 chars) against lexicon keys
  if (lower.length >= 6 && /^[a-z]+$/.test(lower)) {
    for (const key of Object.keys(BASE_LEXICON)) {
      if (Math.abs(key.length - lower.length) > 0) continue;
      if (key[0] !== lower[0]) continue;
      let diffs = 0;
      for (let i = 0; i < key.length; i++) {
        if (key[i] !== lower[i]) {
          diffs++;
          if (diffs > 1) break;
        }
      }
      if (diffs === 1) return BASE_LEXICON[key];
    }
  }

  return null;
}

/**
 * Extracts verified, non-known, non-character-name hard English words with strictly
 * 1 single Bangla word each from OCR subtitle text.
 */
export function extractHardsubGlosses(
  cleanText: string,
  userLevel: CefrLevel,
  trackedWords: Record<string, TrackedWord>,
  customGlosses: Record<string, WordGloss>,
  sensitivity: SensitivityMode,
  ignoredNames: string[]
): HardsubDetectedWord[] {
  if (!cleanText || cleanText.length < 3) return [];

  const tokens = annotateSubtitleLine(
    cleanText,
    userLevel,
    trackedWords,
    customGlosses,
    sensitivity,
    ignoredNames
  );

  const seen = new Set<string>();
  const ignoredSet = new Set(ignoredNames.map((n) => n.toLowerCase().trim()));
  const results: HardsubDetectedWord[] = [];

  for (const tok of tokens) {
    if (!tok.raw.trim() || tok.isProperNoun) continue;

    let gloss = tok.gloss;
    let shouldShow = tok.showTranslation;

    if (!gloss && tok.cleanKey.length >= 4 && !ignoredSet.has(tok.cleanKey)) {
      const fuzzy = fuzzyLookupOcrWord(tok.raw, customGlosses);
      if (fuzzy && !ignoredSet.has(fuzzy.word.toLowerCase())) {
        gloss = fuzzy;
        shouldShow = shouldTranslateWord(fuzzy, userLevel, trackedWords, sensitivity);
      }
    }

    if (gloss && shouldShow) {
      const key = gloss.word.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          word: gloss.word,
          bangla: toSingleBanglaWord(gloss.bangla),
          cefr: gloss.cefr,
          pos: gloss.pos,
        });
      }
    }
  }

  // Cap visible strip to top 4 hardest words per cue so HUD stays whisper-clean
  return results.slice(0, 4);
}

/**
 * Finds unseen challenging English words in an OCR subtitle line that are not yet
 * in BASE_LEXICON or customGlosses so the app can fetch 1-word Bangla glosses cleanly.
 */
export function findUnseenHardWords(
  cleanText: string,
  userLevel: CefrLevel,
  trackedWords: Record<string, TrackedWord>,
  customGlosses: Record<string, WordGloss>,
  sensitivity: SensitivityMode,
  ignoredNames: string[],
  maxWords: number = 8
): string[] {
  if (!cleanText || cleanText.length < 4) return [];
  const tokens = annotateSubtitleLine(
    cleanText,
    userLevel,
    trackedWords,
    customGlosses,
    sensitivity,
    ignoredNames
  );
  const ignoredSet = new Set(ignoredNames.map((n) => n.toLowerCase().trim()));
  const minLen = userLevel === 'A1' || userLevel === 'A2' ? 5 : userLevel === 'B1' ? 6 : 7;
  const out = new Set<string>();
  for (const tok of tokens) {
    if (tok.isProperNoun || tok.gloss || !tok.cleanKey) continue;
    const k = tok.cleanKey.toLowerCase();
    if (k.length < minLen || /\d/.test(k)) continue;
    if (trackedWords[k]?.status === 'known' || ignoredSet.has(k)) continue;
    if (BASE_LEXICON[k] || customGlosses[k]) continue;
    if (isCommonEasyWord(k) || isAnimeOrSlangNoise(k)) continue;
    out.add(k);
    if (out.size >= maxWords) break;
  }
  return Array.from(out).slice(0, maxWords);
}

/**
 * Runs 100% offline OCR on a preprocessed subtitle canvas and filters hard words.
 */
export async function scanHardsubCanvas(
  canvas: HTMLCanvasElement,
  options: {
    userLevel: CefrLevel;
    trackedWords: Record<string, TrackedWord>;
    customGlosses: Record<string, WordGloss>;
    sensitivity: SensitivityMode;
    ignoredNames: string[];
    onWorkerProgress?: (p: OcrWorkerProgress) => void;
  }
): Promise<HardsubScanResult> {
  const started = performance.now();
  const worker = await getHardsubWorker(options.onWorkerProgress);
  const { data } = await worker.recognize(canvas);

  const rawText = data.text || '';
  const cleanText = cleanOcrSubtitleText(rawText);
  const confidence = Math.round(data.confidence || 0);

  // Reject ultra-low confidence noise frames (e.g. bright explosions with no letters)
  const hardWords =
    confidence >= 28 && cleanText.length >= 3
      ? extractHardsubGlosses(
          cleanText,
          options.userLevel,
          options.trackedWords,
          options.customGlosses,
          options.sensitivity,
          options.ignoredNames
        )
      : [];

  return {
    rawText,
    cleanText,
    confidence,
    hardWords,
    elapsedMs: Math.round(performance.now() - started),
  };
}

/**
 * Appends or extends a timestamped hardsub cue in the session ripper buffer
 * without duplicating consecutive identical OCR lines.
 */
export function appendHardsubCue(
  existing: SubtitleCue[],
  text: string,
  timestampSec: number
): SubtitleCue[] {
  const clean = text.trim();
  if (!clean || clean.length < 4) return existing;

  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const last = existing[existing.length - 1];

  if (last && norm(last.text) === norm(clean)) {
    const updatedLast: SubtitleCue = {
      ...last,
      endSec: Math.max(last.endSec, timestampSec + 1.8),
    };
    return [...existing.slice(0, -1), updatedLast];
  }

  // If the new OCR string is a super-similar minor flicker of the last cue, keep the cleaner one
  if (last && timestampSec - last.startSec < 4.5) {
    const a = norm(last.text);
    const b = norm(clean);
    if (a.length > 6 && b.length > 6 && (a.includes(b) || b.includes(a))) {
      const betterText = clean.length >= last.text.length ? clean : last.text;
      return [
        ...existing.slice(0, -1),
        { ...last, text: betterText, endSec: Math.max(last.endSec, timestampSec + 1.8) },
      ];
    }
  }

  const nextCue: SubtitleCue = {
    id: `hardsub-${existing.length + 1}`,
    startSec: Math.max(0, timestampSec),
    endSec: Math.max(timestampSec + 3.2, timestampSec + 2.5),
    text: clean,
  };

  return [...existing, nextCue];
}
