export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type BracketStyle = 'round' | 'square' | 'curly';

export type SensitivityMode = 'fewer' | 'balanced' | 'more';

export type AppView = 'watch' | 'test' | 'progress' | 'extension';

export interface SubtitlePreferences {
  translationColor: string;
  translationFontSize: number;
  baseFontSize: number;
  bracketStyle: BracketStyle;
  backdropOpacity: number;
  autoActivate: boolean;
  sensitivity: SensitivityMode;
}

export interface UserProfileData extends SubtitlePreferences {
  uid: string;
  displayName: string;
  email: string;
  cefrLevel: CefrLevel;
  proficiencyScore: number;
  testsCompleted: number;
}

export interface VocabItem {
  word: string;
  bangla: string;
  cefr: CefrLevel;
  pos: string;
  example: string;
  distractors: [string, string, string];
}

export interface WordGloss {
  word: string;
  bangla: string;
  cefr: CefrLevel;
  pos?: string;
  note?: string;
}

export interface TrackedWord {
  word: string;
  bangla: string;
  cefr: CefrLevel;
  status: 'known' | 'learning';
  source: 'test' | 'subtitle' | 'manual' | 'extension';
  updatedAt: string;
}

export interface TestResultRecord {
  id: string;
  score: number;
  totalQuestions: number;
  accuracyPercent: number;
  assignedLevel: CefrLevel;
  proficiencyScore: number;
  masteredCount: number;
  missedCount: number;
  createdAt: string;
}

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface DemoScene {
  id: string;
  title: string;
  genre: string;
  durationSec: number;
  backdropUrl: string;
  description: string;
  cues: SubtitleCue[];
}

export interface SubGlossSyncPayload {
  schema: 'subgloss-sync-v2';
  exportedAt: string;
  source: 'webapp' | 'extension';
  cefrLevel: CefrLevel;
  proficiencyScore?: number;
  testsCompleted?: number;
  preferences: Partial<SubtitlePreferences>;
  knownWords: string[];
  ignoredNames: string[];
  cachedWords: Record<string, string>;
  trackedWords?: Record<string, TrackedWord>;
  customGlosses?: Record<string, WordGloss>;
  testHistory?: TestResultRecord[];
}

export const DEFAULT_PREFERENCES: SubtitlePreferences = {
  translationColor: '#F59E0B',
  translationFontSize: 17,
  baseFontSize: 22,
  bracketStyle: 'round',
  backdropOpacity: 78,
  autoActivate: true,
  sensitivity: 'balanced',
};

export const CEFR_ORDER: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const CEFR_RANK: Record<CefrLevel, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
  C1: 5,
  C2: 6,
};

export const CEFR_DESCRIPTIONS: Record<CefrLevel, { label: string; summary: string }> = {
  A1: {
    label: 'Beginner',
    summary: 'Translates A2 through C2 words so everyday dialogue stays clear.',
  },
  A2: {
    label: 'Elementary',
    summary: 'Translates B1 through C2 words while keeping common basics untranslated.',
  },
  B1: {
    label: 'Intermediate',
    summary: 'Translates B2 through C2 words—ideal for movies, series, and lectures.',
  },
  B2: {
    label: 'Upper Intermediate',
    summary: 'Translates C1 and C2 vocabulary for nuanced cinema and documentaries.',
  },
  C1: {
    label: 'Advanced',
    summary: 'Translates only rare C2 academic, literary, and specialized words.',
  },
  C2: {
    label: 'Mastery',
    summary: 'Translates rare C2 terms and words you explicitly save to review.',
  },
};

export function getBrackets(style: BracketStyle): [string, string] {
  if (style === 'square') return ['[', ']'];
  if (style === 'curly') return ['{', '}'];
  return ['(', ')'];
}
