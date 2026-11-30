"use client";

import { getLanguage, type LanguageCode } from "@/lib/i18n/languages";

export type SpeechRecognitionErrorKind =
  | "unsupported"
  | "permissionDenied"
  | "networkError"
  | "noSpeech"
  | "genericError";

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function mapSpeechErrorCode(code: string): SpeechRecognitionErrorKind {
  if (code === "not-allowed" || code === "service-not-allowed") return "permissionDenied";
  if (code === "network") return "networkError";
  if (code === "no-speech") return "noSpeech";
  return "genericError";
}

export function startSingleUtteranceRecognition(options: {
  locale: LanguageCode;
  onTranscript: (transcript: string, isFinal: boolean) => void;
  onError: (kind: SpeechRecognitionErrorKind) => void;
  onEnd: () => void;
}): (() => void) | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError("unsupported");
    return null;
  }

  const recognition = new Ctor();
  const langConfig = getLanguage(options.locale);
  recognition.lang = langConfig.speechLocale;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    options.onEnd();
  };

  recognition.onresult = (event) => {
    const parts: string[] = [];
    let hasFinal = false;
    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (!result) continue;
      if (result.isFinal) hasFinal = true;
      const alt = result[0];
      if (alt?.transcript) {
        parts.push(alt.transcript);
      }
    }
    const transcript = parts.join(" ").trim();
    if (transcript) {
      options.onTranscript(transcript, hasFinal);
    }
  };

  recognition.onerror = (event) => {
    if (event.error === "aborted") {
      finish();
      return;
    }
    options.onError(mapSpeechErrorCode(event.error));
    finish();
  };

  recognition.onend = () => {
    finish();
  };

  try {
    recognition.start();
  } catch {
    options.onError("genericError");
    finish();
    return null;
  }

  return () => {
    try {
      recognition.stop();
    } catch {
      // Ignore stop errors if already ended.
    }
  };
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

export function findVoiceForLocale(
  voices: SpeechSynthesisVoice[],
  locale: LanguageCode,
): { voice: SpeechSynthesisVoice | null; exactLanguageMatch: boolean } {
  if (voices.length === 0) {
    return { voice: null, exactLanguageMatch: false };
  }

  const speechLocale = getLanguage(locale).speechLocale.toLowerCase();
  const baseLang = locale.toLowerCase();

  const exact = voices.find((v) => v.lang.toLowerCase() === speechLocale);
  if (exact) return { voice: exact, exactLanguageMatch: true };

  const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(`${baseLang}-`) || v.lang.toLowerCase() === baseLang);
  if (prefix) return { voice: prefix, exactLanguageMatch: true };

  return { voice: null, exactLanguageMatch: false };
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancellation failures.
  }
}

export function speakText(options: {
  text: string;
  locale: LanguageCode;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}): { started: boolean; missingLanguageVoice: boolean } {
  if (!isSpeechSynthesisSupported()) {
    options.onError?.();
    return { started: false, missingLanguageVoice: true };
  }

  const clean = options.text.trim();
  if (!clean) {
    options.onEnd?.();
    return { started: false, missingLanguageVoice: false };
  }

  stopSpeaking();

  const utterance = new SpeechSynthesisUtterance(clean);
  const langConfig = getLanguage(options.locale);
  utterance.lang = langConfig.speechLocale;

  const voices = window.speechSynthesis.getVoices();
  const match = findVoiceForLocale(voices, options.locale);
  if (match.voice) {
    utterance.voice = match.voice;
  }

  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => options.onError?.();

  try {
    window.speechSynthesis.speak(utterance);
    return { started: true, missingLanguageVoice: voices.length > 0 && !match.exactLanguageMatch };
  } catch {
    options.onError?.();
    return { started: false, missingLanguageVoice: true };
  }
}
