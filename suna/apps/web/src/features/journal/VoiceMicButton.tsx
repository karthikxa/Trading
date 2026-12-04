'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Microphone } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

interface VoiceMicButtonProps {
  onTranscript: (text: string) => void;
  className?: string;
}

export function VoiceMicButton({ onTranscript, className }: VoiceMicButtonProps) {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {}
    };
  }, []);

  const toggleDictation = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert('Voice dictation is not supported by your browser.');
      return;
    }

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      // Leave lang unset so browser SpeechRecognition auto-detects the spoken language

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = () => setIsListening(false);
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          onTranscript(transcript);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggleDictation}
      title={isListening ? 'Stop recording' : 'Speak voice note'}
      className={cn(
        'relative inline-flex items-center justify-center h-7 px-2 rounded-lg transition-all cursor-pointer shrink-0',
        isListening
          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 ring-2 ring-rose-500/35 px-2.5'
          : 'text-muted-foreground hover:text-foreground hover:bg-muted/70',
        className,
      )}
    >
      {isListening && (
        <span className="absolute inset-0 rounded-lg bg-rose-500/20 animate-ping pointer-events-none" />
      )}
      <Microphone className={cn('size-3.5 relative z-10', isListening && 'animate-pulse text-rose-600')} />
      {isListening && (
        <span className="ml-1.5 inline-flex items-end gap-0.5 h-3 relative z-10" aria-hidden="true">
          <span className="w-0.5 bg-rose-500 rounded-full animate-[bounce_0.65s_infinite_0ms] h-2" />
          <span className="w-0.5 bg-rose-500 rounded-full animate-[bounce_0.65s_infinite_150ms] h-3" />
          <span className="w-0.5 bg-rose-500 rounded-full animate-[bounce_0.65s_infinite_300ms] h-1.5" />
        </span>
      )}
    </button>
  );
}
