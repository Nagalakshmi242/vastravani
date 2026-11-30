"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { PrimaryButton } from "@/components/PrimaryButton";
import { SecondaryButton } from "@/components/SecondaryButton";
import { SpeakButton } from "@/components/SpeakButton";
import { useTranslation } from "@/lib/i18n";
import type { VoiceAssistantReply } from "@/lib/voice/assistant";
import {
  isSpeechRecognitionSupported,
  startSingleUtteranceRecognition,
  type SpeechRecognitionErrorKind,
} from "@/lib/voice/speech";

export function VoiceAssistant() {
  const { t, locale } = useTranslation();
  const [question, setQuestion] = useState("");
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [reply, setReply] = useState<VoiceAssistantReply | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setSpeechSupported(isSpeechRecognitionSupported());
    return () => {
      stopRef.current?.();
      stopRef.current = null;
    };
  }, []);

  function mapErrorMessage(kind: SpeechRecognitionErrorKind): string {
    switch (kind) {
      case "unsupported":
        return t(
          "voice.search.unsupported",
          "Voice recognition is not supported in this browser. You can type your question below.",
        );
      case "permissionDenied":
        return t(
          "voice.search.permissionDenied",
          "Microphone permission was denied. Allow microphone access or type your question below.",
        );
      case "networkError":
        return t(
          "voice.search.networkError",
          "Speech service network error. Please try again or type your question.",
        );
      case "noSpeech":
        return t(
          "voice.search.noSpeech",
          "No speech was detected. Please try speaking again or type your question.",
        );
      default:
        return t(
          "voice.search.genericError",
          "Could not capture speech. Please try again or type your question.",
        );
    }
  }

  function onToggleMic() {
    setSpeechError(null);
    if (listening) {
      stopRef.current?.();
      stopRef.current = null;
      setListening(false);
      return;
    }

    const stopFn = startSingleUtteranceRecognition({
      locale,
      onTranscript: (transcript) => {
        setQuestion(transcript);
      },
      onError: (kind) => {
        if (kind === "unsupported") setSpeechSupported(false);
        setSpeechError(mapErrorMessage(kind));
      },
      onEnd: () => {
        stopRef.current = null;
        setListening(false);
      },
    });

    if (stopFn) {
      stopRef.current = stopFn;
      setListening(true);
    }
  }

  async function submitQuestion(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    setRequestError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/voice-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed, locale }),
      });
      if (!response.ok) {
        setRequestError(
          t("voice.assistant.error", "Could not search the live catalogue right now."),
        );
        return;
      }
      const data = (await response.json()) as VoiceAssistantReply;
      setReply(data);
    } catch {
      setRequestError(
        t("voice.assistant.error", "Could not search the live catalogue right now."),
      );
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitQuestion(question);
  }

  function onCancel() {
    stopRef.current?.();
    stopRef.current = null;
    setListening(false);
    setQuestion("");
    setReply(null);
    setSpeechError(null);
    setRequestError(null);
  }

  const examples = [
    t("voice.assistant.example1", "Silk sarees under 5000"),
    t("voice.assistant.example2", "Customisable cotton handlooms"),
    t("voice.assistant.example3", "Red or gold handloom"),
  ];

  return (
    <div className="mt-6 rounded-xl border border-taupe/50 bg-warm-white p-5 sm:p-6">
      <h3 className="text-lg font-semibold text-charcoal">
        {t("voice.assistant.title", "Voice catalogue assistant")}
      </h3>
      <p className="mt-1 text-sm text-charcoal/75">
        {t(
          "voice.assistant.subtitle",
          "Ask by voice or text in English, Telugu, Tamil, or Hindi to search real verified handloom products.",
        )}
      </p>

      <form onSubmit={onSubmit} className="mt-4 space-y-3">
        <div>
          <label htmlFor="voice-assistant-input" className="block text-sm font-medium text-charcoal">
            {t("voice.search.recognizedLabel", "Your question (speak or type)")}
          </label>
          <div className="mt-1 flex flex-col gap-2 sm:flex-row">
            <input
              id="voice-assistant-input"
              type="text"
              maxLength={300}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t(
                "voice.assistant.placeholder",
                "e.g. Show me silk sarees under 5000",
              )}
              className="min-h-[44px] flex-1 rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
            <button
              type="button"
              onClick={onToggleMic}
              disabled={!speechSupported && !listening}
              aria-pressed={listening}
              className={
                "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy disabled:cursor-not-allowed disabled:opacity-50 " +
                (listening
                  ? "border-burgundy bg-burgundy text-warm-white"
                  : "border-burgundy bg-warm-white text-burgundy hover:bg-burgundy hover:text-warm-white")
              }
            >
              <span aria-hidden="true">{listening ? "■" : "🎙️"}</span>
              <span>
                {listening
                  ? t("voice.assistant.stopMic", "Stop listening")
                  : t("voice.assistant.askMic", "Speak question")}
              </span>
            </button>
          </div>
        </div>

        {listening ? (
          <p role="status" aria-live="polite" className="text-xs font-medium text-burgundy">
            {t("voice.search.listening", "Listening… speak now, then review and submit.")}
          </p>
        ) : null}

        {speechError ? (
          <p role="alert" className="text-xs text-burgundy">
            {speechError}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <PrimaryButton type="submit" disabled={loading || !question.trim()}>
            {loading
              ? t("voice.assistant.thinking", "Searching catalogue…")
              : t("voice.assistant.submit", "Ask assistant")}
          </PrimaryButton>
          <SecondaryButton
            onClick={onCancel}
            disabled={loading && !listening}
          >
            {t("voice.assistant.cancel", "Cancel / Clear")}
          </SecondaryButton>
        </div>
      </form>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <span className="text-charcoal/70">
          {t("voice.assistant.suggestedQueriesLabel", "Try asking:")}
        </span>
        {examples.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => {
              setQuestion(ex);
              void submitQuestion(ex);
            }}
            className="rounded-full border border-taupe/60 bg-beige/30 px-3 py-1 text-charcoal hover:border-burgundy hover:bg-beige/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          >
            {ex}
          </button>
        ))}
      </div>

      {requestError ? (
        <p role="alert" className="mt-4 rounded-lg border border-burgundy/40 bg-burgundy/5 p-3 text-sm text-charcoal">
          {requestError}
        </p>
      ) : null}

      {reply ? (
        <div
          role="region"
          aria-label={t("voice.assistant.responseLabel", "Assistant response")}
          className="mt-4 space-y-3 rounded-lg border border-taupe/60 bg-beige/20 p-4"
        >
          {!reply.configured ? (
            <p className="text-sm text-charcoal/80">
              {t(
                "voice.assistant.notConfigured",
                "Connect Supabase to search the live catalogue.",
              )}
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <p className="text-sm font-medium text-charcoal">{reply.answer}</p>
                <SpeakButton
                  text={reply.answer}
                  label={t("voice.tts.play", "Listen")}
                  compact
                />
              </div>

              {reply.matches.length > 0 ? (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {reply.matches.map((m) => (
                    <li
                      key={m.id}
                      className="rounded-lg border border-taupe/40 bg-warm-white p-3 text-sm"
                    >
                      <Link
                        href={`/shop/${m.id}`}
                        className="font-semibold text-burgundy hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                      >
                        {m.name}
                      </Link>
                      <p className="mt-0.5 text-xs text-charcoal/80">
                        {m.priceFormatted}
                        {m.weaverBusinessName ? ` · ${m.weaverBusinessName}` : ""}
                        {m.categoryName ? ` · ${m.categoryName}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      <p className="mt-4 text-xs text-charcoal/60">
        {t(
          "voice.assistant.privacyNote",
          "Microphone access starts only when you click Speak. Answers come strictly from live verified listings; no private customer or weaver details are exposed.",
        )}
      </p>
    </div>
  );
}
