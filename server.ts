import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import JSZip from 'jszip';
import {
  ANIME_SLANG_SKIP_WORDS,
  BASE_LEXICON,
  COMMON_EASY_WORDS,
  IRREGULAR_LEMMAS,
  PHRASE_LEXICON,
  estimateWordCefr,
  isAnimeOrSlangNoise,
  isCommonEasyWord,
} from './src/data/lexicon.ts';
import {
  buildAndroidApkProjectZip,
  DEFAULT_ANDROID_PACKAGES,
} from './src/server/androidApkBuilder.ts';
import type { CefrLevel, WordGloss } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

const PORT = Number(process.env.PORT || 3000);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Serve local bundled offline English OCR traineddata for Web Hardsub Vision (zero external CDN dependency)
app.get('/api/ocr/eng.traineddata.gz', (_req, res) => {
  const filePath = path.resolve(__dirname, 'src/server/ocr-data/eng.traineddata.gz');
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Offline OCR model not found.' });
    return;
  }
  res.setHeader('Content-Type', 'application/gzip');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(filePath);
});

async function translateSingleEnglishToBangla(rawWord: string): Promise<string | null> {
  const key = rawWord.toLowerCase().replace(/[^a-z]/g, '').trim();
  if (key.length < 3) return null;

  const toSingleBn = (raw: unknown): string => {
    const cleaned = String(raw || '')
      .split(/[\/,|;।:\n]/)[0]
      .replace(/[()[\]{}"'“”]/g, '')
      .trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    for (const p of parts) {
      if (/[\u0980-\u09FF]{2,}/.test(p)) return p;
    }
    return '';
  };

  try {
    const gRes = await fetch(
      'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=bn&dt=t&dt=bd&q=' +
        encodeURIComponent(key)
    );
    if (gRes.ok) {
      const txt = await gRes.text();
      if (txt && !txt.trim().startsWith('<')) {
        const data = JSON.parse(txt);
        let bn = toSingleBn(data?.[0]?.[0]?.[0]);
        if (!bn) bn = toSingleBn(data?.[1]?.[0]?.[1]?.[0]);
        if (bn) return bn;
      }
    }
  } catch {
    // Fall through to MyMemory
  }

  try {
    const mRes = await fetch(
      'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(key) + '&langpair=en|bn'
    );
    if (mRes.ok) {
      const mData = (await mRes.json()) as { responseData?: { translatedText?: string } };
      const bn = toSingleBn(mData?.responseData?.translatedText);
      if (bn) return bn;
    }
  } catch {
    // Offline fallback
  }

  return null;
}

/**
 * POST /api/translate-words
 * Translates unseen English subtitle words into strictly 1 Bangla word each (Google + MyMemory fallback)
 * for Web Hardsub Vision (Windows VLC/MPV/PotPlayer) and MX Player/VLC Subtitle Converter.
 */
app.post('/api/translate-words', async (req, res) => {
  try {
    const rawWords: unknown[] = Array.isArray(req.body?.words) ? req.body.words : [];
    const cleanedWords: string[] = rawWords
      .filter((w): w is string => typeof w === 'string')
      .map((w) => w.toLowerCase().replace(/[^a-z]/g, '').trim())
      .filter((w) => w.length >= 4 && w.length <= 32)
      .filter((w) => !isCommonEasyWord(w) && !isAnimeOrSlangNoise(w));
    const unique: string[] = Array.from(new Set<string>(cleanedWords)).slice(0, 30);

    const results: Array<{ word: string; bangla: string; cefr: CefrLevel; pos: string }> = [];
    for (let i = 0; i < unique.length; i += 6) {
      const batch = unique.slice(i, i + 6);
      const translated = await Promise.all(
        batch.map(async (word) => {
          const bn = await translateSingleEnglishToBangla(word);
          return bn ? { word, bangla: bn, cefr: estimateWordCefr(word), pos: 'word' } : null;
        })
      );
      for (const item of translated) {
        if (item) results.push(item);
      }
    }

    res.json({ words: results });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Translation failed.' });
  }
});

/**
 * POST /api/analyze-subs
 * Analyzes uploaded or pasted English subtitles using Gemini (gemini-helium) via the
 * Interactions API to return context-aware Bangla meanings and CEFR difficulty levels
 * for challenging words.
 */
app.post('/api/analyze-subs', async (req, res) => {
  try {
    const { lines, userLevel } = req.body as {
      lines?: string[];
      userLevel?: CefrLevel;
    };

    if (!Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'Please provide subtitle lines to analyze.' });
      return;
    }

    const sanitizedLines = lines
      .filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
      .slice(0, 80)
      .map((l) => l.trim().slice(0, 260));

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Built-in lexicon translations remain active.',
      });
      return;
    }

    const joinedScript = sanitizedLines.map((line, i) => `${i + 1}. ${line}`).join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an expert English-to-Bangla lexicographer for anime, movie, and lecture subtitles. Classify each challenging word accurately using real Oxford 3000/5000 CEFR difficulty (A2, B1, B2, C1, C2)—never dump easy everyday words into B2 or B1 words into C1. Exclude everyday A1 basics, casual spoken slang/contractions (gonna, wanna, gotta, bruh, nah), Japanese anime romanizations/honorifics (sensei, senpai, baka, nakama, bankai, jutsu, kun, chan, sama), and all character/place/brand names (e.g. Liebe, Asta, Jinwoo, Tokyo). CRITICAL RULE: For each word, return STRICTLY 1 SINGLE Bangla word only (never a phrase, never a full definition, never two words, never slash-separated alternatives). Keep it ultra-short so it sits cleanly inside brackets beside the English word.',
      input: `Learner current English level: ${userLevel || 'B1'}.\nAnalyze these subtitle lines and return difficult words with accurate CEFR levels and strictly ONE single Bangla word translation each:\n\n${joinedScript}`,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            words: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  word: { type: 'string', description: 'Exact lowercase English word from the subtitle' },
                  bangla: {
                    type: 'string',
                    description: 'Strictly 1 single Bangla word (no spaces, no slashes, no definitions)',
                  },
                  cefr: {
                    type: 'string',
                    enum: ['A2', 'B1', 'B2', 'C1', 'C2'],
                    description: 'CEFR difficulty band',
                  },
                  pos: { type: 'string', description: 'Part of speech (noun, verb, adj, adv)' },
                },
                required: ['word', 'bangla', 'cefr', 'pos'],
              },
            },
          },
          required: ['words'],
        },
      },
    });

    const rawJson = interaction.output_text?.trim() || '{"words":[]}';
    const parsed = JSON.parse(rawJson) as { words?: WordGloss[] };
    const words = (Array.isArray(parsed.words) ? parsed.words : [])
      .map((w) => {
        const single = String(w.bangla || '')
          .split(/[\/,|;।]/)[0]
          .replace(/[()[\]{}]/g, '')
          .trim()
          .split(/\s+/)[0];
        return {
          ...w,
          bangla: single || w.bangla,
        };
      })
      .filter((w) => Boolean(w.word && w.bangla));

    res.json({ words });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Subtitle analysis failed.';
    console.error('Error in /api/analyze-subs:', message);
    res.status(500).json({ error: message });
  }
});

// Single source of truth for COMMON_EASY_WORDS, PHRASE_LEXICON, ANIME_SLANG_SKIP_WORDS & IRREGULAR_LEMMAS
// is imported directly from ./src/data/lexicon.ts so Web, Extension, Userscript, and Android stay 100% synced.
const COMPACT_PHRASES: Record<string, { b: string; l: string }> = {};
for (const p of PHRASE_LEXICON) {
  COMPACT_PHRASES[p.phrase.toLowerCase()] = { b: p.bangla, l: p.cefr };
}

function sanitizeExtensionBody(body: Record<string, unknown>) {
  const rawLevel = String(body.cefrLevel || 'B1');
  const safeLevel: CefrLevel = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(rawLevel)
    ? (rawLevel as CefrLevel)
    : 'B1';
  const rawColor = String(body.translationColor || '#F59E0B');
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#F59E0B';
  const safeSize = Math.min(28, Math.max(12, Math.round(Number(body.translationFontSize) || 17)));
  const rawBracket = String(body.bracketStyle || 'round');
  const safeBracket = ['round', 'square', 'curly'].includes(rawBracket) ? rawBracket : 'round';
  const rawSensitivity = String(body.sensitivity || 'balanced');
  const safeSensitivity = ['fewer', 'balanced', 'more'].includes(rawSensitivity)
    ? rawSensitivity
    : 'balanced';
  const autoActivate = body.autoActivate !== false;

  const toSingleWord = (raw: string) =>
    raw
      .split(/[\/,|;।]/)[0]
      .replace(/[()[\]{}]/g, '')
      .trim()
      .split(/\s+/)[0] || raw.trim();

  const mergedDict: Record<string, { b: string; l: string }> = {};
  for (const [k, v] of Object.entries(BASE_LEXICON)) {
    mergedDict[k] = { b: toSingleWord(v.bangla), l: v.cefr };
  }
  const customGlosses = body.customGlosses as Record<string, WordGloss> | undefined;
  if (customGlosses && typeof customGlosses === 'object') {
    for (const [k, v] of Object.entries(customGlosses)) {
      if (v && typeof v.bangla === 'string' && typeof v.cefr === 'string') {
        mergedDict[k.toLowerCase()] = { b: toSingleWord(v.bangla).slice(0, 40), l: v.cefr };
      }
    }
  }

  const safeKnown = Array.isArray(body.knownWords)
    ? body.knownWords
        .filter((w): w is string => typeof w === 'string' && w.length > 0 && w.length <= 64)
        .map((w) => w.toLowerCase())
        .slice(0, 1500)
    : [];

  const safeIgnored = Array.isArray(body.ignoredNames)
    ? body.ignoredNames
        .filter((w): w is string => typeof w === 'string' && w.length > 0 && w.length <= 64)
        .map((w) => w.toLowerCase().replace(/[^a-z]/g, ''))
        .filter(Boolean)
        .slice(0, 500)
    : [];

  return {
    safeLevel,
    safeColor,
    safeSize,
    safeBracket,
    safeSensitivity,
    autoActivate,
    mergedDict,
    safeKnown,
    safeIgnored,
  };
}

/**
 * POST /api/extension/zip
 * Builds SubGloss v2.0 Manifest V3 browser extension (.zip) for Chrome, Edge, Brave,
 * and Android Kiwi / Mises / Lemur browsers.
 */
app.post('/api/extension/zip', async (req, res) => {
  try {
    const {
      safeLevel,
      safeColor,
      safeSize,
      safeBracket,
      safeSensitivity,
      autoActivate,
      mergedDict,
      safeKnown,
      safeIgnored,
    } = sanitizeExtensionBody((req.body || {}) as Record<string, unknown>);

    const zip = new JSZip();

    const manifest = {
      manifest_version: 3,
      name: 'SubGloss — Smart Bangla Subtitle Glosses',
      version: '3.8.0',
      description:
        'Works on any anime & movie streaming site, nested video embeds, and YouTube with 1-word Bangla glosses, 100% offline Hardsub OCR (Alt+H), draggable position, and local sync.',
      permissions: ['storage', 'tabs', 'offscreen'],
      host_permissions: ['<all_urls>'],
      content_security_policy: {
        extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
      },
      background: {
        service_worker: 'background.js',
      },
      action: {
        default_popup: 'popup.html',
        default_title: 'SubGloss Subtitle Settings',
      },
      content_scripts: [
        {
          matches: ['<all_urls>'],
          all_frames: true,
          match_about_blank: true,
          match_origin_as_fallback: true,
          js: ['page-hook.js'],
          run_at: 'document_start',
          world: 'MAIN',
        },
        {
          matches: ['<all_urls>'],
          all_frames: true,
          match_about_blank: true,
          match_origin_as_fallback: true,
          js: ['dictionary.js', 'content.js'],
          css: ['styles.css'],
          run_at: 'document_start',
        },
      ],
    };

    const pageHookJs = `// SubGloss v3.7 MAIN-world universal subtitle stream observer for any anime/movie
// streaming player (JWPlayer, ArtPlayer, Video.js, Plyr, SubtitlesOctopus, JASSUB, HLS.js).
(() => {
  if (window.__SUBGLOSS_HOOK_ACTIVE__) return;
  window.__SUBGLOSS_HOOK_ACTIVE__ = true;

  function looksLikeSubUrl(url) {
    const s = String(url || '');
    return /\\.(vtt|srt|ass|ssa)(\\?|$|#)/i.test(s) || /[\\/_-](sub|subs|subtitle|subtitles|caption|captions)[\\/_.-]/i.test(s);
  }

  function looksLikeSubBody(txt) {
    if (!txt || txt.length < 16 || txt.length > 2500000) return false;
    const head = txt.slice(0, 1200);
    return (
      /^\\uFEFF?WEBVTT/i.test(head.trim()) ||
      /^Dialogue:/im.test(head) ||
      /\\d{1,2}:\\d{2}:\\d{2}[,.]\\d{3}\\s*-->/m.test(head) ||
      /\\d{2}:\\d{2}[,.]\\d{3}\\s*-->\\s*\\d{2}:\\d{2}[,.]\\d{3}/m.test(head)
    );
  }

  function isSkippableContentType(ct) {
    const c = String(ct || '').toLowerCase();
    return /^(video|audio|image|font)\\/|javascript|ecmascript|text\\/css|text\\/html|application\\/json|application\\/wasm/i.test(c);
  }

  function emitSubPayload(url, text) {
    if (!looksLikeSubBody(text)) return;
    try {
      window.postMessage({ type: 'SUBGLOSS_TRACK_CAPTURED', url: String(url || ''), text }, '*');
    } catch {}
  }

  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (...args) {
      const p = origFetch.apply(this, args);
      try {
        const reqUrl = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
        p.then((res) => {
          try {
            if (!res || !res.ok) return;
            const ct = (res.headers && res.headers.get('content-type')) || '';
            const cl = Number((res.headers && res.headers.get('content-length')) || 0);
            if (cl > 2500000) return;
            const maybeSub =
              looksLikeSubUrl(reqUrl) ||
              looksLikeSubUrl(res.url) ||
              /vtt|subrip|ssa|ass/i.test(ct) ||
              (!isSkippableContentType(ct) && (/text\\/plain|octet-stream|^$/i.test(ct)));
            if (maybeSub) {
              res.clone().text().then((txt) => emitSubPayload(res.url || reqUrl, txt)).catch(() => {});
            }
          } catch {}
        }).catch(() => {});
      } catch {}
      return p;
    };
  }

  const OrigXHR = window.XMLHttpRequest;
  if (typeof OrigXHR === 'function') {
    const origOpen = OrigXHR.prototype.open;
    const origSend = OrigXHR.prototype.send;
    OrigXHR.prototype.open = function (method, url) {
      this.__sgUrl = url;
      return origOpen.apply(this, arguments);
    };
    OrigXHR.prototype.send = function () {
      this.addEventListener('load', function () {
        try {
          if (
            (!this.responseType || this.responseType === 'text') &&
            typeof this.responseText === 'string' &&
            this.responseText.length >= 16 &&
            this.responseText.length <= 2500000 &&
            (looksLikeSubUrl(this.__sgUrl) || looksLikeSubBody(this.responseText.slice(0, 1200)))
          ) {
            emitSubPayload(this.__sgUrl, this.responseText);
          }
        } catch {}
      });
      return origSend.apply(this, arguments);
    };
  }
})();
`;

    const backgroundJs = `// SubGloss v3.6 MV3 service worker:
// 1. Translates unseen English words to 1 single Bangla word (Google Translate + MyMemory fallback).
// 2. Captures visible tab pixels via chrome.tabs.captureVisibleTab and routes cropped subtitle bands
//    to offscreen.html for 100% offline on-device Tesseract WASM Hardsub OCR.
const inFlight = new Map();
let creatingOffscreen = null;
let ocrBusy = false;

function toSingleBangla(raw) {
  const cleaned = String(raw || '')
    .split(/[\\/,|;।:\\n]/)[0]
    .replace(/[()[\\]{}"'“”]/g, '')
    .trim();
  const parts = cleaned.split(/\\s+/).filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    if (/[\\u0980-\\u09FF]{2,}/.test(parts[i])) return parts[i];
  }
  return parts[0] || '';
}

async function fetchFromGoogle(key) {
  const url =
    'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=bn&dt=t&dt=bd&q=' +
    encodeURIComponent(key);
  const res = await fetch(url);
  if (!res.ok) return null;
  const text = await res.text();
  if (!text || text.trim().startsWith('<')) return null;
  const data = JSON.parse(text);

  let candidate = data && data[0] && data[0][0] && data[0][0][0] ? data[0][0][0] : '';
  let single = toSingleBangla(candidate);

  if (!single || !/[\\u0980-\\u09FF]{2,}/.test(single)) {
    const dictFirst =
      data && data[1] && data[1][0] && Array.isArray(data[1][0][1]) && data[1][0][1][0]
        ? data[1][0][1][0]
        : '';
    single = toSingleBangla(dictFirst);
  }

  if (!single || !/[\\u0980-\\u09FF]{2,}/.test(single)) return null;
  if (single.toLowerCase() === key) return null;
  return single;
}

async function fetchFromMyMemory(key) {
  const url =
    'https://api.mymemory.translated.net/get?q=' +
    encodeURIComponent(key) +
    '&langpair=en|bn';
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const translated = data && data.responseData && data.responseData.translatedText;
  const single = toSingleBangla(translated);
  if (!single || !/[\\u0980-\\u09FF]{2,}/.test(single)) return null;
  return single;
}

async function fetchSingleBanglaWord(word) {
  const key = word.toLowerCase().trim();
  if (!key || key.length < 3) return null;
  if (inFlight.has(key)) return inFlight.get(key);

  const req = (async () => {
    try {
      const g = await fetchFromGoogle(key);
      if (g) return g;
    } catch {}
    try {
      const m = await fetchFromMyMemory(key);
      if (m) return m;
    } catch {}
    return null;
  })().finally(() => {
    inFlight.delete(key);
  });

  inFlight.set(key, req);
  return req;
}

async function ensureOffscreenDocument() {
  if (!chrome.offscreen || typeof chrome.offscreen.createDocument !== 'function') {
    throw new Error('Offscreen API unavailable in this browser.');
  }
  if (chrome.runtime.getContexts) {
    const existing = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [chrome.runtime.getURL('offscreen.html')],
    });
    if (existing && existing.length > 0) return false;
  }
  if (creatingOffscreen) {
    await creatingOffscreen;
    return false;
  }
  let created = false;
  creatingOffscreen = chrome.offscreen
    .createDocument({
      url: 'offscreen.html',
      reasons: ['BLOBS'],
      justification: 'On-device offline Tesseract WASM OCR for burned-in video hardsubs',
    })
    .then(() => {
      created = true;
    })
    .catch((err) => {
      const msg = String((err && err.message) || err || '');
      if (!/single offscreen document/i.test(msg)) throw err;
    })
    .finally(() => {
      creatingOffscreen = null;
    });
  await creatingOffscreen;
  return created;
}

function sendToOffscreenWithRetry(payload, attempt) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(payload, (resp) => {
      const errMsg = chrome.runtime.lastError && chrome.runtime.lastError.message;
      if (errMsg && /Receiving end does not exist/i.test(errMsg) && attempt < 4) {
        setTimeout(() => {
          sendToOffscreenWithRetry(payload, attempt + 1).then(resolve);
        }, 180);
        return;
      }
      if (errMsg) {
        resolve({ ok: false, error: errMsg });
        return;
      }
      resolve(resp || { ok: false, error: 'Empty OCR response' });
    });
  });
}

async function handleCaptureAndOcr(sender, crop, force, directDataUrl, excludeRect) {
  if (ocrBusy) return { ok: true, skipped: true };
  ocrBusy = true;
  try {
    let dataUrl = typeof directDataUrl === 'string' && directDataUrl.startsWith('data:image/') ? directDataUrl : '';
    const isPreCropped = Boolean(dataUrl);

    if (!dataUrl) {
      if (!sender || !sender.tab || typeof sender.tab.windowId !== 'number') {
        return { ok: false, error: 'No active video tab.' };
      }
      dataUrl = await new Promise((resolve, reject) => {
        chrome.tabs.captureVisibleTab(
          sender.tab.windowId,
          { format: 'jpeg', quality: 90 },
          (img) => {
            if (chrome.runtime.lastError || !img) {
              reject(
                new Error(
                  (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'capture failed'
                )
              );
              return;
            }
            resolve(img);
          }
        );
      });
    }

    const justCreated = await ensureOffscreenDocument();
    if (justCreated) {
      await new Promise((r) => setTimeout(r, 140));
    }

    return await sendToOffscreenWithRetry(
      {
        type: 'SUBGLOSS_OFFSCREEN_OCR',
        dataUrl,
        crop,
        isPreCropped,
        excludeRect: excludeRect || null,
        force: Boolean(force),
      },
      0
    );
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    ocrBusy = false;
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return false;

  if (msg.type === 'SUBGLOSS_TRANSLATE' && typeof msg.word === 'string') {
    fetchSingleBanglaWord(msg.word).then((bangla) => {
      sendResponse({ word: msg.word.toLowerCase(), bangla });
    });
    return true;
  }

  if (msg.type === 'SUBGLOSS_CAPTURE_AND_OCR') {
    handleCaptureAndOcr(
      sender,
      msg.crop || null,
      Boolean(msg.force),
      msg.directDataUrl || null,
      msg.excludeRect || null
    ).then((resp) => {
      sendResponse(resp);
    });
    return true;
  }

  if (msg.type === 'SUBGLOSS_OCR_RESET') {
    chrome.runtime.sendMessage({ type: 'SUBGLOSS_OFFSCREEN_RESET' }, () => {
      void chrome.runtime.lastError;
      sendResponse({ ok: true });
    });
    return true;
  }

  return false;
});
`;

    const offscreenHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>SubGloss On-Device Hardsub OCR</title>
</head>
<body>
  <script src="ocr/tesseract.min.js"></script>
  <script src="offscreen.js"></script>
</body>
</html>
`;

    const offscreenJs = `// SubGloss v3.6 100% Offline On-Device Hardsub OCR Worker (runs in MV3 Offscreen Document)
// Uses bundled local Tesseract WASM core + bundled eng.traineddata.gz (zero external downloads!).
let workerPromise = null;
let lastFingerprint = null;
const workCanvas = document.createElement('canvas');
const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
const rawCanvas = document.createElement('canvas');
const rawCtx = rawCanvas.getContext('2d', { willReadFrequently: true });
const fpCanvas = document.createElement('canvas');
fpCanvas.width = 40;
fpCanvas.height = 14;
const fpCtx = fpCanvas.getContext('2d', { willReadFrequently: true });

async function getOcrWorker() {
  if (workerPromise) return workerPromise;
  workerPromise = (async () => {
    if (!self.Tesseract || typeof self.Tesseract.createWorker !== 'function') {
      throw new Error('Bundled Tesseract OCR library not loaded.');
    }
    const worker = await self.Tesseract.createWorker('eng', 1, {
      workerBlobURL: false,
      workerPath: chrome.runtime.getURL('ocr/worker.min.js'),
      corePath: chrome.runtime.getURL('ocr/tesseract-core-lstm.wasm.js'),
      langPath: chrome.runtime.getURL('ocr'),
      gzip: true,
      cacheMethod: 'none',
    });
    await worker.setParameters({
      tessedit_pageseg_mode: '6',
    });
    return worker;
  })().catch((err) => {
    workerPromise = null;
    throw err;
  });
  return workerPromise;
}

function preprocessSubtitleBand(bitmap, crop, isPreCropped, excludeRect) {
  const bw = bitmap.width || 1;
  const bh = bitmap.height || 1;
  let sx = 0;
  let sy = 0;
  let sw = bw;
  let sh = bh;

  if (!isPreCropped) {
    const cLeft = Math.max(0, Math.min(0.9, Number((crop && crop.left) || 0.05)));
    const cTop = Math.max(0, Math.min(0.92, Number((crop && crop.top) || 0.72)));
    const cWidth = Math.max(0.1, Math.min(1 - cLeft, Number((crop && crop.width) || 0.9)));
    const cHeight = Math.max(0.06, Math.min(1 - cTop, Number((crop && crop.height) || 0.24)));

    sx = Math.floor(cLeft * bw);
    sy = Math.floor(cTop * bh);
    sw = Math.max(40, Math.floor(cWidth * bw));
    sh = Math.max(24, Math.floor(cHeight * bh));
  }

  const scale = sw < 560 ? 1.8 : sw < 900 ? 1.35 : 1;
  const outW = Math.min(960, Math.round(sw * scale));
  const outH = Math.min(320, Math.round(sh * scale));

  rawCanvas.width = outW;
  rawCanvas.height = outH;
  rawCtx.imageSmoothingEnabled = true;
  rawCtx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, outW, outH);

  // Mask out SubGloss's own floating ribbon if it overlaps the scan strip during captureVisibleTab
  if (!isPreCropped && excludeRect && excludeRect.width > 0 && excludeRect.height > 0) {
    const ex = Math.max(0, Math.floor(excludeRect.left * outW) - 4);
    const ey = Math.max(0, Math.floor(excludeRect.top * outH) - 4);
    const ew = Math.min(outW - ex, Math.ceil(excludeRect.width * outW) + 8);
    const eh = Math.min(outH - ey, Math.ceil(excludeRect.height * outH) + 8);
    if (ew > 0 && eh > 0) {
      rawCtx.fillStyle = '#000000';
      rawCtx.fillRect(ex, ey, ew, eh);
    }
  }

  workCanvas.width = outW;
  workCanvas.height = outH;

  // Pass 1: Bright white / light-gray / yellow anime & movie hardsubs
  const rawImg = rawCtx.getImageData(0, 0, outW, outH);
  const src = rawImg.data;
  const outImg = workCtx.createImageData(outW, outH);
  const d = outImg.data;
  let inkPixels = 0;
  const totalPixels = outW * outH;

  for (let i = 0; i < src.length; i += 4) {
    const r = src[i];
    const g = src[i + 1];
    const b = src[i + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

    const isWhiteSub = luma >= 165 && sat <= 0.42;
    const isYellowSub = r >= 175 && g >= 150 && b <= 140 && luma >= 145;
    const isInk = isWhiteSub || isYellowSub;
    if (isInk) inkPixels++;

    const v = isInk ? 0 : 255;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }

  // Pass 2 fallback: if bright-text ink is too sparse or over-bright (white background / colored subs),
  // switch to high-contrast grayscale so Tesseract can still read dark-on-light or soft-tinted subtitles!
  const inkRatio = inkPixels / Math.max(1, totalPixels);
  if (inkRatio < 0.004 || inkRatio > 0.55) {
    for (let i = 0; i < src.length; i += 4) {
      const luma = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
      // Boost contrast cleanly around midtones
      const c = Math.max(0, Math.min(255, Math.round((luma - 128) * 1.65 + 128)));
      d[i] = c;
      d[i + 1] = c;
      d[i + 2] = c;
      d[i + 3] = 255;
    }
  }

  workCtx.putImageData(outImg, 0, 0);
}

function analyzeChange(force) {
  fpCtx.drawImage(workCanvas, 0, 0, 40, 14);
  const data = fpCtx.getImageData(0, 0, 40, 14).data;
  const cur = new Uint8Array(40 * 14);
  let diffSum = 0;

  for (let i = 0; i < cur.length; i++) {
    const v = data[i * 4];
    cur[i] = v;
    if (lastFingerprint) {
      diffSum += Math.abs(v - lastFingerprint[i]);
    }
  }

  const diffRatio = lastFingerprint ? diffSum / (cur.length * 255) : 1;

  if (!force && lastFingerprint && diffRatio < 0.022) {
    return { action: 'skip' };
  }
  lastFingerprint = cur;
  return { action: 'ocr' };
}

function cleanOcrText(raw) {
  return String(raw || '')
    .replace(/[|_~^\\\\]/g, ' ')
    .replace(/[^a-zA-Z0-9'’.,!?\\-\\s]/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim();
}

async function runOcrRequest(msg) {
  const res = await fetch(msg.dataUrl);
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);
  try {
    preprocessSubtitleBand(bitmap, msg.crop, Boolean(msg.isPreCropped), msg.excludeRect || null);
  } finally {
    bitmap.close();
  }

  const decision = analyzeChange(Boolean(msg.force));
  if (decision.action === 'skip') {
    return { ok: true, skipped: true };
  }

  const worker = await getOcrWorker();
  const { data } = await worker.recognize(workCanvas);
  const text = cleanOcrText(data && data.text);
  const confidence = Math.round(Number((data && data.confidence) || 0));
  return { ok: true, skipped: false, text, confidence };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return false;

  if (msg.type === 'SUBGLOSS_OFFSCREEN_RESET') {
    lastFingerprint = null;
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'SUBGLOSS_OFFSCREEN_OCR' && msg.dataUrl) {
    runOcrRequest(msg)
      .then((resp) => sendResponse(resp))
      .catch((err) =>
        sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) })
      );
    return true;
  }

  return false;
});
`;

    const dictionaryJs = `// Auto-generated by SubGloss v3.8 (Unified Audited A1-C2 Lexicon + Phrases + Anime/Slang Filter)
window.SUBGLOSS_DEFAULTS = ${JSON.stringify(
      {
        cefrLevel: safeLevel,
        translationColor: safeColor,
        translationFontSize: safeSize,
        bracketStyle: safeBracket,
        sensitivity: safeSensitivity,
        autoActivate: Boolean(autoActivate),
        hardsubRibbon: true,
        hardsubOcr: false,
        ribbonX: 50,
        ribbonY: 62,
        scanTop: 74,
        scanHeight: 22,
        knownWords: safeKnown,
        ignoredNames: safeIgnored,
        cachedWords: {},
        cacheVersion: 4,
      },
      null,
      2
    )};

window.SUBGLOSS_DICT = ${JSON.stringify(mergedDict)};
window.SUBGLOSS_PHRASES = ${JSON.stringify(COMPACT_PHRASES)};
window.SUBGLOSS_EASY = ${JSON.stringify(COMMON_EASY_WORDS)};
window.SUBGLOSS_SKIP = ${JSON.stringify(ANIME_SLANG_SKIP_WORDS)};
window.SUBGLOSS_IRREG = ${JSON.stringify(IRREGULAR_LEMMAS)};
`;

    const contentJs = `(() => {
  if (window.__SUBGLOSS_LOADED__) return;
  window.__SUBGLOSS_LOADED__ = true;

  const CEFR_RANK = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 };
  const INLINE_SUB_TAGS = new Set(['BR', 'I', 'B', 'EM', 'STRONG', 'U', 'FONT', 'RUBY', 'RT', 'SPAN']);
  const CAPTION_SELECTORS = [
    '.ytp-caption-segment',
    '.jw-text-track-cue',
    '.jw-captions-text',
    '.jw-captions span',
    '.jw-text-track-display > div',
    '.art-subtitle',
    '.art-subtitle-line',
    '.plyr__caption',
    '.vjs-text-track-cue > div',
    '.vjs-text-track-cue',
    '.dplayer-subtitle',
    '.shaka-text-container span',
    '.shaka-text-container div',
    '.fluid_subtitles_container',
    '.vds-captions [data-part="cue"]',
    '[data-part="cue"]',
    '.fp-captions p',
    '.cc-overlay',
    '.mejs__captions-text',
    '.bmpui-ui-subtitle-label',
    '.theo-subtitle',
    '.videoSubtitles',
    '.videoSubtitlesInner',
    '.libjass-subs',
    '.bpx-player-subtitle-panel-text',
    '.dss-subtitle-renderer-cue',
    '.player-timedtext-text-container span',
    '.atvwebplayersdk-captions-text',
    '[data-purpose="captions-cue-text"]',
    '.vp-telecine-captions span',
    '.rc-VideoCaptions span',
    '.subtitle-text',
    '.caption-line',
    '[class*="subtitle-cue" i]',
    '[class*="caption-cue" i]',
    '[class*="captions-text" i]'
  ];

  let settings = Object.assign({}, window.SUBGLOSS_DEFAULTS || {
    cefrLevel: 'B1',
    translationColor: '#F59E0B',
    translationFontSize: 17,
    bracketStyle: 'round',
    sensitivity: 'balanced',
    autoActivate: true,
    knownWords: [],
    ignoredNames: [],
    cachedWords: {}
  });

  const dict = window.SUBGLOSS_DICT || {};
  const phrases = window.SUBGLOSS_PHRASES || {};
  const easySet = new Set(window.SUBGLOSS_EASY || []);
  const skipSet = new Set(window.SUBGLOSS_SKIP || []);
  const irregMap = window.SUBGLOSS_IRREG || {};
  let knownSet = new Set(settings.knownWords || []);
  let ignoredSet = new Set(settings.ignoredNames || []);
  let cachedWords = Object.assign({}, settings.cachedWords || {});
  const pendingLookups = new Set();
  const failedLookups = new Set();
  const hookedVideos = new WeakSet();
  const hookedTracks = new WeakSet();
  const nativeOverlays = new WeakMap();
  const hijackedTracks = new Set();
  let isMutating = false;
  let activeLookupCard = null;
  let osdTimer = null;

  function getBrackets(style) {
    if (style === 'square') return ['[', ']'];
    if (style === 'curly') return ['{', '}'];
    return ['(', ')'];
  }

  function toSingleWord(raw) {
    const cleaned = String(raw || '')
      .split(/[\\/,|;।\\n]/)[0]
      .replace(/[()[\\]{}]/g, '')
      .trim();
    return cleaned.split(/\\s+/)[0] || cleaned;
  }

  function cleanWord(raw) {
    return raw
      .replace(/(?:'s|’s)(?=[^a-zA-Z]*$)/i, '')
      .toLowerCase()
      .replace(/^[^a-z']+|[^a-z']+$/g, '')
      .replace(/['’]/g, '');
  }

  function getLemmaCandidates(clean) {
    if (!clean || clean.length < 2) return [];
    const out = [clean];
    const push = (w) => { if (w && w.length >= 2 && out.indexOf(w) === -1) out.push(w); };
    if (irregMap[clean]) push(irregMap[clean]);
    if (clean.endsWith('ies') && clean.length > 4) push(clean.slice(0, -3) + 'y');
    if (clean.endsWith('ves') && clean.length > 4) { push(clean.slice(0, -3) + 'f'); push(clean.slice(0, -3) + 'fe'); }
    if (clean.endsWith('es') && clean.length > 4) push(clean.slice(0, -2));
    if (clean.endsWith('s') && clean.length > 3 && !clean.endsWith('ss')) push(clean.slice(0, -1));
    if (clean.endsWith('ied') && clean.length > 4) push(clean.slice(0, -3) + 'y');
    if (clean.endsWith('ed') && clean.length > 4) {
      const stem = clean.slice(0, -2);
      push(stem);
      push(clean.slice(0, -1));
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) push(stem.slice(0, -1));
    }
    if (clean.endsWith('ying') && clean.length > 5) push(clean.slice(0, -4) + 'ie');
    if (clean.endsWith('ing') && clean.length > 5) {
      const stem = clean.slice(0, -3);
      push(stem);
      push(stem + 'e');
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) push(stem.slice(0, -1));
    }
    if (clean.endsWith('ier') && clean.length > 4) push(clean.slice(0, -3) + 'y');
    if (clean.endsWith('iest') && clean.length > 5) push(clean.slice(0, -4) + 'y');
    if (clean.endsWith('er') && clean.length > 4) {
      const stem = clean.slice(0, -2);
      push(stem);
      push(stem + 'e');
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) push(stem.slice(0, -1));
    }
    if (clean.endsWith('est') && clean.length > 5) {
      const stem = clean.slice(0, -3);
      push(stem);
      push(stem + 'e');
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) push(stem.slice(0, -1));
    }
    if (clean.endsWith('ily') && clean.length > 5) push(clean.slice(0, -3) + 'y');
    if (clean.endsWith('ly') && clean.length > 4) { push(clean.slice(0, -2)); push(clean.slice(0, -2) + 'e'); }
    if (clean.endsWith('iness') && clean.length > 6) push(clean.slice(0, -5) + 'y');
    if (clean.endsWith('ness') && clean.length > 6) push(clean.slice(0, -4));
    if (clean.endsWith('ment') && clean.length > 6) push(clean.slice(0, -4));
    for (let i = 0; i < out.length; i++) {
      if (irregMap[out[i]]) push(irregMap[out[i]]);
    }
    return out;
  }

  function estimateCefr(word) {
    const cands = getLemmaCandidates(word);
    if (!cands.length) return 'B1';
    for (const c of cands) { if (dict[c]) return dict[c].l; }
    for (const c of cands) { if (easySet.has(c)) return 'A1'; }
    let base = cands[0];
    for (const c of cands) { if (c.length < base.length && c.length >= 3) base = c; }
    if (/^(pseudo|omni|circum|proto|quasi|equi|magn|pusill|verisimil|perspic)/.test(base) || /(itude|acious|iloquy|escence|escent|ocracy|phobia|morph|gogue|mancy)$/.test(base) || base.length >= 13) return 'C2';
    if (/^(clandest|unpreced|corrobor|exacerb|reconcil|discrep|subjug|transcend|malevol|benevol|inter|counter|hyper|infra|ultra|retro|meta)/.test(base) || /(ology|cally|itious|aceous|aneous|ulate|igate|icate|atory|itory|uous|ious|eous)$/.test(base) || (base.length >= 10 && /(tion|sion|ment|ance|ence|ity|ism|ist|ize|ise|ate|ive|ary|ory)$/.test(base))) return 'C1';
    if (base.length >= 8 || /(tion|sion|ance|ence|ible|able|ous|ive|ity|ize|ise|ate|ward|ship)$/.test(base)) return 'B2';
    if (base.length >= 6) return 'B1';
    return 'A2';
  }

  function readCached(key) {
    if (!Object.prototype.hasOwnProperty.call(cachedWords, key)) return null;
    const val = cachedWords[key];
    if (!val) return null;
    if (typeof val === 'string') {
      const bn = toSingleWord(val);
      return bn ? { b: bn, l: estimateCefr(key) } : null;
    }
    if (typeof val === 'object' && val.b) {
      const bn = toSingleWord(val.b);
      return bn ? { b: bn, l: val.l || estimateCefr(key) } : null;
    }
    return null;
  }

  function speakEnglish(text) {
    try {
      if (!text || typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = 'en-US';
      u.rate = 0.94;
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const en = voices.find((v) => /Google US English|Samantha|Alex|Aria|Jenny/i.test(v.name)) || voices.find((v) => /^en/i.test(v.lang));
      if (en) u.voice = en;
      window.speechSynthesis.speak(u);
    } catch {}
  }

  function getEffectiveThreshold() {
    const base = CEFR_RANK[settings.cefrLevel] || 3;
    const offset = settings.sensitivity === 'fewer' ? 1 : settings.sensitivity === 'more' ? -1 : 0;
    return Math.min(6, Math.max(1, base + offset));
  }

  function isMidSentenceProperNoun(rawToken, isSentenceStart, hasLowercase) {
    if (!hasLowercase) return false;
    const stripped = rawToken.replace(/^["'“‘([—–-]+|[^a-zA-Z'’]+$/g, '');
    if (!stripped) return false;
    if (/^[A-Z][a-z]+['’]s$/.test(stripped)) return true;
    if (!isSentenceStart && /^[A-Z][a-z]+$/.test(stripped)) return true;
    return false;
  }

  function tryMatchPhrase(parts, startIdx) {
    const threshold = getEffectiveThreshold();
    for (const wordCount of [4, 3, 2]) {
      const endIdx = startIdx + (wordCount - 1) * 2;
      if (endIdx >= parts.length) continue;
      let broken = false;
      const exactWords = [];
      const lemmaWords = [];
      for (let w = 0; w < wordCount; w++) {
        const tok = parts[startIdx + w * 2];
        if (!tok || !tok.trim() || (w < wordCount - 1 && /[.!?,;:—–]$/.test(tok.trim()))) {
          broken = true;
          break;
        }
        const ex = cleanWord(tok);
        if (!ex) { broken = true; break; }
        const cands = getLemmaCandidates(ex);
        exactWords.push(ex);
        lemmaWords.push(w === 0 && cands.length ? cands[cands.length - 1] : ex);
      }
      if (broken) continue;
      const exKey = exactWords.join(' ');
      const lmKey = lemmaWords.join(' ');
      const hitKey = phrases[exKey] ? exKey : phrases[lmKey] ? lmKey : '';
      if (hitKey) {
        if (knownSet.has(hitKey)) return { spanEnd: endIdx, rawSpan: parts.slice(startIdx, endIdx + 1).join(''), skip: true, key: hitKey };
        const entry = phrases[hitKey];
        const wRank = CEFR_RANK[entry.l] || 3;
        const show = threshold >= 6 ? wRank >= 6 : wRank > threshold;
        return { spanEnd: endIdx, rawSpan: parts.slice(startIdx, endIdx + 1).join(''), key: hitKey, bangla: toSingleWord(entry.b), cefr: entry.l, show, isPhrase: true };
      }
    }
    return null;
  }

  function lookupLocal(raw, isProperNoun) {
    const clean = cleanWord(raw);
    if (!clean || clean.length < 3 || /\\d/.test(clean)) return null;
    if (isProperNoun || ignoredSet.has(clean)) return { key: clean, skip: true };

    const tries = getLemmaCandidates(clean);
    const threshold = getEffectiveThreshold();

    for (const k of tries) {
      if (knownSet.has(k) || ignoredSet.has(k) || skipSet.has(k)) return { key: k, skip: true };
      if (dict[k]) {
        const wRank = CEFR_RANK[dict[k].l] || 4;
        const shouldShow = threshold >= 6 ? wRank >= 6 : wRank > threshold;
        return { key: k, bangla: toSingleWord(dict[k].b), cefr: dict[k].l, show: shouldShow };
      }
      const cached = readCached(k);
      if (cached) {
        const wRank = CEFR_RANK[cached.l] || 4;
        const shouldShow = threshold >= 6 ? wRank >= 6 : wRank > threshold;
        return { key: k, bangla: cached.b, cefr: cached.l, show: shouldShow };
      }
      if (easySet.has(k)) return { key: k, skip: true };
    }

    const estCefr = estimateCefr(clean);
    const estRank = CEFR_RANK[estCefr] || 3;
    const worthFetching = threshold >= 6 ? estRank >= 6 : estRank > threshold;
    if (
      clean.length >= 4 &&
      worthFetching &&
      !easySet.has(clean) &&
      !skipSet.has(clean) &&
      !knownSet.has(clean) &&
      !ignoredSet.has(clean) &&
      !failedLookups.has(clean) &&
      !readCached(clean)
    ) {
      requestDynamicTranslation(clean, false);
      return { key: clean, pending: true };
    }
    return null;
  }

  function requestDynamicTranslation(word, isManual, cb) {
    if (!isManual && (pendingLookups.has(word) || failedLookups.has(word) || readCached(word) || knownSet.has(word))) {
      return;
    }
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
      if (cb) cb(null);
      return;
    }
    pendingLookups.add(word);

    chrome.runtime.sendMessage({ type: 'SUBGLOSS_TRANSLATE', word, manual: Boolean(isManual) }, (resp) => {
      pendingLookups.delete(word);
      if (chrome.runtime.lastError) {
        if (cb) cb(null);
        return;
      }
      if (resp && resp.bangla) {
        const single = toSingleWord(resp.bangla);
        if (single) {
          cachedWords[word] = { b: single, l: estimateCefr(word) };
          if (chrome.storage && chrome.storage.local) {
            chrome.storage.local.set({ cachedWords, cacheVersion: 4 });
          }
          scanAllSubtitles(true);
          lastWhisperKey = '';
          renderWhisperRibbon();
          if (cb) cb(single);
          return;
        }
      }
      if (!isManual) {
        failedLookups.add(word);
      }
      if (cb) cb(null);
    });
  }

  function applyRootStyles() {
    if (!document.documentElement) return;
    document.documentElement.style.setProperty('--subgloss-color', settings.translationColor);
    document.documentElement.style.setProperty('--subgloss-size', settings.translationFontSize + 'px');
  }

  function showOsdToast(text) {
    if (!document.body) return;
    let el = document.getElementById('subgloss-osd');
    if (!el) {
      el = document.createElement('div');
      el.id = 'subgloss-osd';
      el.className = 'subgloss-osd';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.opacity = '1';
    if (osdTimer) window.clearTimeout(osdTimer);
    osdTimer = window.setTimeout(() => {
      if (el) el.style.opacity = '0';
    }, 1350);
  }

  function closeLookupCard() {
    if (activeLookupCard) {
      activeLookupCard.remove();
      activeLookupCard = null;
    }
  }

  function markWordKnown(wordKey) {
    knownSet.add(wordKey);
    settings.knownWords = Array.from(knownSet);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ knownWords: settings.knownWords });
    }
    document.querySelectorAll('.subgloss-bn[data-word="' + wordKey + '"]').forEach((n) => n.remove());
    closeLookupCard();
    showOsdToast('Saved "' + wordKey + '" as known');
  }

  function ignoreCharacterName(wordKey) {
    ignoredSet.add(wordKey);
    settings.ignoredNames = Array.from(ignoredSet);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ ignoredNames: settings.ignoredNames });
    }
    document.querySelectorAll('.subgloss-bn[data-word="' + wordKey + '"]').forEach((n) => n.remove());
    closeLookupCard();
    showOsdToast('Ignored name "' + wordKey + '"');
  }

  function openWordLookupCard(wordKey, initialBangla, anchorEl) {
    closeLookupCard();
    if (!document.body) return;
    const card = document.createElement('div');
    card.className = 'subgloss-lookup-card';

    const title = document.createElement('div');
    title.className = 'subgloss-lookup-head';
    const cefrBadge = (dict[wordKey] && dict[wordKey].l) || (phrases[wordKey] && phrases[wordKey].l) || (readCached(wordKey) && readCached(wordKey).l) || estimateCefr(wordKey);
    title.textContent = wordKey + ' · ' + cefrBadge;

    const meaning = document.createElement('div');
    meaning.className = 'subgloss-lookup-bn';
    meaning.style.color = settings.translationColor;
    meaning.textContent = initialBangla || 'Looking up...';

    const actions = document.createElement('div');
    actions.className = 'subgloss-lookup-actions';

    const speakBtn = document.createElement('button');
    speakBtn.type = 'button';
    speakBtn.textContent = 'Speak';
    speakBtn.title = 'Pronounce in English';
    speakBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      speakEnglish(wordKey);
    });

    const knownBtn = document.createElement('button');
    knownBtn.type = 'button';
    knownBtn.textContent = 'Known';
    knownBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      markWordKnown(wordKey);
    });

    const ignoreBtn = document.createElement('button');
    ignoreBtn.type = 'button';
    ignoreBtn.textContent = 'Ignore';
    ignoreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      ignoreCharacterName(wordKey);
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeLookupCard();
    });

    actions.appendChild(speakBtn);
    actions.appendChild(knownBtn);
    actions.appendChild(ignoreBtn);
    actions.appendChild(closeBtn);
    card.appendChild(title);
    card.appendChild(meaning);
    card.appendChild(actions);

    document.body.appendChild(card);
    const rect = anchorEl.getBoundingClientRect();
    const left = Math.max(12, Math.min(window.innerWidth - 260, rect.left));
    const top = Math.max(12, rect.top - 92);
    card.style.left = left + 'px';
    card.style.top = top + 'px';
    activeLookupCard = card;

    if (!initialBangla) {
      const cHit = readCached(wordKey);
      const localFound = dict[wordKey] ? toSingleWord(dict[wordKey].b) : (phrases[wordKey] ? toSingleWord(phrases[wordKey].b) : (cHit ? cHit.b : ''));
      if (localFound) {
        meaning.textContent = localFound;
      } else {
        requestDynamicTranslation(wordKey, true, (bn) => {
          if (meaning.isConnected) {
            meaning.textContent = bn || 'Name / no Bangla gloss';
          }
        });
      }
    }
  }

  function createGlossSpan(match) {
    const [openB, closeB] = getBrackets(settings.bracketStyle);
    const span = document.createElement('span');
    span.className = 'subgloss-bn';
    span.textContent = ' ' + openB + match.bangla + closeB;
    span.style.color = settings.translationColor;
    span.style.fontSize = settings.translationFontSize + 'px';
    span.title = 'Click to pronounce, mark "' + match.key + '" known, or ignore';
    span.dataset.word = match.key;
    span.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      openWordLookupCard(match.key, match.bangla, span);
    });
    return span;
  }

  function buildAnnotatedFragment(rawText) {
    const parts = rawText.split(/(\\s+)/);
    const hasLowercase = /[a-z]/.test(rawText);
    let changed = false;
    let hasPending = false;
    let atSentenceStart = true;
    const frag = document.createDocumentFragment();

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part.trim()) {
        frag.appendChild(document.createTextNode(part));
        continue;
      }

      // 1. Multi-word idiom / phrasal verb match first
      const phraseHit = tryMatchPhrase(parts, i);
      if (phraseHit) {
        if (!phraseHit.skip && phraseHit.show && phraseHit.bangla) {
          changed = true;
          frag.appendChild(document.createTextNode(phraseHit.rawSpan));
          frag.appendChild(createGlossSpan(phraseHit));
        } else {
          frag.appendChild(document.createTextNode(phraseHit.rawSpan));
        }
        atSentenceStart = /[.!?…:—–]["'”’)\\]]*$/.test(phraseHit.rawSpan.trim());
        i = phraseHit.spanEnd;
        continue;
      }

      const properNoun = isMidSentenceProperNoun(part, atSentenceStart, hasLowercase);
      const match = lookupLocal(part, properNoun);
      const cleanKey = cleanWord(part);

      if (match && match.pending) {
        hasPending = true;
      }

      if (match && !match.skip && !match.pending && match.show && match.bangla) {
        changed = true;
        frag.appendChild(document.createTextNode(part));
        frag.appendChild(createGlossSpan(match));
      } else if (cleanKey.length >= 4 && !/\\d/.test(cleanKey)) {
        const wordSpan = document.createElement('span');
        wordSpan.className = 'subgloss-word';
        wordSpan.textContent = part;
        wordSpan.addEventListener('click', (e) => {
          e.stopPropagation();
          e.preventDefault();
          const cHit = readCached(cleanKey);
          const knownBn = dict[cleanKey] ? toSingleWord(dict[cleanKey].b) : (cHit ? cHit.b : '');
          openWordLookupCard(cleanKey, knownBn, wordSpan);
        });
        frag.appendChild(wordSpan);
      } else {
        frag.appendChild(document.createTextNode(part));
      }

      atSentenceStart = /[.!?…:—–]["'”’)\\]]*$/.test(part.trim());
    }
    return { frag, changed, hasPending };
  }

  function collectTextNodes(el) {
    const nodes = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    let current = walker.nextNode();
    while (current) {
      const parent = current.parentElement;
      if (
        parent &&
        !parent.closest('.subgloss-bn') &&
        !parent.closest('.subgloss-word') &&
        current.nodeValue &&
        current.nodeValue.trim().length > 0
      ) {
        nodes.push(current);
      }
      current = walker.nextNode();
    }
    return nodes;
  }

  function getCleanSubtitleText(el) {
    const clone = el.cloneNode(true);
    clone.querySelectorAll('.subgloss-bn').forEach((n) => n.remove());
    return (clone.textContent || '').trim();
  }

  function stripElementAnnotations(el) {
    el.querySelectorAll('.subgloss-bn').forEach((n) => n.remove());
    el.querySelectorAll('.subgloss-word').forEach((w) => {
      w.replaceWith(document.createTextNode(w.textContent || ''));
    });
    el.normalize();
  }

  function processDomElement(el, forceReprocess) {
    if (!el) return false;
    if (
      el.classList &&
      (el.classList.contains('subgloss-bn') ||
        el.classList.contains('subgloss-word') ||
        el.classList.contains('subgloss-native-overlay') ||
        el.classList.contains('subgloss-whisper-ribbon') ||
        el.closest('.subgloss-whisper-ribbon') ||
        el.closest('.subgloss-freeze-bar'))
    ) {
      return false;
    }

    if (!settings.autoActivate) {
      if (el.querySelector('.subgloss-bn, .subgloss-word')) {
        isMutating = true;
        try {
          stripElementAnnotations(el);
          delete el.dataset.subglossDone;
        } finally {
          isMutating = false;
        }
      }
      return false;
    }

    if (el.children && el.children.length > 0) {
      const hasBlockChild = Array.from(el.children).some(
        (c) => (!c.classList || (!c.classList.contains('subgloss-bn') && !c.classList.contains('subgloss-word'))) && !INLINE_SUB_TAGS.has(c.tagName)
      );
      if (hasBlockChild) return false;
    }

    const cleanText = getCleanSubtitleText(el);
    if (!cleanText || cleanText.length < 3 || cleanText.length > 360) return false;
    if (/^[\\d:\\/\\s.-]+$/.test(cleanText)) return false;

    const alreadyProcessed =
      (el.dataset.subglossDone === cleanText || el.dataset.subglossPending === cleanText) &&
      Boolean(el.querySelector('.subgloss-bn, .subgloss-word'));
    if (!forceReprocess && alreadyProcessed) {
      return true;
    }

    isMutating = true;
    try {
      if (el.querySelector('.subgloss-bn, .subgloss-word')) {
        stripElementAnnotations(el);
      }

      const textNodes = collectTextNodes(el);
      let anyTouched = false;
      let anyPending = false;
      for (const tNode of textNodes) {
        const { frag, changed, hasPending } = buildAnnotatedFragment(tNode.nodeValue || '');
        if (hasPending) anyPending = true;
        if ((changed || frag.querySelector('.subgloss-word')) && tNode.parentNode) {
          tNode.parentNode.replaceChild(frag, tNode);
          anyTouched = true;
        }
      }

      if (anyTouched) {
        if (!anyPending) {
          el.dataset.subglossDone = cleanText;
          delete el.dataset.subglossPending;
        } else {
          el.dataset.subglossPending = cleanText;
          delete el.dataset.subglossDone;
        }
        return true;
      }
    } finally {
      isMutating = false;
    }
    return false;
  }

  function queryAllDeep(root, selector, out = []) {
    try {
      root.querySelectorAll(selector).forEach((el) => out.push(el));
    } catch {}
    const all = root.querySelectorAll ? root.querySelectorAll('*') : [];
    for (let i = 0; i < all.length; i++) {
      if (all[i].shadowRoot) {
        queryAllDeep(all[i].shadowRoot, selector, out);
      }
    }
    return out;
  }

  function findOverlayCandidatesNearVideos() {
    const found = [];
    const videos = queryAllDeep(document, 'video');
    videos.forEach((video) => {
      const vRect = video.getBoundingClientRect();
      if (vRect.width < 180 || vRect.height < 110) return;

      let root = video.parentElement;
      for (let depth = 0; depth < 5; depth++) {
        if (root && root.parentElement && root.parentElement !== document.body && root.parentElement !== document.documentElement) {
          const pRect = root.parentElement.getBoundingClientRect();
          if (pRect.width <= vRect.width * 1.25 && pRect.height <= vRect.height * 1.35) {
            root = root.parentElement;
          }
        }
      }
      if (!root) return;

      const candidates = root.querySelectorAll('div, span, p');
      candidates.forEach((el) => {
        if (el.closest('button, a, nav, menu, [role="menu"], [role="slider"], [role="button"]')) return;
        if (
          el.classList.contains('subgloss-bn') ||
          el.classList.contains('subgloss-word') ||
          el.closest('.subgloss-native-overlay') ||
          el.closest('.subgloss-whisper-ribbon') ||
          el.closest('.subgloss-scan-guide')
        ) return;
        const hasBlockChild = Array.from(el.children).some(
          (c) => !c.classList.contains('subgloss-bn') && !c.classList.contains('subgloss-word') && !INLINE_SUB_TAGS.has(c.tagName)
        );
        if (hasBlockChild) return;

        const txt = (el.textContent || '').trim();
        if (txt.length < 4 || txt.length > 280) return;
        if (/^[\\d:\\/\\s.-]+$/.test(txt)) return;
        if (!/[a-zA-Z]{4,}/.test(txt)) return;

        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        const inVideoX = r.left >= vRect.left - 16 && r.right <= vRect.right + 16;
        const inLowerRegion = r.top >= vRect.top + vRect.height * 0.25 && r.bottom <= vRect.bottom + 8;
        if (inVideoX && inLowerRegion) {
          found.push(el);
        }
      });
    });
    return found;
  }

  function getOverlayHost() {
    return document.fullscreenElement || document.body || document.documentElement;
  }

  function positionFixedNativeOverlay(overlay, video) {
    if (!overlay || !video) return;
    const r = video.getBoundingClientRect();
    if (r.width < 120 || r.height < 80) return;
    overlay.style.left = Math.round(r.left) + 'px';
    overlay.style.width = Math.round(r.width) + 'px';
    overlay.style.top = Math.round(r.top + r.height * 0.84) + 'px';
  }

  function ensureNativeOverlay(video) {
    const host = getOverlayHost();
    if (!host) return null;
    let overlay = nativeOverlays.get(video);
    if (overlay && overlay.isConnected && overlay.parentElement === host) {
      positionFixedNativeOverlay(overlay, video);
      return overlay;
    }
    if (overlay) overlay.remove();

    overlay = document.createElement('div');
    overlay.className = 'subgloss-native-overlay';
    host.appendChild(overlay);
    positionFixedNativeOverlay(overlay, video);
    nativeOverlays.set(video, overlay);
    return overlay;
  }

  function renderNativeTrackCue(video, track) {
    const overlay = ensureNativeOverlay(video);
    if (!overlay) return;

    if (!settings.autoActivate || !track.activeCues || track.activeCues.length === 0) {
      overlay.style.display = 'none';
      overlay.textContent = '';
      return;
    }

    const lines = Array.from(track.activeCues)
      .map((c) => String(c.text || '').replace(/<[^>]+>/g, '').trim())
      .filter(Boolean);

    if (lines.length === 0) {
      overlay.style.display = 'none';
      return;
    }

    isMutating = true;
    try {
      positionFixedNativeOverlay(overlay, video);
      overlay.textContent = '';
      const box = document.createElement('div');
      box.className = 'subgloss-native-box';
      lines.forEach((line, idx) => {
        if (idx > 0) box.appendChild(document.createElement('br'));
        const { frag } = buildAnnotatedFragment(line);
        box.appendChild(frag);
      });
      overlay.appendChild(box);
      overlay.style.display = 'flex';
    } finally {
      isMutating = false;
    }
  }

  function hookVideoTextTracks() {
    const videos = queryAllDeep(document, 'video');
    videos.forEach((video) => {
      const tracks = Array.from(video.textTracks || []);
      tracks.forEach((track) => {
        if (track.kind !== 'subtitles' && track.kind !== 'captions' && track.kind !== '') return;

        if (!hookedTracks.has(track)) {
          hookedTracks.add(track);
          track.addEventListener('cuechange', () => {
            if (hijackedTracks.has(track) && settings.autoActivate) {
              renderNativeTrackCue(video, track);
            }
          });
        }

        if (settings.autoActivate && track.mode === 'showing') {
          hijackedTracks.add(track);
          track.mode = 'hidden';
        }

        if (hijackedTracks.has(track)) {
          if (!settings.autoActivate) {
            track.mode = 'showing';
            hijackedTracks.delete(track);
            const ov = nativeOverlays.get(video);
            if (ov) ov.style.display = 'none';
          } else {
            renderNativeTrackCue(video, track);
          }
        }
      });

      if (!hookedVideos.has(video)) {
        hookedVideos.add(video);
        if (video.textTracks) {
          video.textTracks.addEventListener('addtrack', () => hookVideoTextTracks());
          video.textTracks.addEventListener('change', () => hookVideoTextTracks());
        }
      }
    });
  }

  function scanAllSubtitles(forceReprocess = false) {
    if (isMutating) return;

    const selectorNodes = queryAllDeep(document, CAPTION_SELECTORS.join(','));
    selectorNodes.forEach((el) => processDomElement(el, forceReprocess));

    const heuristicNodes = findOverlayCandidatesNearVideos();
    heuristicNodes.forEach((el) => processDomElement(el, forceReprocess));

    hookVideoTextTracks();
  }

  // SubGloss v3.7 Universal Streaming Engine:
  // 1. Live 100% Offline Hardsub Pixel OCR across any anime/movie site & multi-level cross-origin iframes
  // 2. Canvas/ASS/VTT & Hidden-Track Whisper Ribbon (libass / SubtitlesOctopus / HLS segments)
  // 3. Draggable & Shiftable Hardsub Ribbon + Visual OCR Scan-Band Guide Box
  // 4. Alt+G Freeze-Frame Quick Lookup
  let capturedTrackCues = [];
  let capturedTrackUrl = '';
  let whisperRibbonEl = null;
  let scanGuideEl = null;
  let freezeBarEl = null;
  let lastWhisperKey = '';
  let lastOcrText = '';
  let ocrInFlight = false;
  let lastIframeRect = null;
  let lastIframeRectTs = 0;
  let positionPreviewUntil = 0;
  let scanGuideUntil = 0;
  let isDraggingRibbon = false;

  function parseExtTimestamp(raw) {
    const clean = String(raw || '').trim().replace(',', '.');
    const parts = clean.split(':').map(Number);
    if (parts.some((n) => Number.isNaN(n))) return 0;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] || 0;
  }

  function parseCapturedSubtitles(rawText) {
    const norm = String(rawText || '').replace(/^\\uFEFF/, '').replace(/\\r\\n?/g, '\\n').trim();
    const out = [];
    if (/^Dialogue:/im.test(norm)) {
      norm.split('\\n').forEach((line) => {
        if (!/^Dialogue:/i.test(line.trim())) return;
        const fields = line.replace(/^Dialogue:\\s*/i, '').split(',');
        if (fields.length < 10) return;
        const start = parseExtTimestamp(fields[1]);
        const end = Math.max(start + 0.5, parseExtTimestamp(fields[2]));
        const text = fields.slice(9).join(',').replace(/\\{[^}]*\\}/g, '').replace(/\\\\N|\\\\n/g, ' ').trim();
        if (text) out.push({ start, end, text });
      });
      return out;
    }
    if (norm.includes('-->')) {
      norm.replace(/^WEBVTT[^\\n]*\\n+/i, '').split(/\\n{2,}/).forEach((blk) => {
        const lines = blk.split('\\n').map((l) => l.trim()).filter(Boolean);
        const tIdx = lines.findIndex((l) => l.includes('-->'));
        if (tIdx === -1) return;
        const [sRaw, eRawRest] = lines[tIdx].split('-->');
        const eRaw = String(eRawRest || '').trim().split(/\\s+/)[0];
        const start = parseExtTimestamp(sRaw);
        const end = Math.max(start + 0.5, parseExtTimestamp(eRaw));
        const text = lines.slice(tIdx + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\\{[^}]+\\}/g, '').trim();
        if (text) out.push({ start, end, text });
      });
    }
    return out;
  }

  function looksEnglishCueSet(cues) {
    if (!cues || !cues.length) return false;
    const sample = cues.slice(0, 25).map((c) => c.text).join(' ');
    const latin = (sample.match(/[a-zA-Z]/g) || []).length;
    const nonAscii = (sample.match(/[^\\x00-\\x7F]/g) || []).length;
    return latin >= 12 && latin >= nonAscii * 1.4;
  }

  function mergeCapturedCues(url, cues) {
    if (!looksEnglishCueSet(cues)) return false;
    const isSegment = cues.length <= 40;
    if (!isSegment && url && url !== capturedTrackUrl) {
      capturedTrackUrl = url;
      capturedTrackCues = cues;
      return true;
    }
    const existing = new Set(capturedTrackCues.map((c) => Math.round(c.start * 10) + '|' + c.text));
    let added = 0;
    for (const c of cues) {
      const k = Math.round(c.start * 10) + '|' + c.text;
      if (!existing.has(k)) {
        existing.add(k);
        capturedTrackCues.push(c);
        added++;
      }
    }
    if (capturedTrackCues.length > 4000) {
      capturedTrackCues = capturedTrackCues.slice(-3000);
    }
    return added > 0;
  }

  function getActiveVideoEl() {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const vids = queryAllDeep(document, 'video').filter((v) => {
      const r = v.getBoundingClientRect();
      if (r.width < 180 || r.height < 100) return false;
      const inView = r.bottom > 20 && r.top < vh - 20 && r.right > 20 && r.left < vw - 20;
      if (!inView) return false;
      const cs = window.getComputedStyle(v);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity || 1) > 0.05;
    });
    if (!vids.length) return null;
    vids.sort((a, b) => {
      const playingDiff = Number(!b.paused) - Number(!a.paused);
      if (playingDiff !== 0) return playingDiff;
      const readyDiff = Number(b.readyState >= 1) - Number(a.readyState >= 1);
      if (readyDiff !== 0) return readyDiff;
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      return rb.width * rb.height - ra.width * ra.height;
    });
    return vids[0];
  }

  function clampNum(v, min, max, fallback) {
    const n = Number(v);
    if (Number.isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function applyRibbonPosition(ribbon, video) {
    if (!ribbon) return;
    const v = video || getActiveVideoEl();
    if (!v) return;
    const vr = v.getBoundingClientRect();
    if (vr.width < 120 || vr.height < 80) return;
    const rx = clampNum(settings.ribbonX, 10, 90, 50);
    const ry = clampNum(settings.ribbonY, 8, 92, 74);
    ribbon.style.left = Math.round(vr.left + (vr.width * rx) / 100) + 'px';
    ribbon.style.top = Math.round(vr.top + (vr.height * ry) / 100) + 'px';
    ribbon.style.maxWidth = Math.max(200, Math.round(vr.width * 0.92)) + 'px';
  }

  function ensureWhisperRibbon(video) {
    const host = getOverlayHost();
    if (!video || !host) return null;
    if (whisperRibbonEl && whisperRibbonEl.isConnected && whisperRibbonEl.parentElement === host) {
      applyRibbonPosition(whisperRibbonEl, video);
      return whisperRibbonEl;
    }
    if (whisperRibbonEl) whisperRibbonEl.remove();
    whisperRibbonEl = document.createElement('div');
    whisperRibbonEl.className = 'subgloss-whisper-ribbon';
    host.appendChild(whisperRibbonEl);
    applyRibbonPosition(whisperRibbonEl, video);
    return whisperRibbonEl;
  }

  function attachRibbonDragHandle(ribbon, handleEl) {
    handleEl.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const video = getActiveVideoEl();
      if (!video) return;
      const vRect = video.getBoundingClientRect();
      if (vRect.width <= 0 || vRect.height <= 0) return;

      isDraggingRibbon = true;
      ribbon.classList.add('subgloss-dragging');
      try {
        handleEl.setPointerCapture(ev.pointerId);
      } catch {}

      let finalX = clampNum(settings.ribbonX, 10, 90, 50);
      let finalY = clampNum(settings.ribbonY, 8, 92, 74);

      const onMove = (me) => {
        const px = ((me.clientX - vRect.left) / vRect.width) * 100;
        const py = ((me.clientY - vRect.top) / vRect.height) * 100;
        finalX = Math.round(clampNum(px, 10, 90, 50));
        finalY = Math.round(clampNum(py, 8, 92, 74));
        ribbon.style.left = Math.round(vRect.left + (vRect.width * finalX) / 100) + 'px';
        ribbon.style.top = Math.round(vRect.top + (vRect.height * finalY) / 100) + 'px';
      };

      const onUp = () => {
        isDraggingRibbon = false;
        ribbon.classList.remove('subgloss-dragging');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        settings.ribbonX = finalX;
        settings.ribbonY = finalY;
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ ribbonX: finalX, ribbonY: finalY });
        }
        showOsdToast('Hardsub position saved (' + finalX + '%, ' + finalY + '%)');
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  }

  function extractHardHitsFromLine(combined) {
    const tokens = String(combined || '').split(/\\s+/);
    const hardHits = [];
    const seen = new Set();
    const hasLower = /[a-z]/.test(combined);
    let atStart = true;

    tokens.forEach((raw) => {
      const isProper = isMidSentenceProperNoun(raw, atStart, hasLower);
      atStart = /[.!?…:—–]["'”’)\\]]*$/.test(raw);
      const clean = cleanWord(raw);
      if (!clean || clean.length < 4 || knownSet.has(clean) || ignoredSet.has(clean) || easySet.has(clean) || seen.has(clean)) {
        return;
      }
      const hit = lookupLocal(raw, isProper);
      if (hit && !hit.skip && hit.show && hit.bangla) {
        seen.add(hit.key);
        hardHits.push({ word: hit.key, bangla: toSingleWord(hit.bangla) });
      }
    });
    return hardHits;
  }

  function renderWhisperRibbon() {
    if (isDraggingRibbon) return;
    const video = getActiveVideoEl();
    if (!video) {
      if (whisperRibbonEl) whisperRibbonEl.style.display = 'none';
      return;
    }

    const now = Date.now();
    const showPreview = now < positionPreviewUntil;

    let combinedText = '';
    if (settings.autoActivate && settings.hardsubOcr && lastOcrText) {
      combinedText = lastOcrText;
    } else if (
      settings.autoActivate &&
      settings.hardsubRibbon !== false &&
      !document.querySelector('.subgloss-bn')
    ) {
      if (capturedTrackCues.length > 0) {
        const t = video.currentTime || 0;
        const active = capturedTrackCues.filter((c) => t >= c.start && t <= c.end);
        if (active.length) {
          combinedText = active.map((c) => c.text).join(' ');
        }
      }
      if (!combinedText && video.textTracks && video.textTracks.length > 0) {
        const tracks = Array.from(video.textTracks);
        for (const tr of tracks) {
          if (tr.activeCues && tr.activeCues.length > 0 && (!tr.language || /^en/i.test(tr.language))) {
            const cueTxt = Array.from(tr.activeCues)
              .map((c) => String(c.text || '').replace(/<[^>]+>/g, '').trim())
              .filter(Boolean)
              .join(' ');
            if (/[a-zA-Z]{4,}/.test(cueTxt)) {
              combinedText = cueTxt;
              break;
            }
          }
        }
      }
    }

    const hardHits = combinedText ? extractHardHitsFromLine(combinedText) : [];
    const ribbon = ensureWhisperRibbon(video);
    if (!ribbon) return;

    if (!hardHits.length && !showPreview) {
      ribbon.style.display = 'none';
      lastWhisperKey = '';
      return;
    }

    const key = hardHits.length
      ? hardHits.map((h) => h.word + ':' + h.bangla).join('|') + '@' + settings.ribbonX + ',' + settings.ribbonY
      : '__preview__@' + settings.ribbonX + ',' + settings.ribbonY;

    if (key === lastWhisperKey && ribbon.style.display === 'flex') return;
    lastWhisperKey = key;

    const [openB, closeB] = getBrackets(settings.bracketStyle);
    ribbon.innerHTML = '';

    const dragBtn = document.createElement('button');
    dragBtn.type = 'button';
    dragBtn.className = 'subgloss-drag-handle';
    dragBtn.title = 'Drag to shift hardsub translation position';
    dragBtn.textContent = '⋮⋮';
    attachRibbonDragHandle(ribbon, dragBtn);
    ribbon.appendChild(dragBtn);

    if (hardHits.length) {
      hardHits.slice(0, 5).forEach((h) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'subgloss-whisper-chip';
        chip.title = 'Click to mark "' + h.word + '" as Known';

        const enSpan = document.createElement('span');
        enSpan.textContent = h.word + ' ';
        const bnSpan = document.createElement('span');
        bnSpan.className = 'subgloss-whisper-bn';
        bnSpan.textContent = openB + h.bangla + closeB;
        chip.appendChild(enSpan);
        chip.appendChild(bnSpan);

        chip.addEventListener('click', (ev) => {
          ev.stopPropagation();
          markWordKnown(h.word);
          lastWhisperKey = '';
          renderWhisperRibbon();
        });
        ribbon.appendChild(chip);
      });
    } else {
      const previewChip = document.createElement('div');
      previewChip.className = 'subgloss-whisper-chip';
      const enSpan = document.createElement('span');
      enSpan.textContent = 'Position Preview ';
      const bnSpan = document.createElement('span');
      bnSpan.className = 'subgloss-whisper-bn';
      bnSpan.textContent = openB + 'অনুবাদ' + closeB;
      previewChip.appendChild(enSpan);
      previewChip.appendChild(bnSpan);
      ribbon.appendChild(previewChip);
    }

    applyRibbonPosition(ribbon, video);
    ribbon.style.display = 'flex';
  }

  function renderScanGuideOverlay(video) {
    const v = video || getActiveVideoEl();
    if (!v || Date.now() >= scanGuideUntil) {
      if (scanGuideEl) scanGuideEl.style.display = 'none';
      return;
    }
    const host = getOverlayHost();
    if (!host) return;
    if (!scanGuideEl || !scanGuideEl.isConnected || scanGuideEl.parentElement !== host) {
      if (scanGuideEl) scanGuideEl.remove();
      scanGuideEl = document.createElement('div');
      scanGuideEl.className = 'subgloss-scan-guide';
      scanGuideEl.innerHTML = '<span>OCR Hardsub Scan Band</span>';
      host.appendChild(scanGuideEl);
    }
    const vr = v.getBoundingClientRect();
    if (vr.width < 120 || vr.height < 80) {
      scanGuideEl.style.display = 'none';
      return;
    }
    const scanTopPct = clampNum(settings.scanTop, 5, 82, 74) / 100;
    const scanHeightPct = clampNum(settings.scanHeight, 10, 36, 22) / 100;
    scanGuideEl.style.left = Math.round(vr.left + vr.width * 0.05) + 'px';
    scanGuideEl.style.top = Math.round(vr.top + vr.height * scanTopPct) + 'px';
    scanGuideEl.style.width = Math.round(vr.width * 0.9) + 'px';
    scanGuideEl.style.height = Math.round(vr.height * scanHeightPct) + 'px';
    scanGuideEl.style.display = 'flex';
  }

  // Recursive hop-by-hop parent iframe resolver so 1, 2, 3, or 5 nested cross-origin
  // anime/movie embed iframes ALL know their exact screen coordinates!
  function queryParentOffset(relLeft, relTop, cb) {
    if (window === window.top || document.fullscreenElement) {
      cb({
        rect: { left: relLeft, top: relTop, width: window.innerWidth, height: window.innerHeight },
        vw: window.innerWidth,
        vh: window.innerHeight,
      });
      return;
    }
    const reqId = 'sg_' + Math.random().toString(36).slice(2, 9);
    let done = false;
    const onMsg = (ev) => {
      if (!ev || !ev.data || ev.data.type !== 'SUBGLOSS_IFRAME_RECT' || ev.data.reqId !== reqId) return;
      done = true;
      window.removeEventListener('message', onMsg);
      cb({ rect: ev.data.rect, vw: ev.data.vw, vh: ev.data.vh });
    };
    window.addEventListener('message', onMsg);
    try {
      window.parent.postMessage({ type: 'SUBGLOSS_GET_IFRAME_RECT', reqId, relLeft, relTop }, '*');
    } catch {}
    window.setTimeout(() => {
      if (done) return;
      window.removeEventListener('message', onMsg);
      cb({
        rect: { left: relLeft, top: relTop, width: window.innerWidth, height: window.innerHeight },
        vw: window.innerWidth || 1280,
        vh: window.innerHeight || 720,
      });
    }, 180);
  }

  window.addEventListener('message', (ev) => {
    if (!ev || !ev.data || ev.data.type !== 'SUBGLOSS_GET_IFRAME_RECT') return;
    const iframes = queryAllDeep(document, 'iframe');
    for (const frame of iframes) {
      if (frame.contentWindow === ev.source) {
        const r = frame.getBoundingClientRect();
        const nextLeft = r.left + Number(ev.data.relLeft || 0);
        const nextTop = r.top + Number(ev.data.relTop || 0);
        queryParentOffset(nextLeft, nextTop, (resolved) => {
          try {
            ev.source.postMessage(
              {
                type: 'SUBGLOSS_IFRAME_RECT',
                reqId: ev.data.reqId,
                rect: resolved.rect,
                vw: resolved.vw,
                vh: resolved.vh,
              },
              '*'
            );
          } catch {}
        });
        break;
      }
    }
  });

  function requestParentIframeRect() {
    return new Promise((resolve) => {
      if (window === window.top || document.fullscreenElement) {
        resolve({
          rect: { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight },
          vw: window.innerWidth,
          vh: window.innerHeight,
        });
        return;
      }
      const now = Date.now();
      if (lastIframeRect && now - lastIframeRectTs < 1500) {
        resolve(lastIframeRect);
        return;
      }
      queryParentOffset(0, 0, (resolved) => {
        lastIframeRect = resolved;
        lastIframeRectTs = Date.now();
        resolve(resolved);
      });
    });
  }

  async function computeHardsubCrop(video) {
    const vr = video.getBoundingClientRect();
    if (vr.width < 180 || vr.height < 100) return null;

    const frameInfo = await requestParentIframeRect();
    const topVw = Math.max(1, frameInfo.vw || window.innerWidth || 1280);
    const topVh = Math.max(1, frameInfo.vh || window.innerHeight || 720);

    const absLeft = (frameInfo.rect ? frameInfo.rect.left : 0) + vr.left;
    const absTop = (frameInfo.rect ? frameInfo.rect.top : 0) + vr.top;

    if (absTop + vr.height < 40 || absTop > topVh - 40) return null;

    const scanTopPct = clampNum(settings.scanTop, 5, 82, 74) / 100;
    const scanHeightPct = clampNum(settings.scanHeight, 10, 36, 22) / 100;

    const bandLeft = Math.max(0, absLeft + vr.width * 0.05);
    const bandRight = Math.min(topVw, absLeft + vr.width * 0.95);
    const bandTop = Math.max(0, absTop + vr.height * scanTopPct);
    const bandBottom = Math.min(topVh, bandTop + vr.height * scanHeightPct);

    if (bandRight - bandLeft < 60 || bandBottom - bandTop < 20) return null;

    return {
      left: bandLeft / topVw,
      top: bandTop / topVh,
      width: (bandRight - bandLeft) / topVw,
      height: (bandBottom - bandTop) / topVh,
    };
  }

  let directCaptureCanvas = null;
  let directCaptureCtx = null;

  function tryDirectVideoCapture(video) {
    try {
      const vw = video.videoWidth || 0;
      const vh = video.videoHeight || 0;
      if (vw < 160 || vh < 90 || video.readyState < 2) return null;
      const scanTopPct = clampNum(settings.scanTop, 5, 82, 74) / 100;
      const scanHeightPct = clampNum(settings.scanHeight, 10, 36, 22) / 100;
      const sx = Math.floor(vw * 0.05);
      const sw = Math.max(60, Math.floor(vw * 0.9));
      const sy = Math.floor(vh * scanTopPct);
      const sh = Math.max(24, Math.min(vh - sy, Math.floor(vh * scanHeightPct)));
      if (sw < 40 || sh < 20) return null;

      const scale = sw < 560 ? 1.5 : sw > 960 ? 960 / sw : 1;
      const outW = Math.max(64, Math.min(960, Math.round(sw * scale)));
      const outH = Math.max(32, Math.min(320, Math.round(sh * scale)));

      if (!directCaptureCanvas) {
        directCaptureCanvas = document.createElement('canvas');
        directCaptureCtx = directCaptureCanvas.getContext('2d', { willReadFrequently: true });
      }
      if (!directCaptureCtx) return null;
      directCaptureCanvas.width = outW;
      directCaptureCanvas.height = outH;
      directCaptureCtx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
      // Throws SecurityError on cross-origin tainted video -> cleanly falls back to captureVisibleTab
      return directCaptureCanvas.toDataURL('image/jpeg', 0.88);
    } catch {
      return null;
    }
  }

  function computeRibbonExcludeRect(video) {
    if (!whisperRibbonEl || whisperRibbonEl.style.display === 'none' || !whisperRibbonEl.isConnected) return null;
    const vr = video.getBoundingClientRect();
    const rr = whisperRibbonEl.getBoundingClientRect();
    if (rr.width <= 0 || rr.height <= 0 || vr.width <= 0 || vr.height <= 0) return null;
    const scanTopPct = clampNum(settings.scanTop, 5, 82, 74) / 100;
    const scanHeightPct = clampNum(settings.scanHeight, 10, 36, 22) / 100;
    const bandLeft = vr.left + vr.width * 0.05;
    const bandWidth = vr.width * 0.9;
    const bandTop = vr.top + vr.height * scanTopPct;
    const bandHeight = vr.height * scanHeightPct;
    if (rr.right < bandLeft || rr.left > bandLeft + bandWidth || rr.bottom < bandTop || rr.top > bandTop + bandHeight) {
      return null;
    }
    const left = Math.max(0, (rr.left - bandLeft) / bandWidth);
    const top = Math.max(0, (rr.top - bandTop) / bandHeight);
    const right = Math.min(1, (rr.right - bandLeft) / bandWidth);
    const bottom = Math.min(1, (rr.bottom - bandTop) / bandHeight);
    if (right <= left || bottom <= top) return null;
    return { left, top, width: right - left, height: bottom - top };
  }

  let lastOcrError = '';

  async function runHardsubOcrTick(force) {
    if (!force && (!settings.autoActivate || !settings.hardsubOcr || document.hidden)) return { ok: false, skipped: true };
    if (ocrInFlight) return { ok: true, skipped: true };
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) return { ok: false, error: 'Extension context lost — refresh tab.' };

    const video = getActiveVideoEl();
    if (!video) return { ok: false, error: 'No video found on this frame.' };

    const directDataUrl = tryDirectVideoCapture(video);
    const crop = directDataUrl ? null : await computeHardsubCrop(video);
    if (!directDataUrl && !crop) return { ok: false, error: 'Video not visible in viewport.' };
    const excludeRect = directDataUrl ? null : computeRibbonExcludeRect(video);

    ocrInFlight = true;
    try {
      const resp = await new Promise((resolve) => {
        chrome.runtime.sendMessage(
          { type: 'SUBGLOSS_CAPTURE_AND_OCR', crop, directDataUrl, excludeRect, force: Boolean(force) },
          (r) => {
            if (chrome.runtime.lastError) {
              resolve({ ok: false, error: chrome.runtime.lastError.message });
              return;
            }
            resolve(r || { ok: false, error: 'No OCR reply' });
          }
        );
      });

      if (resp && resp.ok) {
        lastOcrError = '';
        if (!resp.skipped) {
          const cleanText = String(resp.text || '').trim();
          if (cleanText !== lastOcrText || force) {
            lastOcrText = cleanText;
            lastWhisperKey = '';
            renderWhisperRibbon();
          }
        }
        return { ok: true, text: lastOcrText, skipped: Boolean(resp.skipped) };
      } else if (resp && resp.error) {
        if (resp.error !== lastOcrError) {
          lastOcrError = resp.error;
          if (force) showOsdToast('Hardsub OCR: ' + resp.error);
        }
        return { ok: false, error: resp.error };
      }
      return { ok: false, error: 'OCR failed' };
    } finally {
      ocrInFlight = false;
    }
  }

  function closeFreezeBar(resumeVideo) {
    if (freezeBarEl) {
      freezeBarEl.remove();
      freezeBarEl = null;
    }
    if (resumeVideo) {
      const v = getActiveVideoEl();
      if (v && v.paused) v.play().catch(() => {});
    }
  }

  function openFreezeGlossBar() {
    if (freezeBarEl) {
      closeFreezeBar(true);
      return;
    }
    const video = getActiveVideoEl();
    if (video && !video.paused) video.pause();

    const bar = document.createElement('div');
    bar.className = 'subgloss-freeze-bar';
    bar.addEventListener('click', (e) => e.stopPropagation());
    bar.innerHTML =
      '<div class="subgloss-freeze-head"><span>Freeze-Frame Hardsub Lookup (Alt+G)</span><button type="button" class="sg-f-close">Resume (Esc)</button></div>' +
      '<div class="subgloss-freeze-row"><input type="text" class="sg-f-input" placeholder="Type any burned-in English word on screen..." /><button type="button" class="sg-f-go">Gloss</button></div>' +
      '<div class="subgloss-freeze-res"></div>';

    const input = bar.querySelector('.sg-f-input');
    const goBtn = bar.querySelector('.sg-f-go');
    const resBox = bar.querySelector('.subgloss-freeze-res');
    bar.querySelector('.sg-f-close').addEventListener('click', () => closeFreezeBar(true));

    const runManualWord = () => {
      const word = cleanWord(String(input.value || ''));
      if (!word || word.length < 2) return;
      resBox.textContent = 'Looking up "' + word + '"...';
      const local = dict[word];
      const showRes = (bn) => {
        if (!bn) {
          resBox.textContent = 'No Bangla match found for "' + word + '".';
          return;
        }
        const single = toSingleWord(bn);
        resBox.innerHTML = '';
        const spanWrap = document.createElement('span');
        const strong = document.createElement('strong');
        strong.textContent = word;
        const sep = document.createTextNode(' · ');
        const bnEl = document.createElement('span');
        bnEl.className = 'subgloss-whisper-bn';
        bnEl.textContent = single;
        spanWrap.appendChild(strong);
        spanWrap.appendChild(sep);
        spanWrap.appendChild(bnEl);

        const knownBtn = document.createElement('button');
        knownBtn.type = 'button';
        knownBtn.className = 'sg-f-known';
        knownBtn.textContent = 'Mark Known';
        knownBtn.addEventListener('click', () => {
          markWordKnown(word);
        });
        resBox.appendChild(spanWrap);
        resBox.appendChild(knownBtn);
      };
      const cHit = readCached(word);
      if (local && local.b) {
        showRes(local.b);
      } else if (cHit && cHit.b) {
        showRes(cHit.b);
      } else {
        requestDynamicTranslation(word, true, (bn) => showRes(bn));
      }
    };

    goBtn.addEventListener('click', runManualWord);
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') runManualWord();
      if (e.key === 'Escape') closeFreezeBar(true);
    });

    document.body.appendChild(bar);
    freezeBarEl = bar;
    window.setTimeout(() => input.focus(), 30);
  }

  window.addEventListener('message', (ev) => {
    if (!ev || !ev.data || ev.data.type !== 'SUBGLOSS_TRACK_CAPTURED') return;
    const cues = parseCapturedSubtitles(ev.data.text);
    if (cues.length > 0 && mergeCapturedCues(ev.data.url || '', cues)) {
      renderWhisperRibbon();
    }
  });

  function startEngine() {
    applyRootStyles();

    // Alt+S: toggle SubGloss ON/OFF | Alt+H: toggle Live On-Device Hardsub OCR | Alt+G: Freeze-Frame Lookup
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && freezeBarEl) {
        closeFreezeBar(true);
        return;
      }
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      if (k === 's') {
        e.preventDefault();
        settings.autoActivate = !settings.autoActivate;
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ autoActivate: settings.autoActivate });
        }
        closeLookupCard();
        scanAllSubtitles(true);
        renderWhisperRibbon();
        showOsdToast(settings.autoActivate ? 'SubGloss ON' : 'SubGloss OFF');
      } else if (k === 'h') {
        e.preventDefault();
        settings.hardsubOcr = !settings.hardsubOcr;
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ hardsubOcr: settings.hardsubOcr });
        }
        if (settings.hardsubOcr) {
          lastOcrText = '';
          if (chrome.runtime && chrome.runtime.sendMessage) {
            chrome.runtime.sendMessage({ type: 'SUBGLOSS_OCR_RESET' }, () => void chrome.runtime.lastError);
          }
          showOsdToast('Live Hardsub OCR ON (reading burned-in subs locally)');
          void runHardsubOcrTick(true);
        } else {
          lastOcrText = '';
          renderWhisperRibbon();
          showOsdToast('Live Hardsub OCR OFF');
        }
      } else if (k === 'g') {
        e.preventDefault();
        openFreezeGlossBar();
      }
    });

    document.addEventListener('click', () => closeLookupCard());

    const observer = new MutationObserver(() => {
      if (!isMutating) scanAllSubtitles(false);
    });

    const target = document.documentElement || document;
    observer.observe(target, {
      childList: true,
      subtree: true,
      characterData: true
    });

    const syncPositions = () => {
      const v = getActiveVideoEl();
      if (v) {
        if (whisperRibbonEl && whisperRibbonEl.isConnected) {
          ensureWhisperRibbon(v);
        }
        const ov = nativeOverlays.get(v);
        if (ov && ov.isConnected) {
          positionFixedNativeOverlay(ov, v);
        }
        renderScanGuideOverlay(v);
      } else if (scanGuideEl) {
        scanGuideEl.style.display = 'none';
      }
    };
    window.addEventListener('scroll', syncPositions, true);
    window.addEventListener('resize', syncPositions);
    document.addEventListener('fullscreenchange', () => {
      lastIframeRect = null;
      syncPositions();
      renderWhisperRibbon();
    });

    window.setInterval(() => {
      if (document.querySelector('video') || document.querySelector(CAPTION_SELECTORS.join(','))) {
        scanAllSubtitles(false);
        syncPositions();
        renderWhisperRibbon();
      }
    }, 300);

    // Live On-Device Hardsub Pixel OCR polling loop (gated by pixel-diff inside offscreen worker)
    window.setInterval(() => {
      if (settings.autoActivate && settings.hardsubOcr) {
        void runHardsubOcrTick(false);
      }
    }, 850);

    // Respond to Popup "Scan Hardsub Now" & Status checks ONLY from frames that hold an active <video>
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (!msg || typeof msg.type !== 'string') return false;
        const video = getActiveVideoEl();
        if (!video) return false;

        if (msg.type === 'SUBGLOSS_GET_STATUS') {
          sendResponse({
            ok: true,
            hasVideo: true,
            softSubCount: document.querySelectorAll('.subgloss-bn').length,
            lastOcrText,
            lastOcrError,
            hardsubOcr: Boolean(settings.hardsubOcr),
          });
          return false;
        }

        if (msg.type === 'SUBGLOSS_FORCE_SCAN') {
          settings.autoActivate = true;
          settings.hardsubOcr = true;
          if (chrome.storage && chrome.storage.local) {
            chrome.storage.local.set({ autoActivate: true, hardsubOcr: true });
          }
          runHardsubOcrTick(true).then((r) => {
            const hits = extractHardHitsFromLine(lastOcrText);
            sendResponse({
              ok: Boolean(r && r.ok),
              text: lastOcrText,
              hitsCount: hits.length,
              error: (r && r.error) || lastOcrError || '',
            });
          });
          return true;
        }
        return false;
      });
    }

    scanAllSubtitles(false);
    renderWhisperRibbon();
    if (settings.autoActivate && settings.hardsubOcr) {
      window.setTimeout(() => void runHardsubOcrTick(true), 600);
    }
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(Object.assign({}, window.SUBGLOSS_DEFAULTS, { cacheVersion: 1 }), (stored) => {
      settings = Object.assign({}, settings, stored);
      knownSet = new Set(settings.knownWords || []);
      ignoredSet = new Set(settings.ignoredNames || []);
      // Upgrade to cacheVersion 4: store { b, l } with accurate CEFR levels and prune noise/easy words
      if ((stored.cacheVersion || 1) < 4) {
        const cleaned = {};
        for (const [k, v] of Object.entries(settings.cachedWords || {})) {
          if (easySet.has(k) || skipSet.has(k)) continue;
          if (v && typeof v === 'string' && v.trim()) {
            cleaned[k] = { b: toSingleWord(v), l: estimateCefr(k) };
          } else if (v && typeof v === 'object' && v.b) {
            cleaned[k] = { b: toSingleWord(v.b), l: v.l || estimateCefr(k) };
          }
        }
        cachedWords = cleaned;
        chrome.storage.local.set({ cachedWords: cleaned, cacheVersion: 4 });
      } else {
        cachedWords = Object.assign({}, settings.cachedWords || {});
      }
      startEngine();
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const movedPosition = Boolean(changes.ribbonX || changes.ribbonY);
      const changedScanBand = Boolean(changes.scanTop || changes.scanHeight || changes.hardsubOcr);

      for (const [k, v] of Object.entries(changes)) {
        settings[k] = v.newValue;
      }
      knownSet = new Set(settings.knownWords || []);
      ignoredSet = new Set(settings.ignoredNames || []);
      cachedWords = Object.assign({}, settings.cachedWords || {});
      applyRootStyles();

      if (movedPosition) {
        positionPreviewUntil = Date.now() + 2600;
        lastWhisperKey = '';
        if (whisperRibbonEl) applyRibbonPosition(whisperRibbonEl);
      }
      if (changedScanBand) {
        if (changes.scanTop || changes.scanHeight) {
          scanGuideUntil = Date.now() + 2800;
          renderScanGuideOverlay();
        }
        if (!settings.hardsubOcr) lastOcrText = '';
        if (chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage({ type: 'SUBGLOSS_OCR_RESET' }, () => void chrome.runtime.lastError);
        }
        if (settings.hardsubOcr) {
          void runHardsubOcrTick(true);
        }
      }

      scanAllSubtitles(true);
      renderWhisperRibbon();
    });
  } else {
    startEngine();
  }
})();
`;

    const stylesCss = `.subgloss-bn {
  color: var(--subgloss-color, #F59E0B) !important;
  font-size: var(--subgloss-size, 17px) !important;
  font-weight: 600 !important;
  font-family: 'Noto Sans Bengali', 'Hind Siliguri', system-ui, sans-serif !important;
  cursor: pointer !important;
  margin-left: 3px !important;
  pointer-events: auto !important;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.95) !important;
  transition: opacity 150ms ease;
}
.subgloss-bn:hover {
  opacity: 0.82 !important;
  text-decoration: underline !important;
}
.subgloss-word {
  cursor: pointer !important;
  pointer-events: auto !important;
}
.subgloss-word:hover {
  text-decoration: underline dotted rgba(245, 158, 11, 0.7) !important;
}
.subgloss-native-overlay {
  position: fixed !important;
  transform: translateY(-50%) !important;
  z-index: 2147483645 !important;
  display: none;
  justify-content: center !important;
  align-items: center !important;
  pointer-events: none !important;
  padding: 0 24px !important;
  box-sizing: border-box !important;
}
.subgloss-native-box {
  background: rgba(8, 9, 12, 0.84) !important;
  color: #FFFFFF !important;
  padding: 6px 14px !important;
  border-radius: 6px !important;
  font-family: system-ui, -apple-system, sans-serif !important;
  font-size: 20px !important;
  font-weight: 600 !important;
  line-height: 1.45 !important;
  text-align: center !important;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.95) !important;
  max-width: 92% !important;
}
.subgloss-lookup-card {
  position: fixed !important;
  z-index: 2147483647 !important;
  background: #141619 !important;
  color: #F3F4F6 !important;
  border: 1px solid rgba(255, 255, 255, 0.16) !important;
  border-radius: 10px !important;
  padding: 10px 12px !important;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.65) !important;
  font-family: system-ui, -apple-system, sans-serif !important;
  min-width: 195px !important;
  pointer-events: auto !important;
}
.subgloss-lookup-head {
  font-size: 13px !important;
  font-weight: 700 !important;
  text-transform: capitalize !important;
  color: #FFFFFF !important;
}
.subgloss-lookup-bn {
  font-size: 15px !important;
  font-weight: 600 !important;
  margin: 4px 0 8px !important;
  font-family: 'Noto Sans Bengali', system-ui, sans-serif !important;
}
.subgloss-lookup-actions {
  display: flex !important;
  gap: 6px !important;
}
.subgloss-lookup-actions button {
  background: #1F2329 !important;
  color: #E5E7EB !important;
  border: 1px solid rgba(255, 255, 255, 0.12) !important;
  border-radius: 6px !important;
  padding: 4px 8px !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
}
.subgloss-lookup-actions button:hover {
  border-color: #F59E0B !important;
  color: #FFFFFF !important;
}
.subgloss-osd {
  position: fixed !important;
  top: 18px !important;
  right: 18px !important;
  z-index: 2147483647 !important;
  background: rgba(20, 22, 25, 0.94) !important;
  color: #F59E0B !important;
  border: 1px solid rgba(245, 158, 11, 0.35) !important;
  border-radius: 8px !important;
  padding: 7px 12px !important;
  font-family: system-ui, sans-serif !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  pointer-events: none !important;
  transition: opacity 220ms ease !important;
}
.subgloss-whisper-ribbon {
  position: fixed !important;
  left: 50vw;
  top: 74vh;
  transform: translate(-50%, -50%) !important;
  max-width: 92vw !important;
  z-index: 2147483646 !important;
  display: none;
  flex-wrap: wrap !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 6px !important;
  pointer-events: none !important;
  user-select: none !important;
}
.subgloss-whisper-ribbon.subgloss-dragging {
  opacity: 0.92 !important;
}
.subgloss-drag-handle {
  pointer-events: auto !important;
  background: rgba(11, 12, 14, 0.84) !important;
  color: #9CA3AF !important;
  border: 1px solid rgba(255, 255, 255, 0.14) !important;
  border-radius: 7px !important;
  padding: 3px 6px !important;
  font-family: system-ui, sans-serif !important;
  font-size: 12px !important;
  line-height: 1 !important;
  cursor: grab !important;
  touch-action: none !important;
  backdrop-filter: blur(6px) !important;
}
.subgloss-drag-handle:hover {
  color: #F59E0B !important;
  border-color: var(--subgloss-color, #F59E0B) !important;
}
.subgloss-drag-handle:active {
  cursor: grabbing !important;
}
.subgloss-whisper-chip {
  pointer-events: auto !important;
  background: rgba(8, 9, 12, 0.88) !important;
  color: #F9FAFB !important;
  border: 1px solid rgba(255, 255, 255, 0.12) !important;
  border-radius: 10px !important;
  padding: 5px 11px !important;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  letter-spacing: 0.01em !important;
  cursor: pointer !important;
  backdrop-filter: blur(12px) !important;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55) !important;
  transition: border-color 150ms cubic-bezier(0.16, 1, 0.3, 1), transform 150ms cubic-bezier(0.16, 1, 0.3, 1) !important;
}
.subgloss-whisper-chip:hover {
  border-color: var(--subgloss-color, #F59E0B) !important;
  transform: translateY(-1px) !important;
}
.subgloss-whisper-bn {
  color: var(--subgloss-color, #F59E0B) !important;
  font-size: var(--subgloss-size, 17px) !important;
  font-family: 'Noto Sans Bengali', system-ui, sans-serif !important;
  font-weight: 600 !important;
}
.subgloss-scan-guide {
  position: fixed !important;
  z-index: 2147483644 !important;
  border: 1.5px dashed rgba(245, 158, 11, 0.88) !important;
  background: rgba(245, 158, 11, 0.09) !important;
  border-radius: 10px !important;
  pointer-events: none !important;
  display: none;
  align-items: flex-start !important;
  justify-content: flex-end !important;
  padding: 5px 9px !important;
  box-sizing: border-box !important;
}
.subgloss-scan-guide span {
  background: rgba(8, 9, 12, 0.92) !important;
  color: #FCD34D !important;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  padding: 3px 8px !important;
  border-radius: 6px !important;
  border: 1px solid rgba(255, 255, 255, 0.08) !important;
}
.subgloss-freeze-bar {
  position: fixed !important;
  left: 50% !important;
  bottom: 24px !important;
  transform: translateX(-50%) !important;
  z-index: 2147483647 !important;
  width: min(440px, 92vw) !important;
  background: rgba(10, 11, 15, 0.96) !important;
  color: #F3F4F6 !important;
  border: 1px solid rgba(255, 255, 255, 0.12) !important;
  border-radius: 16px !important;
  padding: 14px 16px !important;
  backdrop-filter: blur(16px) !important;
  box-shadow: 0 24px 48px rgba(0, 0, 0, 0.78) !important;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif !important;
}
.subgloss-freeze-head {
  display: flex !important;
  justify-content: space-between !important;
  align-items: center !important;
  font-size: 11px !important;
  color: #9CA3AF !important;
  margin-bottom: 9px !important;
}
.subgloss-freeze-head button,
.subgloss-freeze-row button,
.subgloss-freeze-res button {
  background: #171A21 !important;
  color: #F3F4F6 !important;
  border: 1px solid rgba(255, 255, 255, 0.12) !important;
  border-radius: 8px !important;
  padding: 5px 10px !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
}
.subgloss-freeze-row {
  display: flex !important;
  gap: 8px !important;
}
.subgloss-freeze-row input {
  flex: 1 !important;
  background: #060709 !important;
  color: #FFFFFF !important;
  border: 1px solid rgba(255, 255, 255, 0.12) !important;
  border-radius: 8px !important;
  padding: 8px 11px !important;
  font-size: 13px !important;
  outline: none !important;
}
.subgloss-freeze-res {
  margin-top: 9px !important;
  font-size: 13px !important;
  display: flex !important;
  justify-content: space-between !important;
  align-items: center !important;
  min-height: 22px !important;
}
`;

    const popupHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SubGloss</title>
  <style>
    :root {
      --bg: #050608;
      --surface: #0D0F14;
      --surface-2: #141720;
      --hairline: rgba(255, 255, 255, 0.08);
      --hairline-strong: rgba(255, 255, 255, 0.16);
      --text: #F9FAFB;
      --muted: #8E95A3;
      --subtle: #646B78;
      --accent: #F59E0B;
      --accent-soft: rgba(245, 158, 11, 0.14);
      --ok: #34D399;
      --err: #FB7185;
      --ease: cubic-bezier(0.16, 1, 0.3, 1);
    }

    * { box-sizing: border-box; }

    html, body {
      width: 360px;
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif;
      -webkit-font-smoothing: antialiased;
      font-feature-settings: 'cv02', 'cv03', 'cv04';
    }

    body {
      max-height: 590px;
      overflow-y: auto;
    }

    body::-webkit-scrollbar { width: 5px; }
    body::-webkit-scrollbar-track { background: transparent; }
    body::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.12); border-radius: 99px; }

    .tabular { font-variant-numeric: tabular-nums; }

    /* Header */
    .hd {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 16px 16px 12px;
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.025) 0%, transparent 100%);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .brand-mark {
      width: 32px;
      height: 32px;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--hairline-strong);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .brand-title {
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1.15;
      color: var(--text);
    }
    .brand-meta {
      font-size: 11px;
      color: var(--muted);
      margin-top: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Custom tactile switch */
    .switch {
      position: relative;
      display: inline-flex;
      align-items: center;
      width: 42px;
      height: 24px;
      flex-shrink: 0;
      cursor: pointer;
    }
    .switch input {
      position: absolute;
      opacity: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      cursor: pointer;
    }
    .switch-track {
      width: 42px;
      height: 24px;
      border-radius: 999px;
      background: #1C2029;
      border: 1px solid rgba(255, 255, 255, 0.1);
      transition: background 180ms var(--ease), border-color 180ms var(--ease);
      position: relative;
    }
    .switch-thumb {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #D1D5DB;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
      transition: transform 180ms var(--ease), background 180ms var(--ease);
    }
    .switch input:checked + .switch-track {
      background: var(--accent);
      border-color: var(--accent);
    }
    .switch input:checked + .switch-track .switch-thumb {
      transform: translateX(18px);
      background: #050608;
    }
    .switch input:focus-visible + .switch-track {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    /* Segmented Tabs */
    .tabs-wrap {
      padding: 0 16px 14px;
    }
    .tabs {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 3px;
      padding: 3px;
      background: var(--surface);
      border: 1px solid var(--hairline);
      border-radius: 11px;
    }
    .tab-btn {
      appearance: none;
      border: none;
      background: transparent;
      color: var(--muted);
      font-size: 12px;
      font-weight: 600;
      padding: 7px 6px;
      border-radius: 8px;
      cursor: pointer;
      white-space: nowrap;
      transition: color 150ms var(--ease), background 150ms var(--ease);
    }
    .tab-btn:hover { color: var(--text); }
    .tab-btn.active {
      background: var(--surface-2);
      color: var(--text);
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.05);
    }
    .tab-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

    /* Panel Container */
    .panel {
      display: none;
      padding: 0 16px 16px;
      flex-direction: column;
      gap: 12px;
    }
    .panel.active { display: flex; }

    /* Cards & Surface Hierarchy */
    .card {
      background: var(--surface);
      border: 1px solid var(--hairline);
      border-radius: 14px;
      padding: 13px;
    }
    .card-flush {
      background: var(--surface);
      border: 1px solid var(--hairline);
      border-radius: 14px;
      overflow: hidden;
    }
    .row-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 11px 13px;
    }
    .row-item + .row-item {
      border-top: 1px solid var(--hairline);
    }
    .row-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--text);
      line-height: 1.25;
    }
    .row-desc {
      font-size: 11px;
      color: var(--muted);
      margin-top: 2px;
      line-height: 1.3;
    }

    /* Mini Cinema Stage Preview */
    .stage {
      position: relative;
      height: 104px;
      border-radius: 14px;
      background:
        radial-gradient(120% 90% at 50% 0%, rgba(255, 255, 255, 0.05) 0%, transparent 60%),
        linear-gradient(180deg, #0D1017 0%, #07080B 100%);
      border: 1px solid var(--hairline);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      padding: 12px;
    }
    .stage-top {
      position: absolute;
      top: 9px;
      left: 12px;
      right: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 10px;
      color: var(--subtle);
    }
    .stage-sub {
      text-align: center;
      font-size: 13.5px;
      font-weight: 500;
      line-height: 1.5;
      color: #FFFFFF;
      text-shadow: 0 2px 8px rgba(0, 0, 0, 0.9);
    }
    #previewGloss {
      font-family: 'Noto Sans Bengali', system-ui, sans-serif;
      font-weight: 600;
      color: var(--accent);
      margin-left: 3px;
    }

    /* Interactive 16:9 Placement Map */
    .map-stage {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      border-radius: 12px;
      background:
        radial-gradient(90% 80% at 50% 25%, rgba(255, 255, 255, 0.045) 0%, transparent 65%),
        #07080B;
      border: 1px solid var(--hairline);
      overflow: hidden;
      cursor: crosshair;
      margin-bottom: 10px;
      user-select: none;
    }
    .map-scan {
      position: absolute;
      left: 6%;
      width: 88%;
      height: 22%;
      border: 1px dashed rgba(245, 158, 11, 0.55);
      background: rgba(245, 158, 11, 0.08);
      border-radius: 5px;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 9px;
      color: rgba(252, 211, 77, 0.8);
      letter-spacing: 0.02em;
    }
    .map-ribbon {
      position: absolute;
      transform: translate(-50%, -50%);
      background: rgba(8, 9, 12, 0.94);
      border: 1px solid var(--accent);
      color: #FFFFFF;
      font-size: 10px;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 6px;
      white-space: nowrap;
      pointer-events: none;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.7);
    }
    .map-ribbon span { color: var(--accent); }
    .map-hint {
      position: absolute;
      top: 6px;
      left: 8px;
      font-size: 9.5px;
      color: var(--subtle);
      pointer-events: none;
    }

    /* Buttons */
    .btn {
      appearance: none;
      width: 100%;
      min-height: 40px;
      padding: 9px 14px;
      border-radius: 10px;
      border: 1px solid var(--hairline-strong);
      background: var(--surface-2);
      color: var(--text);
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      white-space: nowrap;
      transition: transform 120ms var(--ease), border-color 150ms var(--ease), opacity 150ms var(--ease), background 150ms var(--ease);
    }
    .btn:hover { border-color: var(--accent); }
    .btn:active { transform: scale(0.985); }
    .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .btn-primary {
      background: var(--accent);
      border-color: var(--accent);
      color: #050608;
      box-shadow: 0 6px 20px rgba(245, 158, 11, 0.22);
    }
    .btn-primary:hover { opacity: 0.93; border-color: var(--accent); }
    .btn-sm {
      min-height: 32px;
      padding: 5px 8px;
      font-size: 11px;
      border-radius: 8px;
    }

    /* Segmented Controls */
    .seg-label {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11.5px;
      font-weight: 600;
      color: #D1D5DB;
      margin-bottom: 7px;
    }
    .seg-val {
      font-size: 11px;
      font-weight: 600;
      color: var(--accent);
      font-variant-numeric: tabular-nums;
    }
    .seg {
      display: grid;
      gap: 3px;
      padding: 3px;
      background: #07080B;
      border: 1px solid var(--hairline);
      border-radius: 10px;
    }
    .seg-6 { grid-template-columns: repeat(6, 1fr); }
    .seg-4 { grid-template-columns: repeat(4, 1fr); }
    .seg-3 { grid-template-columns: repeat(3, 1fr); }
    .seg-btn {
      appearance: none;
      border: none;
      background: transparent;
      color: var(--muted);
      font-size: 11.5px;
      font-weight: 600;
      padding: 6px 2px;
      border-radius: 7px;
      cursor: pointer;
      white-space: nowrap;
      transition: background 140ms var(--ease), color 140ms var(--ease);
    }
    .seg-btn:hover { color: var(--text); }
    .seg-btn.active {
      background: var(--accent);
      color: #050608;
    }

    /* Precision Range Sliders */
    .slider-group { margin-top: 9px; }
    .slider-group:first-child { margin-top: 0; }
    .slider-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11.5px;
      color: #CBD5E1;
      margin-bottom: 5px;
    }
    input[type="range"] {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 5px;
      background: #1C2029;
      border-radius: 99px;
      outline: none;
      cursor: pointer;
    }
    input[type="range"]::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: var(--accent);
      border: 2px solid #050608;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.65);
      transition: transform 140ms var(--ease);
    }
    input[type="range"]::-webkit-slider-thumb:hover { transform: scale(1.14); }

    /* Swatches */
    .swatches {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-top: 6px;
    }
    .swatch {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: 2px solid transparent;
      cursor: pointer;
      transition: transform 150ms var(--ease), box-shadow 150ms var(--ease);
      padding: 0;
    }
    .swatch:hover { transform: scale(1.08); }
    .swatch.active {
      border-color: #FFFFFF;
      box-shadow: 0 0 0 2px #050608, 0 0 0 4px rgba(255, 255, 255, 0.35);
      transform: scale(1.06);
    }
    .color-custom {
      width: 30px;
      height: 28px;
      padding: 0;
      border: 1px solid var(--hairline-strong);
      border-radius: 8px;
      background: #07080B;
      cursor: pointer;
    }

    /* Live Status Line */
    .status-line {
      font-size: 11px;
      color: var(--muted);
      line-height: 1.4;
      margin-top: 9px;
      padding-top: 8px;
      border-top: 1px solid var(--hairline);
      word-break: break-word;
    }

    /* Vault Metrics */
    .metrics {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      background: var(--surface);
      border: 1px solid var(--hairline);
      border-radius: 14px;
      overflow: hidden;
    }
    .metric {
      padding: 12px 8px;
      text-align: center;
    }
    .metric + .metric { border-left: 1px solid var(--hairline); }
    .metric-val {
      font-size: 18px;
      font-weight: 700;
      color: var(--text);
      font-variant-numeric: tabular-nums;
      line-height: 1.1;
    }
    .metric-lbl {
      font-size: 10.5px;
      color: var(--muted);
      margin-top: 4px;
    }

    /* Inputs & Ignored Names List */
    .input-row {
      display: flex;
      gap: 7px;
    }
    .text-input {
      flex: 1;
      min-width: 0;
      background: #07080B;
      color: var(--text);
      border: 1px solid var(--hairline-strong);
      border-radius: 9px;
      padding: 8px 10px;
      font-size: 12px;
      outline: none;
      transition: border-color 150ms var(--ease);
    }
    .text-input:focus { border-color: var(--accent); }
    .ignored-list {
      margin-top: 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .ignored-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #141720;
      border: 1px solid var(--hairline);
      border-radius: 7px;
      padding: 4px 8px;
      font-size: 11px;
      color: #D1D5DB;
    }
    .ignored-rm {
      appearance: none;
      border: none;
      background: none;
      color: var(--muted);
      font-size: 13px;
      line-height: 1;
      padding: 0 1px;
      cursor: pointer;
    }
    .ignored-rm:hover { color: var(--err); }

    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .note { font-size: 11px; color: var(--ok); margin-top: 7px; min-height: 14px; }

    /* Shortcuts list */
    .kbd-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11px;
      color: var(--muted);
      padding: 6px 0;
    }
    .kbd-row + .kbd-row { border-top: 1px solid var(--hairline); }
    .kbd {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10.5px;
      color: var(--text);
      background: #141720;
      border: 1px solid var(--hairline-strong);
      border-radius: 5px;
      padding: 2px 6px;
    }
  </style>
</head>
<body>
  <!-- Header -->
  <header class="hd">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <rect x="3" y="5" width="18" height="3.2" rx="1.6" fill="var(--accent)"/>
          <rect x="3" y="10.4" width="13" height="3.2" rx="1.6" fill="#FFFFFF"/>
          <rect x="3" y="15.8" width="9" height="3.2" rx="1.6" fill="var(--accent)"/>
        </svg>
      </div>
      <div>
        <div class="brand-title">SubGloss</div>
        <div class="brand-meta tabular">
          <span id="knownCount">0</span> known · <span id="cachedCount">0</span> learned · Level <span id="levelLabel">B1</span>
        </div>
      </div>
    </div>
    <label class="switch" title="Auto-Activate SubGloss on video sites (Alt+S)">
      <input type="checkbox" id="autoActivate" />
      <span class="switch-track"><span class="switch-thumb"></span></span>
    </label>
  </header>

  <!-- Clean 3-Tab Navigation -->
  <div class="tabs-wrap">
    <nav class="tabs" role="tablist">
      <button type="button" class="tab-btn active" data-tab="controls" role="tab" aria-selected="true">Controls</button>
      <button type="button" class="tab-btn" data-tab="style" role="tab" aria-selected="false">Style &amp; Position</button>
      <button type="button" class="tab-btn" data-tab="vault" role="tab" aria-selected="false">Vault &amp; Sync</button>
    </nav>
  </div>

  <!-- TAB 1: CONTROLS -->
  <section class="panel active" id="panel-controls">
    <!-- Live Subtitle Stage -->
    <div class="stage">
      <div class="stage-top">
        <span>Live Subtitle Preview</span>
        <span class="tabular" id="stageMeta">Balanced · 17px</span>
      </div>
      <div class="stage-sub">
        They’re less potent<span id="previewGloss">(শক্তিশালী)</span>.
      </div>
    </div>

    <!-- Hardsub OCR Primary Card -->
    <div class="card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:11px;">
        <div>
          <div class="row-title">Live Hardsub OCR</div>
          <div class="row-desc">100% offline pixel scan · Direct video &amp; iframe</div>
        </div>
        <label class="switch" title="Toggle Hardsub OCR (Alt+H)">
          <input type="checkbox" id="hardsubOcr" />
          <span class="switch-track"><span class="switch-thumb"></span></span>
        </label>
      </div>
      <button type="button" id="scanNowBtn" class="btn btn-primary">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/></svg>
        Scan Current Video Frame
      </button>
      <div id="ocrStatus" class="status-line">Checking active video tab...</div>
    </div>

    <!-- Quick CEFR Level Segmented Selector -->
    <div class="card">
      <div class="seg-label">
        <span>English Level</span>
        <span class="seg-val" id="levelHint">Translates B2+</span>
      </div>
      <div class="seg seg-6" id="cefrGroup">
        <button type="button" class="seg-btn" data-level="A1">A1</button>
        <button type="button" class="seg-btn" data-level="A2">A2</button>
        <button type="button" class="seg-btn" data-level="B1">B1</button>
        <button type="button" class="seg-btn" data-level="B2">B2</button>
        <button type="button" class="seg-btn" data-level="C1">C1</button>
        <button type="button" class="seg-btn" data-level="C2">C2</button>
      </div>
    </div>
  </section>

  <!-- TAB 2: STYLE & POSITION -->
  <section class="panel" id="panel-style">
    <!-- Interactive 16:9 Placement Map -->
    <div class="card">
      <div class="seg-label">
        <span>Hardsub Overlay Placement</span>
        <span class="seg-val tabular" id="posVal">50%, 62%</span>
      </div>

      <div class="map-stage" id="placementMap" title="Click anywhere to position the hardsub gloss">
        <div class="map-hint">Click video area to place</div>
        <div class="map-scan" id="mapScanBand" style="top:74%;">OCR Scan Band</div>
        <div class="map-ribbon" id="mapRibbon" style="left:50%;top:62%;">potent <span>(শক্তিশালী)</span></div>
      </div>

      <div class="seg seg-4" style="margin-bottom:10px;">
        <button type="button" class="seg-btn pos-preset" data-x="50" data-y="14">Top</button>
        <button type="button" class="seg-btn pos-preset" data-x="50" data-y="62">Above</button>
        <button type="button" class="seg-btn pos-preset" data-x="50" data-y="86">Bottom</button>
        <button type="button" class="seg-btn pos-preset" data-x="82" data-y="16">Corner</button>
      </div>

      <div class="slider-group">
        <div class="slider-head"><span>Vertical Position</span><span class="seg-val tabular" id="ribbonYVal">62%</span></div>
        <input type="range" id="ribbonY" min="8" max="92" value="62" />
      </div>
      <div class="slider-group">
        <div class="slider-head"><span>Horizontal Position</span><span class="seg-val tabular" id="ribbonXVal">50%</span></div>
        <input type="range" id="ribbonX" min="10" max="90" value="50" />
      </div>
      <div class="slider-group">
        <div class="slider-head"><span>OCR Scan Band Top</span><span class="seg-val tabular" id="scanTopVal">74%</span></div>
        <input type="range" id="scanTop" min="5" max="82" value="74" />
      </div>
    </div>

    <!-- Typography, Brackets & Color -->
    <div class="card">
      <div class="slider-group">
        <div class="slider-head"><span>Bangla Gloss Size</span><span class="seg-val tabular" id="sizeVal">17px</span></div>
        <input type="range" id="translationFontSize" min="12" max="28" value="17" />
      </div>

      <div style="margin-top:12px;">
        <div class="seg-label" style="margin-bottom:5px;"><span>Gloss Color</span></div>
        <div class="swatches">
          <button type="button" class="swatch" data-color="#F59E0B" style="background:#F59E0B" aria-label="Amber"></button>
          <button type="button" class="swatch" data-color="#FCD34D" style="background:#FCD34D" aria-label="Gold"></button>
          <button type="button" class="swatch" data-color="#34D399" style="background:#34D399" aria-label="Emerald"></button>
          <button type="button" class="swatch" data-color="#38BDF8" style="background:#38BDF8" aria-label="Sky"></button>
          <button type="button" class="swatch" data-color="#FB7185" style="background:#FB7185" aria-label="Rose"></button>
          <button type="button" class="swatch" data-color="#C084FC" style="background:#C084FC" aria-label="Violet"></button>
          <input type="color" id="customColor" class="color-custom" value="#F59E0B" title="Pick custom color" />
        </div>
      </div>

      <div style="margin-top:12px;">
        <div class="seg-label"><span>Word Sensitivity</span></div>
        <div class="seg seg-3" id="sensGroup">
          <button type="button" class="seg-btn" data-sens="fewer">Fewer</button>
          <button type="button" class="seg-btn" data-sens="balanced">Balanced</button>
          <button type="button" class="seg-btn" data-sens="more">More</button>
        </div>
      </div>

      <div style="margin-top:12px;">
        <div class="seg-label"><span>Bracket Style</span></div>
        <div class="seg seg-3" id="bracketGroup">
          <button type="button" class="seg-btn" data-bracket="round">( বাংলা )</button>
          <button type="button" class="seg-btn" data-bracket="square">[ বাংলা ]</button>
          <button type="button" class="seg-btn" data-bracket="curly">{ বাংলা }</button>
        </div>
      </div>
    </div>
  </section>

  <!-- TAB 3: VAULT & SYNC -->
  <section class="panel" id="panel-vault">
    <div class="metrics">
      <div class="metric">
        <div class="metric-val" id="vaultKnown">0</div>
        <div class="metric-lbl">Known</div>
      </div>
      <div class="metric">
        <div class="metric-val" id="vaultLearned">0</div>
        <div class="metric-lbl">Learned</div>
      </div>
      <div class="metric">
        <div class="metric-val" id="ignoredCount">0</div>
        <div class="metric-lbl">Blocked</div>
      </div>
    </div>

    <!-- Ignored Character Names -->
    <div class="card">
      <div class="seg-label"><span>Blocked Character Names</span></div>
      <div class="input-row">
        <input type="text" id="ignoreInput" class="text-input" placeholder="e.g. Liebe, Asta, Jinwoo" />
        <button type="button" id="ignoreBtn" class="btn btn-sm" style="width:auto;padding:0 13px;">Block</button>
      </div>
      <div id="ignoredList" class="ignored-list"></div>
    </div>

    <!-- 1-Click Sync -->
    <div class="card">
      <div class="seg-label"><span>Local Disk Sync</span></div>
      <div class="grid2">
        <button type="button" id="exportSyncBtn" class="btn btn-primary btn-sm">Export Sync</button>
        <label class="btn btn-sm" style="margin:0;">
          Import Sync
          <input type="file" id="importSyncInput" accept=".json,application/json" style="display:none;" />
        </label>
      </div>
      <div id="syncMsg" class="note"></div>
    </div>

    <!-- Shortcuts Reference -->
    <div class="card" style="padding:10px 13px;">
      <div class="kbd-row"><span>Toggle SubGloss</span><span class="kbd">Alt + S</span></div>
      <div class="kbd-row"><span>Toggle Hardsub OCR</span><span class="kbd">Alt + H</span></div>
      <div class="kbd-row"><span>Freeze Word Lookup</span><span class="kbd">Alt + G</span></div>
      <div class="kbd-row"><span>Move Overlay on Video</span><span class="kbd">Drag ⋮⋮</span></div>
    </div>
  </section>

  <script src="dictionary.js"></script>
  <script src="popup.js"></script>
</body>
</html>
`;

    const popupJs = `const defaults = window.SUBGLOSS_DEFAULTS || {
  cefrLevel: 'B1',
  translationColor: '#F59E0B',
  translationFontSize: 17,
  bracketStyle: 'round',
  sensitivity: 'balanced',
  autoActivate: true,
  hardsubOcr: false,
  ribbonX: 50,
  ribbonY: 62,
  scanTop: 74,
  scanHeight: 22,
  knownWords: [],
  ignoredNames: [],
  cachedWords: {}
};

const LEVEL_HINTS = {
  A1: 'Translates A2+',
  A2: 'Translates B1+',
  B1: 'Translates B2+',
  B2: 'Translates C1+',
  C1: 'Translates C2',
  C2: 'Translates Rare C2'
};

const autoEl = document.getElementById('autoActivate');
const hardsubOcrEl = document.getElementById('hardsubOcr');
const scanNowBtn = document.getElementById('scanNowBtn');
const ocrStatusEl = document.getElementById('ocrStatus');
const ribbonYEl = document.getElementById('ribbonY');
const ribbonXEl = document.getElementById('ribbonX');
const scanTopEl = document.getElementById('scanTop');
const ribbonYVal = document.getElementById('ribbonYVal');
const ribbonXVal = document.getElementById('ribbonXVal');
const scanTopVal = document.getElementById('scanTopVal');
const posVal = document.getElementById('posVal');
const posPresets = document.querySelectorAll('.pos-preset');
const placementMap = document.getElementById('placementMap');
const mapRibbon = document.getElementById('mapRibbon');
const mapScanBand = document.getElementById('mapScanBand');
const cefrButtons = document.querySelectorAll('#cefrGroup .seg-btn');
const sensButtons = document.querySelectorAll('#sensGroup .seg-btn');
const bracketButtons = document.querySelectorAll('#bracketGroup .seg-btn');
const levelLabel = document.getElementById('levelLabel');
const levelHint = document.getElementById('levelHint');
const stageMeta = document.getElementById('stageMeta');
const sizeEl = document.getElementById('translationFontSize');
const sizeVal = document.getElementById('sizeVal');
const colorInput = document.getElementById('customColor');
const previewGloss = document.getElementById('previewGloss');
const knownCountEl = document.getElementById('knownCount');
const cachedCountEl = document.getElementById('cachedCount');
const vaultKnownEl = document.getElementById('vaultKnown');
const vaultLearnedEl = document.getElementById('vaultLearned');
const ignoredCountEl = document.getElementById('ignoredCount');
const ignoredListEl = document.getElementById('ignoredList');
const ignoreInput = document.getElementById('ignoreInput');
const ignoreBtn = document.getElementById('ignoreBtn');
const exportSyncBtn = document.getElementById('exportSyncBtn');
const importSyncInput = document.getElementById('importSyncInput');
const syncMsg = document.getElementById('syncMsg');
const swatches = document.querySelectorAll('.swatch');
const tabButtons = document.querySelectorAll('.tab-btn');

// Tab switching
tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    tabButtons.forEach((b) => {
      const on = b.dataset.tab === target;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('.panel').forEach((p) => {
      p.classList.toggle('active', p.id === 'panel-' + target);
    });
  });
});

function getBracketPair(style) {
  if (style === 'square') return ['[', ']'];
  if (style === 'curly') return ['{', '}'];
  return ['(', ')'];
}

function renderIgnoredList(names) {
  if (!ignoredListEl) return;
  ignoredListEl.innerHTML = '';
  const list = Array.isArray(names) ? names : [];
  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.style.fontSize = '11px';
    empty.style.color = '#646B78';
    empty.textContent = 'Proper nouns are already auto-skipped.';
    ignoredListEl.appendChild(empty);
    return;
  }
  list.slice(0, 18).forEach((name) => {
    const item = document.createElement('span');
    item.className = 'ignored-item';
    const label = document.createElement('span');
    label.textContent = name;
    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'ignored-rm';
    rm.textContent = '×';
    rm.title = 'Unblock ' + name;
    rm.addEventListener('click', () => {
      chrome.storage.local.get(defaults, (cfg) => {
        const next = (cfg.ignoredNames || []).filter((n) => n !== name);
        save({ ignoredNames: next });
      });
    });
    item.appendChild(label);
    item.appendChild(rm);
    ignoredListEl.appendChild(item);
  });
}

function updatePreview(cfg) {
  const accent = cfg.translationColor || '#F59E0B';
  document.documentElement.style.setProperty('--accent', accent);

  const [openB, closeB] = getBracketPair(cfg.bracketStyle || 'round');
  if (previewGloss) {
    previewGloss.textContent = openB + 'শক্তিশালী' + closeB;
    previewGloss.style.color = accent;
    previewGloss.style.fontSize = cfg.translationFontSize + 'px';
  }
  if (sizeVal) sizeVal.textContent = cfg.translationFontSize + 'px';
  if (sizeEl) sizeEl.value = String(cfg.translationFontSize);
  if (levelLabel) levelLabel.textContent = cfg.cefrLevel;
  if (levelHint) levelHint.textContent = LEVEL_HINTS[cfg.cefrLevel] || 'Translates B2+';
  if (stageMeta) {
    const sensText = (cfg.sensitivity || 'balanced').replace(/^./, (c) => c.toUpperCase());
    stageMeta.textContent = sensText + ' · ' + cfg.translationFontSize + 'px';
  }
  if (colorInput) colorInput.value = accent;

  cefrButtons.forEach((b) => b.classList.toggle('active', b.dataset.level === cfg.cefrLevel));
  sensButtons.forEach((b) => b.classList.toggle('active', b.dataset.sens === (cfg.sensitivity || 'balanced')));
  bracketButtons.forEach((b) => b.classList.toggle('active', b.dataset.bracket === (cfg.bracketStyle || 'round')));

  const rx = Number(cfg.ribbonX ?? 50);
  const ry = Number(cfg.ribbonY ?? 62);
  const st = Number(cfg.scanTop ?? 74);
  if (ribbonXEl) ribbonXEl.value = String(rx);
  if (ribbonYEl) ribbonYEl.value = String(ry);
  if (scanTopEl) scanTopEl.value = String(st);
  if (ribbonXVal) ribbonXVal.textContent = rx + '%';
  if (ribbonYVal) ribbonYVal.textContent = ry + '%';
  if (scanTopVal) scanTopVal.textContent = st + '%';
  if (posVal) posVal.textContent = rx + '%, ' + ry + '%';

  if (mapRibbon) {
    mapRibbon.style.left = rx + '%';
    mapRibbon.style.top = ry + '%';
    const bnSpan = mapRibbon.querySelector('span');
    if (bnSpan) bnSpan.textContent = openB + 'শক্তিশালী' + closeB;
  }
  if (mapScanBand) {
    mapScanBand.style.top = st + '%';
  }

  posPresets.forEach((btn) => {
    const px = Number(btn.dataset.x);
    const py = Number(btn.dataset.y);
    btn.classList.toggle('active', Math.abs(px - rx) <= 4 && Math.abs(py - ry) <= 4);
  });

  const knownLen = (cfg.knownWords || []).length;
  const learnedLen = Object.values(cfg.cachedWords || {}).filter(Boolean).length;
  const ignoredLen = (cfg.ignoredNames || []).length;

  if (knownCountEl) knownCountEl.textContent = String(knownLen);
  if (cachedCountEl) cachedCountEl.textContent = String(learnedLen);
  if (vaultKnownEl) vaultKnownEl.textContent = String(knownLen);
  if (vaultLearnedEl) vaultLearnedEl.textContent = String(learnedLen);
  if (ignoredCountEl) ignoredCountEl.textContent = String(ignoredLen);
  renderIgnoredList(cfg.ignoredNames || []);

  swatches.forEach((s) => {
    s.classList.toggle('active', s.dataset.color.toLowerCase() === accent.toLowerCase());
  });
}

function save(partial) {
  chrome.storage.local.set(partial, () => {
    chrome.storage.local.get(defaults, updatePreview);
  });
}

function queryActiveTab(msg, cb) {
  if (!chrome.tabs || !chrome.tabs.query) {
    cb(null, 'Tabs API unavailable');
    return;
  }
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab || typeof tab.id !== 'number') {
      cb(null, 'No active tab.');
      return;
    }
    chrome.tabs.sendMessage(tab.id, msg, (resp) => {
      if (chrome.runtime.lastError || !resp) {
        cb(null, 'Play a video or refresh this tab once to connect.');
        return;
      }
      cb(resp, null);
    });
  });
}

chrome.storage.local.get(defaults, (cfg) => {
  autoEl.checked = Boolean(cfg.autoActivate);
  if (hardsubOcrEl) hardsubOcrEl.checked = Boolean(cfg.hardsubOcr);
  updatePreview(cfg);
});

queryActiveTab({ type: 'SUBGLOSS_GET_STATUS' }, (resp, err) => {
  if (!ocrStatusEl) return;
  if (err) {
    ocrStatusEl.textContent = err;
    ocrStatusEl.style.color = '#F59E0B';
    return;
  }
  if (resp.lastOcrError) {
    ocrStatusEl.textContent = 'OCR note: ' + resp.lastOcrError;
    ocrStatusEl.style.color = '#FB7185';
  } else if (resp.lastOcrText) {
    ocrStatusEl.textContent = 'Last OCR: "' + resp.lastOcrText.slice(0, 72) + '"';
    ocrStatusEl.style.color = '#34D399';
  } else {
    ocrStatusEl.textContent = 'Connected to video · ' + resp.softSubCount + ' softsub glosses active.';
    ocrStatusEl.style.color = '#34D399';
  }
});

if (scanNowBtn) {
  scanNowBtn.addEventListener('click', () => {
    if (ocrStatusEl) {
      ocrStatusEl.textContent = 'Scanning burned-in subtitle pixels locally...';
      ocrStatusEl.style.color = '#F59E0B';
    }
    if (hardsubOcrEl) hardsubOcrEl.checked = true;
    queryActiveTab({ type: 'SUBGLOSS_FORCE_SCAN' }, (resp, err) => {
      if (!ocrStatusEl) return;
      if (err) {
        ocrStatusEl.textContent = err;
        ocrStatusEl.style.color = '#FB7185';
        return;
      }
      if (!resp.ok) {
        ocrStatusEl.textContent = 'OCR error: ' + (resp.error || 'Could not capture frame');
        ocrStatusEl.style.color = '#FB7185';
      } else if (resp.text) {
        ocrStatusEl.textContent = 'Read: "' + resp.text.slice(0, 68) + '" (' + (resp.hitsCount || 0) + ' words)';
        ocrStatusEl.style.color = '#34D399';
      } else {
        ocrStatusEl.textContent = 'No English text in scan band — adjust Scan Band in Style & Position.';
        ocrStatusEl.style.color = '#F59E0B';
      }
    });
  });
}

autoEl.addEventListener('change', () => save({ autoActivate: autoEl.checked }));
if (hardsubOcrEl) {
  hardsubOcrEl.addEventListener('change', () => save({ hardsubOcr: hardsubOcrEl.checked }));
}

cefrButtons.forEach((btn) => {
  btn.addEventListener('click', () => save({ cefrLevel: btn.dataset.level }));
});
sensButtons.forEach((btn) => {
  btn.addEventListener('click', () => save({ sensitivity: btn.dataset.sens }));
});
bracketButtons.forEach((btn) => {
  btn.addEventListener('click', () => save({ bracketStyle: btn.dataset.bracket }));
});

if (placementMap) {
  const applyMapPointer = (e) => {
    const rect = placementMap.getBoundingClientRect();
    const xPct = Math.max(10, Math.min(90, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.max(8, Math.min(92, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    save({ ribbonX: xPct, ribbonY: yPct });
  };
  placementMap.addEventListener('click', applyMapPointer);
}

if (ribbonYEl) ribbonYEl.addEventListener('input', () => save({ ribbonY: Number(ribbonYEl.value) }));
if (ribbonXEl) ribbonXEl.addEventListener('input', () => save({ ribbonX: Number(ribbonXEl.value) }));
if (scanTopEl) scanTopEl.addEventListener('input', () => save({ scanTop: Number(scanTopEl.value) }));
posPresets.forEach((btn) => {
  btn.addEventListener('click', () => {
    save({ ribbonX: Number(btn.dataset.x), ribbonY: Number(btn.dataset.y) });
  });
});

if (sizeEl) sizeEl.addEventListener('input', () => save({ translationFontSize: Number(sizeEl.value) }));
if (colorInput) colorInput.addEventListener('input', () => save({ translationColor: colorInput.value }));
swatches.forEach((s) => {
  s.addEventListener('click', () => save({ translationColor: s.dataset.color }));
});

function addIgnoredFromInput() {
  const clean = (ignoreInput.value || '').toLowerCase().replace(/[^a-z]/g, '').trim();
  if (!clean) return;
  chrome.storage.local.get(defaults, (cfg) => {
    const next = Array.from(new Set([...(cfg.ignoredNames || []), clean]));
    ignoreInput.value = '';
    save({ ignoredNames: next });
    if (syncMsg) syncMsg.textContent = 'Blocked "' + clean + '".';
  });
}

ignoreBtn.addEventListener('click', addIgnoredFromInput);
ignoreInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addIgnoredFromInput();
  }
});

exportSyncBtn.addEventListener('click', () => {
  chrome.storage.local.get(defaults, (cfg) => {
    const validCached = {};
    for (const [k, v] of Object.entries(cfg.cachedWords || {})) {
      if (v) validCached[k] = v;
    }
    const payload = {
      schema: 'subgloss-sync-v2',
      exportedAt: new Date().toISOString(),
      source: 'extension',
      cefrLevel: cfg.cefrLevel,
      preferences: {
        translationColor: cfg.translationColor,
        translationFontSize: cfg.translationFontSize,
        bracketStyle: cfg.bracketStyle,
        autoActivate: cfg.autoActivate,
        sensitivity: cfg.sensitivity || 'balanced'
      },
      knownWords: cfg.knownWords || [],
      ignoredNames: cfg.ignoredNames || [],
      cachedWords: validCached
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'subgloss-sync.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    if (syncMsg) syncMsg.textContent = 'Exported subgloss-sync.json!';
  });
});

importSyncInput.addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    chrome.storage.local.get(defaults, (cfg) => {
      const mergedKnown = Array.from(new Set([...(cfg.knownWords || []), ...(parsed.knownWords || [])]));
      const mergedIgnored = Array.from(new Set([...(cfg.ignoredNames || []), ...(parsed.ignoredNames || [])]));
      const rawMergedCached = Object.assign({}, cfg.cachedWords || {}, parsed.cachedWords || {});
      const mergedCached = {};
      for (const [k, v] of Object.entries(rawMergedCached)) {
        if (typeof v === 'string' && /[\\u0980-\\u09FF]{2,}/.test(v)) {
          mergedCached[k] = v;
        } else if (v && typeof v === 'object' && typeof v.b === 'string' && /[\\u0980-\\u09FF]{2,}/.test(v.b)) {
          mergedCached[k] = { b: v.b, l: v.l || 'B2' };
        }
      }
      const p = parsed.preferences || {};
      const next = {
        cefrLevel: parsed.cefrLevel || cfg.cefrLevel,
        translationColor: p.translationColor || parsed.translationColor || cfg.translationColor,
        translationFontSize: Number(p.translationFontSize || parsed.translationFontSize || cfg.translationFontSize),
        bracketStyle: p.bracketStyle || parsed.bracketStyle || cfg.bracketStyle,
        sensitivity: p.sensitivity || parsed.sensitivity || cfg.sensitivity || 'balanced',
        autoActivate: typeof p.autoActivate === 'boolean' ? p.autoActivate : cfg.autoActivate,
        knownWords: mergedKnown,
        ignoredNames: mergedIgnored,
        cachedWords: mergedCached,
        cacheVersion: 4
      };
      chrome.storage.local.set(next, () => {
        autoEl.checked = Boolean(next.autoActivate);
        updatePreview(next);
        if (syncMsg) syncMsg.textContent = 'Merged ' + mergedKnown.length + ' known words!';
      });
    });
  } catch {
    if (syncMsg) syncMsg.textContent = 'Invalid sync file.';
  }
  e.target.value = '';
});
`;

    const readmeTxt = `SubGloss Browser Extension v3.8 (Universal Anime & Movie Streaming Edition)
===========================================================================

Works on ANY anime or movie streaming website, nested video embeds, and YouTube!

PC (Chrome, Edge, Brave):
1. Unzip this folder somewhere safe on your PC.
2. Open chrome://extensions -> Remove old SubGloss -> Load unpacked this folder.
3. IMPORTANT: Refresh your open video tab once after loading!

v3.8 Highlights:
- Direct <video> frame OCR first (zero tab-capture rate limits, zero DOM overlap) with automatic
  captureVisibleTab + ribbon-masking fallback for cross-origin streams.
- Works across ANY anime or movie website (JWPlayer, ArtPlayer, Video.js, Plyr, Vidstack,
  FluidPlayer, Shaka, Jellyfin, Plex, Crunchyroll, YouTube, Netflix, Prime, Disney+, etc.).
- Multi-level nested cross-origin iframe support + ignores hidden ad videos.
- Captures obfuscated/proxy subtitle streams, HLS WebVTT segments, ASS/SSA canvas subs, and
  hidden native HTML5 textTracks automatically.
- 100% Offline Hardsub OCR (Alt+H or "Scan Current Video Frame Now" in popup) with a visual
  dashed OCR Scan Band guide box and draggable ⋮⋮ position handle.
`;

    zip.file('manifest.json', JSON.stringify(manifest, null, 2));
    zip.file('page-hook.js', pageHookJs);
    zip.file('background.js', backgroundJs);
    zip.file('offscreen.html', offscreenHtml);
    zip.file('offscreen.js', offscreenJs);
    zip.file('dictionary.js', dictionaryJs);
    zip.file('content.js', contentJs);
    zip.file('styles.css', stylesCss);
    zip.file('popup.html', popupHtml);
    zip.file('popup.js', popupJs);
    zip.file('README.txt', readmeTxt);

    // Bundle local Tesseract WASM core + offline eng.traineddata.gz inside ocr/
    const ocrBundleFiles: Array<{ zipPath: string; diskPath: string }> = [
      {
        zipPath: 'ocr/tesseract.min.js',
        diskPath: path.resolve(__dirname, 'node_modules/tesseract.js/dist/tesseract.min.js'),
      },
      {
        zipPath: 'ocr/worker.min.js',
        diskPath: path.resolve(__dirname, 'node_modules/tesseract.js/dist/worker.min.js'),
      },
      {
        zipPath: 'ocr/tesseract-core-lstm.wasm.js',
        diskPath: path.resolve(
          __dirname,
          'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js'
        ),
      },
      {
        zipPath: 'ocr/eng.traineddata.gz',
        diskPath: path.resolve(__dirname, 'src/server/ocr-data/eng.traineddata.gz'),
      },
    ];

    for (const item of ocrBundleFiles) {
      zip.file(item.zipPath, fs.readFileSync(item.diskPath));
    }

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="subgloss-extension-v3.8.zip"');
    res.send(zipBuffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to package extension.';
    console.error('Error in /api/extension/zip:', message);
    res.status(500).json({ error: message });
  }
});

/**
 * POST /api/extension/userscript
 * Generates a standalone Tampermonkey / Violentmonkey userscript (.user.js)
 * for Firefox Android, Edge Android, Safari iOS Userscripts, and desktop browsers.
 */
app.post('/api/extension/userscript', (req, res) => {
  try {
    const {
      safeLevel,
      safeColor,
      safeSize,
      safeBracket,
      safeSensitivity,
      autoActivate,
      mergedDict,
      safeKnown,
      safeIgnored,
    } = sanitizeExtensionBody((req.body || {}) as Record<string, unknown>);

    const userScript = `// ==UserScript==
// @name         SubGloss v3.0 — Universal Bangla Subtitles
// @namespace    https://subgloss.local/
// @version      3.0.0
// @description  Auto-activates on YouTube, anime & movie streaming sites, nested iframes & HTML5 video tracks on mobile & PC browsers with 1-word colored Bangla brackets.
// @match        *://*/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      translate.googleapis.com
// @connect      api.mymemory.translated.net
// ==/UserScript==

(() => {
  'use strict';
  if (window.__SUBGLOSS_US_LOADED__) return;
  window.__SUBGLOSS_US_LOADED__ = true;

  const CEFR_RANK = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 };
  const INLINE_SUB_TAGS = new Set(['BR', 'I', 'B', 'EM', 'STRONG', 'U', 'FONT', 'SPAN']);
  const SELECTORS = [
    '.ytp-caption-segment',
    '.jw-text-track-cue',
    '.jw-captions-text',
    '.jw-captions span',
    '.jw-text-track-display > div',
    '.art-subtitle',
    '.art-subtitle-line',
    '.plyr__caption',
    '.vjs-text-track-cue > div',
    '.vjs-text-track-cue',
    '.dplayer-subtitle',
    '.shaka-text-container span',
    '.fluid_subtitles_container',
    '.vds-captions [data-part="cue"]',
    '[data-part="cue"]',
    '.fp-captions p',
    '.cc-overlay',
    '.mejs__captions-text',
    '.bmpui-ui-subtitle-label',
    '.videoSubtitles',
    '.bpx-player-subtitle-panel-text',
    '.dss-subtitle-renderer-cue',
    '.player-timedtext-text-container span',
    '.atvwebplayersdk-captions-text',
    '[data-purpose="captions-cue-text"]',
    '.subtitle-text',
    '.caption-line',
    '[class*="subtitle-cue" i]',
    '[class*="caption-cue" i]'
  ].join(',');

  const CONFIG = ${JSON.stringify({
    cefrLevel: safeLevel,
    translationColor: safeColor,
    translationFontSize: safeSize,
    bracketStyle: safeBracket,
    sensitivity: safeSensitivity,
    autoActivate,
  })};
  const DICT = ${JSON.stringify(mergedDict)};
  const PHRASES = ${JSON.stringify(COMPACT_PHRASES)};
  const EASY = new Set(${JSON.stringify(COMMON_EASY_WORDS)});
  const SKIP = new Set(${JSON.stringify(ANIME_SLANG_SKIP_WORDS)});
  const IRREG = ${JSON.stringify(IRREGULAR_LEMMAS)};
  const IGNORED = new Set(${JSON.stringify(safeIgnored)});

  let knownSet = new Set(typeof GM_getValue === 'function' ? GM_getValue('sg_known', ${JSON.stringify(safeKnown)}) : ${JSON.stringify(safeKnown)});
  const rawCached = typeof GM_getValue === 'function' ? GM_getValue('sg_cache_v4', {}) : {};
  const cachedWords = {};
  for (const [k, v] of Object.entries(rawCached || {})) {
    if (typeof v === 'string' && /[\\u0980-\\u09FF]{2,}/.test(v)) cachedWords[k] = { b: v, l: 'B2' };
    else if (v && typeof v === 'object' && typeof v.b === 'string' && /[\\u0980-\\u09FF]{2,}/.test(v.b)) cachedWords[k] = { b: v.b, l: v.l || 'B2' };
  }

  let enabled = Boolean(CONFIG.autoActivate);
  const pending = new Set();
  const failed = new Set();
  const hookedTracks = new WeakSet();
  const hijackedTracks = new Set();
  const nativeOverlays = new WeakMap();
  let mutating = false;

  const style = document.createElement('style');
  style.textContent =
    '.subgloss-bn{color:' + CONFIG.translationColor + ' !important;font-size:' + CONFIG.translationFontSize + 'px !important;font-weight:600 !important;margin-left:3px !important;cursor:pointer !important;pointer-events:auto !important;text-shadow:0 1px 4px rgba(0,0,0,0.95) !important;}' +
    '.subgloss-us-overlay{position:fixed !important;z-index:2147483645 !important;display:none;justify-content:center !important;pointer-events:none !important;padding:0 4% !important;box-sizing:border-box !important;}' +
    '.subgloss-us-box{background:rgba(8,9,12,0.84) !important;color:#fff !important;padding:6px 14px !important;border-radius:8px !important;font-size:18px !important;line-height:1.45 !important;text-align:center !important;max-width:92% !important;}';
  (document.head || document.documentElement).appendChild(style);

  const openB = CONFIG.bracketStyle === 'square' ? '[' : CONFIG.bracketStyle === 'curly' ? '{' : '(';
  const closeB = CONFIG.bracketStyle === 'square' ? ']' : CONFIG.bracketStyle === 'curly' ? '}' : ')';
  const threshold = Math.min(6, Math.max(1, (CEFR_RANK[CONFIG.cefrLevel] || 3) + (CONFIG.sensitivity === 'fewer' ? 1 : CONFIG.sensitivity === 'more' ? -1 : 0)));

  function toSingle(raw) {
    const cleaned = String(raw || '').split(/[\\/,|;।:\\n]/)[0].replace(/[()[\\]{}"'“”]/g, '').trim();
    const parts = cleaned.split(/\\s+/).filter(Boolean);
    for (let i = 0; i < parts.length; i++) {
      if (/[\\u0980-\\u09FF]{2,}/.test(parts[i])) return parts[i];
    }
    return '';
  }

  function cleanWord(raw) {
    return raw.replace(/(?:'s|’s)(?=[^a-zA-Z]*$)/i, '').toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, '').replace(/['’]/g, '');
  }

  function getLemmas(clean) {
    const out = [clean];
    const push = (w) => { if (w && w.length >= 2 && out.indexOf(w) === -1) out.push(w); };
    if (IRREG[clean]) push(IRREG[clean]);
    if (clean.endsWith('ies') && clean.length > 4) push(clean.slice(0, -3) + 'y');
    if (clean.endsWith('ied') && clean.length > 4) push(clean.slice(0, -3) + 'y');
    if (clean.endsWith('es') && clean.length > 4) push(clean.slice(0, -2));
    if (clean.endsWith('s') && clean.length > 3 && !clean.endsWith('ss')) push(clean.slice(0, -1));
    if (clean.endsWith('ed') && clean.length > 4) {
      const st = clean.slice(0, -2);
      push(st); push(clean.slice(0, -1));
      if (st.length >= 3 && st[st.length - 1] === st[st.length - 2]) push(st.slice(0, -1));
    }
    if (clean.endsWith('ing') && clean.length > 5) {
      const st = clean.slice(0, -3);
      push(st); push(st + 'e');
      if (st.length >= 3 && st[st.length - 1] === st[st.length - 2]) push(st.slice(0, -1));
    }
    if (clean.endsWith('ly') && clean.length > 4) { push(clean.slice(0, -2)); push(clean.slice(0, -2) + 'e'); }
    return out;
  }

  function estimateCefr(word) {
    const cands = getLemmas(word);
    for (const c of cands) { if (DICT[c]) return DICT[c].l; }
    for (const c of cands) { if (EASY.has(c)) return 'A1'; }
    let base = cands[0];
    for (const c of cands) { if (c.length < base.length && c.length >= 3) base = c; }
    if (base.length >= 13 || /(itude|acious|iloquy|escence|ocracy|phobia)$/.test(base)) return 'C2';
    if (base.length >= 10 && /(tion|sion|ment|ance|ence|ity|ism|ist|ize|ate|ive|ary|ory)$/.test(base)) return 'C1';
    if (base.length >= 8 || /(tion|sion|ance|ence|ible|able|ous|ive|ity)$/.test(base)) return 'B2';
    return base.length >= 6 ? 'B1' : 'A2';
  }

  function speakEnglish(text) {
    try {
      if (!text || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = 'en-US';
      u.rate = 0.94;
      window.speechSynthesis.speak(u);
    } catch {}
  }

  function saveTranslation(word, bn) {
    if (!bn || !/[\\u0980-\\u09FF]{2,}/.test(bn)) {
      failed.add(word);
      return;
    }
    cachedWords[word] = { b: bn, l: estimateCefr(word) };
    if (typeof GM_setValue === 'function') GM_setValue('sg_cache_v4', cachedWords);
    scan(true);
  }

  function fetchFromMyMemory(word) {
    if (typeof GM_xmlhttpRequest !== 'function') {
      pending.delete(word);
      failed.add(word);
      return;
    }
    GM_xmlhttpRequest({
      method: 'GET',
      url: 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(word) + '&langpair=en|bn',
      onload: (resp) => {
        pending.delete(word);
        try {
          const data = JSON.parse(resp.responseText);
          saveTranslation(word, toSingle(data && data.responseData && data.responseData.translatedText));
        } catch {
          failed.add(word);
        }
      },
      onerror: () => {
        pending.delete(word);
        failed.add(word);
      }
    });
  }

  function fetchDynamic(word) {
    if (pending.has(word) || failed.has(word) || cachedWords[word] || typeof GM_xmlhttpRequest !== 'function') return;
    pending.add(word);
    GM_xmlhttpRequest({
      method: 'GET',
      url: 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=bn&dt=t&dt=bd&q=' + encodeURIComponent(word),
      onload: (resp) => {
        try {
          const txt = String(resp.responseText || '').trim();
          if (!txt || txt.startsWith('<')) {
            fetchFromMyMemory(word);
            return;
          }
          const data = JSON.parse(txt);
          let bn = toSingle(data && data[0] && data[0][0] && data[0][0][0]);
          if (!bn) bn = toSingle(data && data[1] && data[1][0] && data[1][0][1] && data[1][0][1][0]);
          if (bn) {
            pending.delete(word);
            saveTranslation(word, bn);
          } else {
            fetchFromMyMemory(word);
          }
        } catch {
          fetchFromMyMemory(word);
        }
      },
      onerror: () => fetchFromMyMemory(word)
    });
  }

  function tryMatchUsPhrase(parts, startIdx) {
    for (const wc of [4, 3, 2]) {
      const endIdx = startIdx + (wc - 1) * 2;
      if (endIdx >= parts.length) continue;
      let broken = false;
      const exW = [], lmW = [];
      for (let w = 0; w < wc; w++) {
        const t = parts[startIdx + w * 2];
        if (!t || !t.trim() || (w < wc - 1 && /[.!?,;:—–]$/.test(t.trim()))) { broken = true; break; }
        const ex = cleanWord(t);
        if (!ex) { broken = true; break; }
        const lm = getLemmas(ex);
        exW.push(ex);
        lmW.push(w === 0 ? lm[lm.length - 1] : ex);
      }
      if (broken) continue;
      const hitKey = PHRASES[exW.join(' ')] ? exW.join(' ') : PHRASES[lmW.join(' ')] ? lmW.join(' ') : '';
      if (hitKey) {
        if (knownSet.has(hitKey)) return { spanEnd: endIdx, rawSpan: parts.slice(startIdx, endIdx + 1).join(''), skip: true };
        const e = PHRASES[hitKey];
        const r = CEFR_RANK[e.l] || 3;
        return { spanEnd: endIdx, rawSpan: parts.slice(startIdx, endIdx + 1).join(''), key: hitKey, bn: (threshold >= 6 ? r >= 6 : r > threshold) ? e.b : '' };
      }
    }
    return null;
  }

  function lookup(raw, isProper) {
    const clean = cleanWord(raw);
    if (!clean || clean.length < 3 || /\\d/.test(clean) || isProper || IGNORED.has(clean)) return null;
    const tries = getLemmas(clean);

    for (const k of tries) {
      if (knownSet.has(k) || IGNORED.has(k) || SKIP.has(k)) return null;
      if (DICT[k]) {
        const wRank = CEFR_RANK[DICT[k].l] || 4;
        return (threshold >= 6 ? wRank >= 6 : wRank > threshold) ? { key: k, bn: DICT[k].b } : null;
      }
      if (cachedWords[k]) {
        const wRank = CEFR_RANK[cachedWords[k].l] || 4;
        return (threshold >= 6 ? wRank >= 6 : wRank > threshold) ? { key: k, bn: cachedWords[k].b } : null;
      }
      if (EASY.has(k)) return null;
    }

    const estRank = CEFR_RANK[estimateCefr(clean)] || 3;
    if (clean.length >= 4 && (threshold >= 6 ? estRank >= 6 : estRank > threshold) && !failed.has(clean)) {
      fetchDynamic(clean);
      return { pending: true };
    }
    return null;
  }

  function queryDeep(root, sel, out = []) {
    try { root.querySelectorAll(sel).forEach((el) => out.push(el)); } catch {}
    const all = root.querySelectorAll ? root.querySelectorAll('*') : [];
    for (let i = 0; i < all.length; i++) {
      if (all[i].shadowRoot) queryDeep(all[i].shadowRoot, sel, out);
    }
    return out;
  }

  function buildFrag(raw) {
    const parts = raw.split(/(\\s+)/);
    const hasLower = /[a-z]/.test(raw);
    let atStart = true;
    let changed = false;
    let hasPending = false;
    const frag = document.createDocumentFragment();

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part.trim()) { frag.appendChild(document.createTextNode(part)); continue; }
      const pHit = tryMatchUsPhrase(parts, i);
      if (pHit) {
        frag.appendChild(document.createTextNode(pHit.rawSpan));
        if (!pHit.skip && pHit.bn) {
          changed = true;
          const s = document.createElement('span');
          s.className = 'subgloss-bn';
          s.textContent = ' ' + openB + pHit.bn + closeB;
          s.title = 'Click to pronounce (Alt+Click to mark known)';
          s.addEventListener('click', (e) => {
            e.stopPropagation();
            if (e.altKey) {
              knownSet.add(pHit.key);
              if (typeof GM_setValue === 'function') GM_setValue('sg_known', Array.from(knownSet));
              s.remove();
            } else {
              speakEnglish(pHit.key);
            }
          });
          frag.appendChild(s);
        }
        atStart = /[.!?…:—–]["'”’)\\]]*$/.test(pHit.rawSpan.trim());
        i = pHit.spanEnd;
        continue;
      }
      const stripped = part.replace(/^["'“‘([—–-]+|[^a-zA-Z'’]+$/g, '');
      const isProper = hasLower && (/^[A-Z][a-z]+['’]s$/.test(stripped) || (!atStart && /^[A-Z][a-z]+$/.test(stripped)));
      const match = lookup(part, isProper);
      frag.appendChild(document.createTextNode(part));
      if (match && match.pending) {
        hasPending = true;
      } else if (match && match.bn) {
        changed = true;
        const s = document.createElement('span');
        s.className = 'subgloss-bn';
        s.textContent = ' ' + openB + match.bn + closeB;
        s.title = 'Click to pronounce (Alt+Click to mark known)';
        s.addEventListener('click', (e) => {
          e.stopPropagation();
          if (e.altKey) {
            knownSet.add(match.key);
            if (typeof GM_setValue === 'function') GM_setValue('sg_known', Array.from(knownSet));
            s.remove();
          } else {
            speakEnglish(match.key);
          }
        });
        frag.appendChild(s);
      }
      atStart = /[.!?…:—–]["'”’)\\]]*$/.test(part.trim());
    }
    return { frag, changed, hasPending };
  }

  function renderNativeCue(video, track) {
    const host = document.fullscreenElement || document.body || document.documentElement;
    if (!host) return;
    let ov = nativeOverlays.get(video);
    if (!ov || !ov.isConnected || ov.parentElement !== host) {
      if (ov) ov.remove();
      ov = document.createElement('div');
      ov.className = 'subgloss-us-overlay';
      host.appendChild(ov);
      nativeOverlays.set(video, ov);
    }
    if (!enabled || !track.activeCues || track.activeCues.length === 0) {
      ov.style.display = 'none';
      return;
    }
    const r = video.getBoundingClientRect();
    if (r.width < 120 || r.height < 80) { ov.style.display = 'none'; return; }
    ov.style.left = Math.round(r.left) + 'px';
    ov.style.width = Math.round(r.width) + 'px';
    ov.style.top = Math.round(r.top + r.height * 0.84) + 'px';
    const lines = Array.from(track.activeCues).map((c) => String(c.text || '').replace(/<[^>]+>/g, '').trim()).filter(Boolean);
    if (!lines.length) { ov.style.display = 'none'; return; }
    mutating = true;
    try {
      ov.textContent = '';
      const box = document.createElement('div');
      box.className = 'subgloss-us-box';
      lines.forEach((line, idx) => {
        if (idx > 0) box.appendChild(document.createElement('br'));
        box.appendChild(buildFrag(line).frag);
      });
      ov.appendChild(box);
      ov.style.display = 'flex';
    } finally {
      mutating = false;
    }
  }

  function hookTracks() {
    queryDeep(document, 'video').forEach((video) => {
      Array.from(video.textTracks || []).forEach((track) => {
        if (track.kind !== 'subtitles' && track.kind !== 'captions' && track.kind !== '') return;
        if (!hookedTracks.has(track)) {
          hookedTracks.add(track);
          track.addEventListener('cuechange', () => {
            if (hijackedTracks.has(track) && enabled) renderNativeCue(video, track);
          });
        }
        if (enabled && track.mode === 'showing') {
          hijackedTracks.add(track);
          track.mode = 'hidden';
        }
        if (hijackedTracks.has(track)) {
          if (!enabled) {
            track.mode = 'showing';
            hijackedTracks.delete(track);
            const ov = nativeOverlays.get(video);
            if (ov) ov.style.display = 'none';
          } else {
            renderNativeCue(video, track);
          }
        }
      });
    });
  }

  function scan(force) {
    if (mutating || !enabled) return;
    queryDeep(document, SELECTORS).forEach((el) => {
      if (el.closest('.subgloss-us-overlay') || el.classList.contains('subgloss-bn')) return;
      if (Array.from(el.children).some((c) => !c.classList.contains('subgloss-bn') && !INLINE_SUB_TAGS.has(c.tagName))) return;
      const clone = el.cloneNode(true);
      clone.querySelectorAll('.subgloss-bn').forEach((n) => n.remove());
      const cleanTxt = (clone.textContent || '').trim();
      if (!cleanTxt || cleanTxt.length < 3 || cleanTxt.length > 360) return;
      if (!force && (el.dataset.sgDone === cleanTxt || el.dataset.sgPending === cleanTxt)) return;
      mutating = true;
      try {
        el.querySelectorAll('.subgloss-bn').forEach((n) => n.remove());
        el.normalize();
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
        const list = [];
        let n = walker.nextNode();
        while (n) {
          if (n.parentElement && !n.parentElement.closest('.subgloss-bn') && n.nodeValue.trim()) list.push(n);
          n = walker.nextNode();
        }
        let anyPending = false;
        list.forEach((tNode) => {
          const { frag, changed, hasPending } = buildFrag(tNode.nodeValue || '');
          if (hasPending) anyPending = true;
          if (changed && tNode.parentNode) tNode.parentNode.replaceChild(frag, tNode);
        });
        if (anyPending) {
          el.dataset.sgPending = cleanTxt;
          delete el.dataset.sgDone;
        } else {
          el.dataset.sgDone = cleanTxt;
          delete el.dataset.sgPending;
        }
      } finally {
        mutating = false;
      }
    });
    hookTracks();
  }

  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.key.toLowerCase() === 's') {
      enabled = !enabled;
      if (!enabled) document.querySelectorAll('.subgloss-bn').forEach((n) => n.remove());
      else scan(true);
    }
  });

  new MutationObserver(() => scan(false)).observe(document.documentElement || document, { childList: true, subtree: true, characterData: true });
  setInterval(() => scan(false), 450);
})();
`;

    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="subgloss.user.js"');
    res.send(userScript);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to build userscript.';
    res.status(500).json({ error: message });
  }
});

/**
 * POST /api/android/apk-project
 * Packages a complete, compilable Native Android (Kotlin + Jetpack Compose) APK project ZIP
 * with a 1-click GitHub Actions APK builder and pre-seeded local Bangla dictionary & memory.
 */
app.post('/api/android/apk-project', async (req, res) => {
  try {
    const rawBody = (req.body || {}) as Record<string, unknown>;
    const {
      safeLevel,
      safeColor,
      safeSize,
      safeBracket,
      safeSensitivity,
      mergedDict,
      safeKnown,
      safeIgnored,
    } = sanitizeExtensionBody(rawBody);

    const powerMode = rawBody.powerMode === 'balanced' ? 'balanced' : 'ultra-low';
    const overlayPosition =
      rawBody.overlayPosition === 'top-margin' ? 'top-margin' : 'above-subs';
    const overlayOffsetPercent =
      typeof rawBody.overlayOffsetPercent === 'number' && Number.isFinite(rawBody.overlayOffsetPercent)
        ? Math.max(8, Math.min(88, Math.round(rawBody.overlayOffsetPercent)))
        : overlayPosition === 'top-margin'
          ? 12
          : 60;
    const allowAllApps = rawBody.allowAllApps !== false;
    const targetPackages = Array.isArray(rawBody.targetPackages)
      ? rawBody.targetPackages
          .filter((p): p is string => typeof p === 'string' && /^[a-z0-9._-]+$/i.test(p))
          .slice(0, 30)
      : DEFAULT_ANDROID_PACKAGES;

    const zipBuffer = await buildAndroidApkProjectZip({
      cefrLevel: safeLevel,
      translationColor: safeColor,
      translationFontSize: safeSize,
      bracketStyle: safeBracket as 'round' | 'square' | 'curly',
      sensitivity: safeSensitivity as 'fewer' | 'balanced' | 'more',
      powerMode,
      overlayPosition,
      overlayOffsetPercent,
      allowAllApps,
      targetPackages: targetPackages.length > 0 ? targetPackages : DEFAULT_ANDROID_PACKAGES,
      knownWords: safeKnown,
      ignoredNames: safeIgnored,
      lexicon: mergedDict,
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="SubGloss-Android-APK-Project.zip"');
    res.send(zipBuffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to build Android APK project.';
    console.error('Error in /api/android/apk-project:', message);
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    // In Express middlewareMode with HMR disabled, Vite's /@vite/client still
    // attempts a WebSocket connection to port 24678, which fails behind HTTPS
    // proxies. Keep all CSS/module helpers intact while skipping WS connect.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
          'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} }); /* HMR WebSocket disabled in middlewareMode */',
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SubGloss server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
