"use client";

import React, { useEffect, useState } from "react";
import { Mic, MicOff, Send } from "lucide-react";

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  placeholder?: string;
}

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  disabled,
  placeholder = "Ask about Rameswaram, itineraries, pacing, seasonal tips, or budgets…",
}: ChatComposerProps) {
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    const w = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    setSpeechSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);

  const handleVoiceToggle = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec || listening) return;

    const recognition = new Rec();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        onChange(value ? `${value} ${transcript}` : transcript);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!disabled && value.trim()) {
        onSubmit();
      }
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && value.trim()) onSubmit();
      }}
      className="flex items-end gap-2 rounded-2xl border border-[#F5F3EC]/15 bg-[#071411]/85 p-2.5 focus-within:border-[#E9B86A]"
    >
      <label htmlFor="tripora-ai-input" className="sr-only">
        Ask Tripora AI
      </label>
      <textarea
        id="tripora-ai-input"
        rows={2}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        placeholder={placeholder}
        className="flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-[#F5F3EC] placeholder:text-[#A8B8B0] focus:outline-none disabled:opacity-60"
      />
      {speechSupported && (
        <button
          type="button"
          onClick={handleVoiceToggle}
          disabled={disabled || listening}
          aria-label={listening ? "Listening for voice input" : "Voice input"}
          title={listening ? "Listening..." : "Dictate question"}
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
            listening
              ? "border-[#E9B86A] bg-[#E9B86A]/20 text-[#E9B86A]"
              : "border-[#F5F3EC]/15 text-[#A7B7B0] hover:text-[#F5F3EC]"
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
        </button>
      )}
      <button
        type="submit"
        disabled={disabled || !value.trim()}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#E9B86A] px-4 text-xs font-semibold text-[#071411] hover:bg-[#f0c67e] disabled:opacity-50"
      >
        <Send className="h-3.5 w-3.5" aria-hidden="true" />
        Ask Tripora
      </button>
    </form>
  );
}
