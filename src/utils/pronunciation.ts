/**
 * Zero-latency offline English pronunciation helper using Web Speech API (speechSynthesis).
 * Safe on all browsers, cancels overlapping utterances, and degrades gracefully when unsupported.
 */

let cachedVoice: SpeechSynthesisVoice | null = null;

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function pickBestEnglishVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return cachedVoice;

  const preferredNames = [
    'Google US English',
    'Samantha',
    'Alex',
    'Google UK English Female',
    'Google UK English Male',
    'Microsoft Aria',
    'Microsoft Jenny',
    'Microsoft Zira',
    'Karen',
    'Daniel',
  ];

  for (const name of preferredNames) {
    const match = voices.find((v) => v.name.includes(name));
    if (match) {
      cachedVoice = match;
      return match;
    }
  }

  const enUs = voices.find((v) => /^en[-_]US$/i.test(v.lang));
  if (enUs) {
    cachedVoice = enUs;
    return enUs;
  }

  const anyEn = voices.find((v) => /^en/i.test(v.lang));
  if (anyEn) {
    cachedVoice = anyEn;
    return anyEn;
  }

  return null;
}

export interface SpeakOptions {
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
}

export function speakEnglishWord(text: string, options: SpeakOptions = {}): boolean {
  const clean = String(text || '').trim();
  if (!clean || !isSpeechSupported()) {
    options.onEnd?.();
    return false;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'en-US';
    utterance.rate = options.rate ?? 0.94;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    const voice = pickBestEnglishVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || 'en-US';
    }

    utterance.onstart = () => options.onStart?.();
    utterance.onend = () => options.onEnd?.();
    utterance.onerror = () => options.onEnd?.();

    synth.speak(utterance);
    return true;
  } catch {
    options.onEnd?.();
    return false;
  }
}
