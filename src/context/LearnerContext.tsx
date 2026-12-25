import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { BASE_LEXICON, estimateWordCefr } from '../data/lexicon';
import {
  DEFAULT_PREFERENCES,
  type CefrLevel,
  type SubGlossSyncPayload,
  type SubtitlePreferences,
  type TestResultRecord,
  type TrackedWord,
  type WordGloss,
} from '../types';
import { toSingleBanglaWord } from '../utils/subtitleParser';

const LOCAL_DISK_KEY = 'subgloss_local_disk_v1';
const LEGACY_GUEST_KEY = 'subgloss_guest_state_v1';

interface LocalDiskState {
  version: 2;
  cefrLevel: CefrLevel;
  proficiencyScore: number;
  testsCompleted: number;
  preferences: SubtitlePreferences;
  testHistory: TestResultRecord[];
  trackedWords: Record<string, TrackedWord>;
  customGlosses: Record<string, WordGloss>;
  ignoredNames: string[];
}

function loadLocalDiskState(): LocalDiskState {
  try {
    const raw = localStorage.getItem(LOCAL_DISK_KEY) || localStorage.getItem(LEGACY_GUEST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalDiskState>;
      return {
        version: 2,
        cefrLevel: parsed.cefrLevel || 'B1',
        proficiencyScore: typeof parsed.proficiencyScore === 'number' ? parsed.proficiencyScore : 48,
        testsCompleted: typeof parsed.testsCompleted === 'number' ? parsed.testsCompleted : 0,
        preferences: { ...DEFAULT_PREFERENCES, ...(parsed.preferences || {}) },
        testHistory: Array.isArray(parsed.testHistory) ? parsed.testHistory : [],
        trackedWords: parsed.trackedWords || {},
        customGlosses: parsed.customGlosses || {},
        ignoredNames: Array.isArray(parsed.ignoredNames) ? parsed.ignoredNames : [],
      };
    }
  } catch {
    // Fallback to fresh local disk state
  }
  return {
    version: 2,
    cefrLevel: 'B1',
    proficiencyScore: 48,
    testsCompleted: 0,
    preferences: { ...DEFAULT_PREFERENCES },
    testHistory: [],
    trackedWords: {},
    customGlosses: {},
    ignoredNames: [],
  };
}

function writeLocalDiskState(state: LocalDiskState) {
  try {
    localStorage.setItem(LOCAL_DISK_KEY, JSON.stringify(state));
  } catch {
    // Ignore browser disk quota errors
  }
}

interface SyncMergeSummary {
  addedKnown: number;
  addedGlosses: number;
  addedIgnored: number;
}

interface LearnerContextValue {
  cefrLevel: CefrLevel;
  proficiencyScore: number;
  testsCompleted: number;
  preferences: SubtitlePreferences;
  testHistory: TestResultRecord[];
  trackedWords: Record<string, TrackedWord>;
  customGlosses: Record<string, WordGloss>;
  ignoredNames: string[];
  toastMessage: string | null;
  updatePreferences: (partial: Partial<SubtitlePreferences>) => void;
  setManualCefrLevel: (level: CefrLevel) => void;
  toggleWordStatus: (
    word: string,
    bangla: string,
    cefr: CefrLevel,
    nextStatus: 'known' | 'learning',
    source?: 'test' | 'subtitle' | 'manual' | 'extension',
    silent?: boolean
  ) => void;
  addIgnoredName: (name: string) => void;
  removeIgnoredName: (name: string) => void;
  recordTestCompletion: (params: {
    score: number;
    totalQuestions: number;
    assignedLevel: CefrLevel;
    proficiencyScore: number;
    masteredWords: Array<{ word: string; bangla: string; cefr: CefrLevel }>;
    missedWords: Array<{ word: string; bangla: string; cefr: CefrLevel }>;
  }) => void;
  mergeCustomGlosses: (words: WordGloss[]) => void;
  updateWordCategory: (word: string, nextCefr: CefrLevel, nextBangla?: string) => void;
  exportLocalBackup: () => void;
  importLocalBackup: (file: File) => Promise<SyncMergeSummary | null>;
  showToast: (msg: string) => void;
}

const LearnerContext = createContext<LearnerContextValue | null>(null);

export function LearnerProvider({ children }: { children: React.ReactNode }) {
  const initial = useRef<LocalDiskState>(loadLocalDiskState());

  const [cefrLevel, setCefrLevel] = useState<CefrLevel>(initial.current.cefrLevel);
  const [proficiencyScore, setProficiencyScore] = useState<number>(initial.current.proficiencyScore);
  const [testsCompleted, setTestsCompleted] = useState<number>(initial.current.testsCompleted);
  const [preferences, setPreferences] = useState<SubtitlePreferences>(initial.current.preferences);
  const [testHistory, setTestHistory] = useState<TestResultRecord[]>(initial.current.testHistory);
  const [trackedWords, setTrackedWords] = useState<Record<string, TrackedWord>>(
    initial.current.trackedWords
  );
  const [customGlosses, setCustomGlosses] = useState<Record<string, WordGloss>>(
    initial.current.customGlosses
  );
  const [ignoredNames, setIgnoredNames] = useState<string[]>(initial.current.ignoredNames);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3400);
  }, []);

  // Persist every change strictly to local device disk (zero cloud)
  useEffect(() => {
    writeLocalDiskState({
      version: 2,
      cefrLevel,
      proficiencyScore,
      testsCompleted,
      preferences,
      testHistory,
      trackedWords,
      customGlosses,
      ignoredNames,
    });
  }, [
    cefrLevel,
    proficiencyScore,
    testsCompleted,
    preferences,
    testHistory,
    trackedWords,
    customGlosses,
    ignoredNames,
  ]);

  const updatePreferences = useCallback((partial: Partial<SubtitlePreferences>) => {
    setPreferences((prev) => ({ ...prev, ...partial }));
  }, []);

  const setManualCefrLevel = useCallback(
    (level: CefrLevel) => {
      setCefrLevel(level);
      showToast(`Subtitle threshold set to ${level} (saved locally).`);
    },
    [showToast]
  );

  const toggleWordStatus = useCallback(
    (
      word: string,
      bangla: string,
      cefr: CefrLevel,
      nextStatus: 'known' | 'learning',
      source: 'test' | 'subtitle' | 'manual' | 'extension' = 'subtitle',
      silent = false
    ) => {
      const key = word.toLowerCase().trim().slice(0, 64);
      const safeBangla = toSingleBanglaWord(bangla.trim().slice(0, 120) || 'অনুবাদ');
      const entry: TrackedWord = {
        word: key,
        bangla: safeBangla,
        cefr,
        status: nextStatus,
        source,
        updatedAt: new Date().toISOString(),
      };
      setTrackedWords((prev) => ({ ...prev, [key]: entry }));
      if (!silent) {
        showToast(
          nextStatus === 'known'
            ? `Saved "${key}" to local memory — won't translate or re-test.`
            : `Added "${key}" to your active review deck & subtitles.`
        );
      }
    },
    [showToast]
  );

  const addIgnoredName = useCallback(
    (name: string) => {
      const clean = name.toLowerCase().replace(/[^a-z]/g, '').trim();
      if (!clean || clean.length < 2) return;
      setIgnoredNames((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
      showToast(`Ignored "${clean}" as a name — it won't be translated.`);
    },
    [showToast]
  );

  const removeIgnoredName = useCallback((name: string) => {
    const clean = name.toLowerCase().trim();
    setIgnoredNames((prev) => prev.filter((n) => n !== clean));
  }, []);

  const recordTestCompletion = useCallback(
    (params: {
      score: number;
      totalQuestions: number;
      assignedLevel: CefrLevel;
      proficiencyScore: number;
      masteredWords: Array<{ word: string; bangla: string; cefr: CefrLevel }>;
      missedWords: Array<{ word: string; bangla: string; cefr: CefrLevel }>;
    }) => {
      const total = Math.max(1, params.totalQuestions);
      const accuracyPercent = Math.round((params.score / total) * 100);
      const resultId = `test_${Date.now()}`;
      const newRecord: TestResultRecord = {
        id: resultId,
        score: params.score,
        totalQuestions: total,
        accuracyPercent,
        assignedLevel: params.assignedLevel,
        proficiencyScore: params.proficiencyScore,
        masteredCount: params.masteredWords.length,
        missedCount: params.missedWords.length,
        createdAt: new Date().toISOString(),
      };

      setCefrLevel(params.assignedLevel);
      setProficiencyScore(params.proficiencyScore);
      setTestsCompleted((c) => c + 1);
      setTestHistory((prev) => [...prev, newRecord]);

      const nowIso = new Date().toISOString();
      setTrackedWords((prev) => {
        const next = { ...prev };
        for (const w of params.masteredWords) {
          const k = w.word.toLowerCase();
          next[k] = {
            word: k,
            bangla: toSingleBanglaWord(w.bangla),
            cefr: w.cefr,
            status: 'known',
            source: 'test',
            updatedAt: nowIso,
          };
        }
        for (const w of params.missedWords) {
          const k = w.word.toLowerCase();
          next[k] = {
            word: k,
            bangla: toSingleBanglaWord(w.bangla),
            cefr: w.cefr,
            status: 'learning',
            source: 'test',
            updatedAt: nowIso,
          };
        }
        return next;
      });

      showToast(
        `Level set to ${params.assignedLevel} (${params.score}/${total}) — saved on local disk.`
      );
    },
    [showToast]
  );

  const mergeCustomGlosses = useCallback((words: WordGloss[]) => {
    setCustomGlosses((prev) => {
      const next = { ...prev };
      for (const w of words) {
        if (w.word && w.bangla) {
          next[w.word.toLowerCase()] = {
            word: w.word.toLowerCase(),
            bangla: toSingleBanglaWord(w.bangla),
            cefr: w.cefr,
            pos: w.pos,
            note: w.note,
          };
        }
      }
      return next;
    });
  }, []);

  const updateWordCategory = useCallback(
    (word: string, nextCefr: CefrLevel, nextBangla?: string) => {
      const key = word.toLowerCase().trim().slice(0, 64);
      if (!key) return;
      const base = BASE_LEXICON[key];
      const existingCustom = customGlosses[key];
      const existingTracked = trackedWords[key];
      const resolvedBangla = toSingleBanglaWord(
        (nextBangla && nextBangla.trim()) ||
          existingCustom?.bangla ||
          existingTracked?.bangla ||
          base?.bangla ||
          'অনুবাদ'
      );

      setCustomGlosses((prev) => ({
        ...prev,
        [key]: {
          word: key,
          bangla: resolvedBangla,
          cefr: nextCefr,
          pos: existingCustom?.pos || base?.pos || 'word',
        },
      }));

      setTrackedWords((prev) => {
        if (!prev[key]) return prev;
        return {
          ...prev,
          [key]: {
            ...prev[key],
            cefr: nextCefr,
            bangla: resolvedBangla,
            updatedAt: new Date().toISOString(),
          },
        };
      });

      showToast(`Updated "${key}" category to ${nextCefr} (${resolvedBangla}).`);
    },
    [customGlosses, trackedWords, showToast]
  );

  /**
   * Exports a unified subgloss-sync.json file understood by both the Web App/PWA
   * and the Chrome/Mobile Browser Extension popup (100% local disk sync).
   */
  const exportLocalBackup = useCallback(() => {
    const knownWords = Object.values(trackedWords)
      .filter((w) => w.status === 'known')
      .map((w) => w.word.toLowerCase());

    const cachedWords: Record<string, string> = {};
    for (const [k, v] of Object.entries(customGlosses)) {
      if (v?.bangla) cachedWords[k.toLowerCase()] = toSingleBanglaWord(v.bangla);
    }

    const payload: SubGlossSyncPayload = {
      schema: 'subgloss-sync-v2',
      exportedAt: new Date().toISOString(),
      source: 'webapp',
      cefrLevel,
      proficiencyScore,
      testsCompleted,
      preferences,
      knownWords,
      ignoredNames,
      cachedWords,
      trackedWords,
      customGlosses,
      testHistory,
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
    showToast('Exported subgloss-sync.json — import into your extension or another device.');
  }, [
    cefrLevel,
    proficiencyScore,
    testsCompleted,
    preferences,
    testHistory,
    trackedWords,
    customGlosses,
    ignoredNames,
    showToast,
  ]);

  /**
   * Smart union-merge import: works seamlessly with both Web App backups and
   * Extension-exported sync files without ever overwriting mastered words.
   */
  const importLocalBackup = useCallback(
    async (file: File): Promise<SyncMergeSummary | null> => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as Partial<SubGlossSyncPayload> & {
          translationColor?: string;
          translationFontSize?: number;
          bracketStyle?: SubtitlePreferences['bracketStyle'];
          autoActivate?: boolean;
          sensitivity?: SubtitlePreferences['sensitivity'];
        };

        if (!parsed || typeof parsed !== 'object') {
          showToast('Invalid sync file.');
          return null;
        }

        if (parsed.cefrLevel && ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(parsed.cefrLevel)) {
          setCefrLevel(parsed.cefrLevel);
        }
        if (typeof parsed.proficiencyScore === 'number') {
          setProficiencyScore((prev) => Math.max(prev, parsed.proficiencyScore || 0));
        }
        if (typeof parsed.testsCompleted === 'number') {
          setTestsCompleted((prev) => Math.max(prev, parsed.testsCompleted || 0));
        }

        const incomingPrefs: Partial<SubtitlePreferences> = {
          ...(parsed.preferences || {}),
        };
        if (parsed.translationColor) incomingPrefs.translationColor = parsed.translationColor;
        if (typeof parsed.translationFontSize === 'number') {
          incomingPrefs.translationFontSize = parsed.translationFontSize;
        }
        if (parsed.bracketStyle) incomingPrefs.bracketStyle = parsed.bracketStyle;
        if (typeof parsed.autoActivate === 'boolean') {
          incomingPrefs.autoActivate = parsed.autoActivate;
        }
        if (parsed.sensitivity) incomingPrefs.sensitivity = parsed.sensitivity;

        if (Object.keys(incomingPrefs).length > 0) {
          setPreferences((prev) => ({ ...prev, ...incomingPrefs }));
        }

        if (Array.isArray(parsed.testHistory) && parsed.testHistory.length > 0) {
          setTestHistory((prev) => {
            const byId = new Map(prev.map((r) => [r.id, r]));
            for (const rec of parsed.testHistory || []) {
              if (rec?.id && !byId.has(rec.id)) byId.set(rec.id, rec);
            }
            return Array.from(byId.values()).sort((a, b) =>
              a.createdAt.localeCompare(b.createdAt)
            );
          });
        }

        let addedKnown = 0;
        let addedGlosses = 0;
        let addedIgnored = 0;
        const nowIso = new Date().toISOString();

        // Union-merge trackedWords + flat knownWords[] from Extension
        setTrackedWords((prev) => {
          const next = { ...prev };
          if (parsed.trackedWords && typeof parsed.trackedWords === 'object') {
            for (const [rawKey, entry] of Object.entries(parsed.trackedWords)) {
              if (!entry?.word) continue;
              const k = rawKey.toLowerCase();
              if (!next[k] || (entry.status === 'known' && next[k].status !== 'known')) {
                if (entry.status === 'known' && next[k]?.status !== 'known') addedKnown += 1;
                next[k] = { ...entry, word: k, bangla: toSingleBanglaWord(entry.bangla) };
              }
            }
          }
          if (Array.isArray(parsed.knownWords)) {
            for (const rawW of parsed.knownWords) {
              const k = String(rawW || '').toLowerCase().trim();
              if (!k) continue;
              if (next[k]?.status !== 'known') {
                addedKnown += 1;
                const fromLex = BASE_LEXICON[k];
                const fromCache = parsed.cachedWords?.[k];
                next[k] = {
                  word: k,
                  bangla: toSingleBanglaWord(
                    next[k]?.bangla || fromCache || fromLex?.bangla || 'পরিচিত'
                  ),
                  cefr: next[k]?.cefr || fromLex?.cefr || estimateWordCefr(k),
                  status: 'known',
                  source: parsed.source === 'extension' ? 'extension' : 'manual',
                  updatedAt: nowIso,
                };
              }
            }
          }
          return next;
        });

        // Union-merge customGlosses + cachedWords from Extension
        setCustomGlosses((prev) => {
          const next = { ...prev };
          if (parsed.customGlosses && typeof parsed.customGlosses === 'object') {
            for (const [k, g] of Object.entries(parsed.customGlosses)) {
              const key = k.toLowerCase();
              if (g?.bangla && !next[key]) {
                addedGlosses += 1;
                next[key] = { ...g, word: key, bangla: toSingleBanglaWord(g.bangla) };
              }
            }
          }
          if (parsed.cachedWords && typeof parsed.cachedWords === 'object') {
            for (const [k, bn] of Object.entries(parsed.cachedWords)) {
              const key = k.toLowerCase();
              const rawVal = bn as unknown;
              const rawBangla =
                typeof rawVal === 'string'
                  ? rawVal
                  : rawVal && typeof rawVal === 'object' && 'b' in (rawVal as Record<string, unknown>)
                    ? String((rawVal as Record<string, unknown>).b || '')
                    : '';
              const rawCefr =
                rawVal && typeof rawVal === 'object' && 'l' in (rawVal as Record<string, unknown>)
                  ? String((rawVal as Record<string, unknown>).l || '')
                  : '';
              const single = toSingleBanglaWord(rawBangla);
              if (single && !next[key] && !BASE_LEXICON[key]) {
                addedGlosses += 1;
                const cefr: CefrLevel = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(rawCefr)
                  ? (rawCefr as CefrLevel)
                  : estimateWordCefr(key);
                next[key] = { word: key, bangla: single, cefr };
              }
            }
          }
          return next;
        });

        // Union-merge ignored character names
        if (Array.isArray(parsed.ignoredNames)) {
          setIgnoredNames((prev) => {
            const set = new Set(prev);
            for (const rawName of parsed.ignoredNames || []) {
              const clean = String(rawName || '').toLowerCase().replace(/[^a-z]/g, '');
              if (clean && !set.has(clean)) {
                set.add(clean);
                addedIgnored += 1;
              }
            }
            return Array.from(set);
          });
        }

        showToast(
          `Synced locally: merged ${addedKnown} known words & ${addedGlosses} saved meanings.`
        );
        return { addedKnown, addedGlosses, addedIgnored };
      } catch {
        showToast('Could not read that sync JSON file.');
        return null;
      }
    },
    [showToast]
  );

  return (
    <LearnerContext.Provider
      value={{
        cefrLevel,
        proficiencyScore,
        testsCompleted,
        preferences,
        testHistory,
        trackedWords,
        customGlosses,
        ignoredNames,
        toastMessage,
        updatePreferences,
        setManualCefrLevel,
        toggleWordStatus,
        addIgnoredName,
        removeIgnoredName,
        recordTestCompletion,
        mergeCustomGlosses,
        updateWordCategory,
        exportLocalBackup,
        importLocalBackup,
        showToast,
      }}
    >
      {children}
    </LearnerContext.Provider>
  );
}

export function useLearner() {
  const ctx = useContext(LearnerContext);
  if (!ctx) throw new Error('useLearner must be used inside LearnerProvider');
  return ctx;
}
