"use client";

import { useEffect, useState } from "react";

import { useTranslation } from "@/lib/i18n";
import {
  isSpeechSynthesisSupported,
  speakText,
  stopSpeaking,
} from "@/lib/voice/speech";

type SpeakButtonProps = {
  text: string;
  label?: string;
  compact?: boolean;
};

export function SpeakButton({ text, label, compact = false }: SpeakButtonProps) {
  const { t, locale } = useTranslation();
  const [speaking, setSpeaking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [supported, setSupported] = useState<boolean>(true);

  useEffect(() => {
    setSupported(isSpeechSynthesisSupported());
    return () => {
      stopSpeaking();
    };
  }, []);

  function onPlay() {
    setNotice(null);
    if (!isSpeechSynthesisSupported()) {
      setSupported(false);
      setNotice(
        t(
          "voice.tts.unsupported",
          "Text-to-speech is not supported in this browser.",
        ),
      );
      return;
    }

    const res = speakText({
      text,
      locale,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => {
        setSpeaking(false);
        setNotice(
          t(
            "voice.tts.unsupported",
            "Text-to-speech could not play in this browser.",
          ),
        );
      },
    });

    if (res.started && res.missingLanguageVoice) {
      setNotice(
        t(
          "voice.tts.noVoiceForLanguage",
          "No dedicated voice for this language is installed on your device; using browser default voice.",
        ),
      );
    }
  }

  function onStop() {
    stopSpeaking();
    setSpeaking(false);
  }

  if (!supported) {
    return (
      <p className="text-xs text-charcoal/60">
        {t("voice.tts.unsupported", "Text-to-speech is not supported in this browser.")}
      </p>
    );
  }

  const playLabel = label ?? t("voice.tts.play", "Listen");
  const stopLabel = t("voice.tts.stop", "Stop");

  return (
    <div className="inline-flex flex-col gap-1">
      <div className="inline-flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onPlay}
          aria-pressed={speaking}
          aria-label={playLabel}
          className={
            "inline-flex items-center gap-1.5 rounded-lg border border-taupe bg-warm-white font-medium text-charcoal transition-colors hover:border-burgundy hover:bg-beige/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy " +
            (compact ? "min-h-[36px] px-2.5 py-1 text-xs" : "min-h-[44px] px-3.5 py-2 text-sm")
          }
        >
          <span aria-hidden="true">🔊</span>
          <span>{speaking ? t("voice.tts.playing", "Speaking…") : playLabel}</span>
        </button>

        <button
          type="button"
          onClick={onStop}
          disabled={!speaking}
          aria-label={stopLabel}
          className={
            "inline-flex items-center gap-1 rounded-lg border border-burgundy/40 bg-warm-white font-medium text-burgundy transition-colors hover:bg-burgundy hover:text-warm-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy disabled:cursor-not-allowed disabled:opacity-40 " +
            (compact ? "min-h-[36px] px-2.5 py-1 text-xs" : "min-h-[44px] px-3.5 py-2 text-sm")
          }
        >
          <span aria-hidden="true">■</span>
          <span>{stopLabel}</span>
        </button>
      </div>
      {notice ? (
        <p role="status" className="text-xs text-charcoal/70">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
