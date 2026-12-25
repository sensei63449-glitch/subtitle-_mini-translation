import {
  CEFR_RANK,
  type CefrLevel,
  type SensitivityMode,
  type SubtitleCue,
  type TrackedWord,
  type WordGloss,
} from '../types';
import {
  BASE_LEXICON,
  PHRASE_MAP,
  getLemmaCandidates,
  isAnimeOrSlangNoise,
} from '../data/lexicon';

/**
 * Parse SRT, WebVTT, or ASS timestamp strings (HH:MM:SS,mmm, H:MM:SS.cc, or MM:SS.mmm) into seconds.
 */
function parseTimestamp(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 0;
}

/**
 * Parse .srt, .vtt, .ass/.ssa, or plain-text lines into timed SubtitleCue entries.
 */
export function parseSubtitles(rawText: string): SubtitleCue[] {
  const normalized = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
  if (!normalized) return [];

  // ASS / SSA dialogue lines
  if (/^Dialogue:/im.test(normalized)) {
    const cues: SubtitleCue[] = [];
    const lines = normalized.split('\n');
    let idx = 0;
    for (const line of lines) {
      if (!/^Dialogue:/i.test(line.trim())) continue;
      // Format: Dialogue: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
      const payload = line.replace(/^Dialogue:\s*/i, '');
      const fields = payload.split(',');
      if (fields.length < 10) continue;
      const startSec = parseTimestamp(fields[1]);
      const endSec = Math.max(startSec + 0.5, parseTimestamp(fields[2]));
      const text = fields
        .slice(9)
        .join(',')
        .replace(/\{[^}]*\}/g, '')
        .replace(/\\N|\\n/g, ' ')
        .replace(/\\h/g, ' ')
        .trim();
      if (text) {
        idx += 1;
        cues.push({ id: `cue-${idx}`, startSec, endSec, text });
      }
    }
    if (cues.length > 0) return cues;
  }

  // SRT / WebVTT timing arrows
  if (normalized.includes('-->')) {
    const blocks = normalized
      .replace(/^WEBVTT[^\n]*\n+/i, '')
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean);

    const cues: SubtitleCue[] = [];
    for (let i = 0; i < blocks.length; i++) {
      const lines = blocks[i]
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const timingLineIdx = lines.findIndex((l) => l.includes('-->'));
      if (timingLineIdx === -1) continue;

      const [startRaw, endAndSettings] = lines[timingLineIdx].split('-->');
      const endRaw = (endAndSettings || '').trim().split(/\s+/)[0] || '';
      const startSec = parseTimestamp(startRaw);
      const endSec = Math.max(startSec + 0.6, parseTimestamp(endRaw));
      const text = lines
        .slice(timingLineIdx + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .replace(/\{[^}]+\}/g, '')
        .trim();

      if (text) {
        cues.push({
          id: `cue-${i + 1}`,
          startSec,
          endSec,
          text,
        });
      }
    }
    return cues;
  }

  // Fallback: treat each non-empty line/sentence as a 5-second cue
  const plainLines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return plainLines.map((line, idx) => ({
    id: `cue-${idx + 1}`,
    startSec: idx * 5,
    endSec: idx * 5 + 4.8,
    text: line,
  }));
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Look up a word or inflected English form in custom overrides + audited base lexicon.
 * Automatically filters out Japanese anime romanizations and casual slang noise.
 */
export function lookupGloss(
  rawWord: string,
  customGlosses: Record<string, WordGloss>
): WordGloss | null {
  const cands = getLemmaCandidates(rawWord);
  if (cands.length === 0 || cands[0].length < 3) return null;

  // User custom overrides always win first (even if they explicitly added a slang/anime word)
  for (const key of cands) {
    if (customGlosses[key]) return customGlosses[key];
  }

  // Skip Japanese anime terms, honorifics, and casual spoken filler
  if (isAnimeOrSlangNoise(rawWord)) return null;

  for (const key of cands) {
    if (BASE_LEXICON[key]) return BASE_LEXICON[key];
  }
  return null;
}

/**
 * Decide whether a word or phrase should show an inline Bangla gloss for the learner,
 * factoring in CEFR level, sensitivity dial, and local known/learning overrides.
 */
export function shouldTranslateWord(
  gloss: WordGloss,
  userLevel: CefrLevel,
  trackedMap: Record<string, TrackedWord>,
  sensitivity: SensitivityMode = 'balanced'
): boolean {
  const key = gloss.word.toLowerCase();
  const tracked = trackedMap[key];
  if (tracked?.status === 'known') return false;
  if (tracked?.status === 'learning') return true;

  const baseUserRank = CEFR_RANK[userLevel];
  const offset = sensitivity === 'fewer' ? 1 : sensitivity === 'more' ? -1 : 0;
  const effectiveThreshold = Math.min(6, Math.max(1, baseUserRank + offset));
  const wordRank = CEFR_RANK[gloss.cefr];

  if (effectiveThreshold >= 6) {
    return wordRank >= 6;
  }
  return wordRank > effectiveThreshold;
}

export interface RenderedToken {
  raw: string;
  cleanKey: string;
  gloss: WordGloss | null;
  showTranslation: boolean;
  isKnown: boolean;
  isProperNoun: boolean;
  isPhrase?: boolean;
}

function cleanSingleAlpha(part: string): string {
  return part
    .replace(/^["'“‘(\[—–-]+|[^a-zA-Z'’]+$/g, '')
    .replace(/(?:'s|’s)$/i, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

function tryMatchPhrase(
  parts: string[],
  startIdx: number,
  customGlosses: Record<string, WordGloss> = {}
): { spanEnd: number; rawSpan: string; gloss: WordGloss } | null {
  // parts alternates word, whitespace, word, whitespace...
  // Check 4-word, 3-word, then 2-word spans (longest match wins)
  const firstTok = parts[startIdx];
  const firstCandidates = getLemmaCandidates(firstTok || '');
  if (firstCandidates.length === 0) return null;

  for (const wordCount of [4, 3, 2]) {
    const endIdx = startIdx + (wordCount - 1) * 2;
    if (endIdx >= parts.length) continue;

    // Stop if any internal word ends with hard sentence punctuation
    let broken = false;
    const tailWords: string[] = [];

    for (let w = 0; w < wordCount; w++) {
      const idx = startIdx + w * 2;
      const tok = parts[idx];
      if (!tok || !tok.trim()) {
        broken = true;
        break;
      }
      if (w < wordCount - 1 && /[.!?,;:—–]$/.test(tok.trim())) {
        broken = true;
        break;
      }
      const exact = cleanSingleAlpha(tok);
      if (!exact) {
        broken = true;
        break;
      }
      if (w > 0) tailWords.push(exact);
    }

    if (broken) continue;

    const tailJoined = tailWords.join(' ');
    for (const head of firstCandidates) {
      const key = `${head} ${tailJoined}`;
      const matchedCustom = customGlosses[key];
      if (matchedCustom) {
        return {
          spanEnd: endIdx,
          rawSpan: parts.slice(startIdx, endIdx + 1).join(''),
          gloss: matchedCustom,
        };
      }

      const matchedPhrase = PHRASE_MAP[key];
      if (matchedPhrase) {
        return {
          spanEnd: endIdx,
          rawSpan: parts.slice(startIdx, endIdx + 1).join(''),
          gloss: {
            word: matchedPhrase.phrase,
            bangla: matchedPhrase.bangla,
            cefr: matchedPhrase.cefr,
            pos: 'phrase',
          },
        };
      }
    }
  }

  return null;
}

/**
 * Tokenize a subtitle line into words, phrases & whitespace while annotating difficult
 * vocabulary and idioms, and skipping proper nouns, anime terms, and spoken slang.
 */
export function annotateSubtitleLine(
  text: string,
  userLevel: CefrLevel,
  trackedMap: Record<string, TrackedWord>,
  customGlosses: Record<string, WordGloss>,
  sensitivity: SensitivityMode = 'balanced',
  ignoredNames: string[] = []
): RenderedToken[] {
  const parts = text.split(/(\s+)/);
  const hasLowercase = /[a-z]/.test(text);
  const ignoredSet = new Set(ignoredNames.map((n) => n.toLowerCase().trim()));
  const tokens: RenderedToken[] = [];
  let atSentenceStart = true;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part.trim()) {
      tokens.push({
        raw: part,
        cleanKey: '',
        gloss: null,
        showTranslation: false,
        isKnown: false,
        isProperNoun: false,
      });
      continue;
    }

    // 1. Try multi-word idiom / phrasal verb match first (longest match wins)
    const phraseHit = tryMatchPhrase(parts, i, customGlosses);
    if (phraseHit) {
      const key = phraseHit.gloss.word.toLowerCase();
      const isKnown = trackedMap[key]?.status === 'known';
      const showTranslation = shouldTranslateWord(
        phraseHit.gloss,
        userLevel,
        trackedMap,
        sensitivity
      );
      tokens.push({
        raw: phraseHit.rawSpan,
        cleanKey: key,
        gloss: phraseHit.gloss,
        showTranslation,
        isKnown,
        isProperNoun: false,
        isPhrase: true,
      });
      atSentenceStart = /[.!?…:—–]["'”’)\]]*$/.test(phraseHit.rawSpan.trim());
      i = phraseHit.spanEnd;
      continue;
    }

    const stripped = part.replace(/^["'“‘(\[—–-]+|[^a-zA-Z'’]+$/g, '');
    const cleanWord = stripped
      .replace(/(?:'s|’s)$/i, '')
      .toLowerCase()
      .replace(/[^a-z]/g, '');

    const isProperNoun =
      ignoredSet.has(cleanWord) ||
      (hasLowercase &&
        stripped.length > 0 &&
        (/^[A-Z][a-z]+['’]s$/.test(stripped) ||
          (!atSentenceStart && /^[A-Z][a-z]+$/.test(stripped))));

    atSentenceStart = /[.!?…:—–]["'”’)\]]*$/.test(part.trim());

    if (isProperNoun) {
      tokens.push({
        raw: part,
        cleanKey: cleanWord,
        gloss: null,
        showTranslation: false,
        isKnown: false,
        isProperNoun: true,
      });
      continue;
    }

    const gloss = lookupGloss(part, customGlosses);
    if (!gloss) {
      tokens.push({
        raw: part,
        cleanKey: cleanWord,
        gloss: null,
        showTranslation: false,
        isKnown: false,
        isProperNoun: false,
      });
      continue;
    }

    const key = gloss.word.toLowerCase();
    const isKnown = trackedMap[key]?.status === 'known';
    const showTranslation = shouldTranslateWord(gloss, userLevel, trackedMap, sensitivity);

    tokens.push({
      raw: part,
      cleanKey: key,
      gloss,
      showTranslation,
      isKnown,
      isProperNoun: false,
    });
  }

  return tokens;
}

/**
 * Ensures inline subtitle brackets always display strictly 1 single Bangla word
 * (no slash-separated alternatives, explanations, or multi-word phrases).
 */
export function toSingleBanglaWord(raw: string): string {
  const cleaned = raw
    .split(/[\/,|;।]/)[0]
    .replace(/[()[\]{}]/g, '')
    .trim();
  const firstWord = cleaned.split(/\s+/)[0];
  return firstWord || cleaned;
}
