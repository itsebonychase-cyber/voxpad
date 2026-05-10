'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

export default function MobilePage() {
  const [isListening,    setIsListening]    = useState(false);
  const [isWorking,      setIsWorking]      = useState(false);
  const [isSpeaking,     setIsSpeaking]     = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [statusText,     setStatusText]     = useState('Tap to speak');
  const [lastResponse,   setLastResponse]   = useState('');
  const [wsConnected,    setWsConnected]    = useState(false);
  const [controlMode,    setControlMode]    = useState(true);
  const [sttEngine,      setSttEngine]      = useState<'webspeech' | 'whisper' | null>(null);
  const [supported,      setSupported]      = useState(true);

  const recognitionRef  = useRef<SpeechRecognition | null>(null);
  const wsRef           = useRef<WebSocket | null>(null);
  const shouldListenRef = useRef(false);
  const isWorkingRef    = useRef(false);
  const controlModeRef  = useRef(true);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef  = useRef<Blob[]>([]);

  useEffect(() => { isWorkingRef.current = isWorking; },     [isWorking]);
  useEffect(() => { controlModeRef.current = controlMode; }, [controlMode]);

  // ── TTS ────────────────────────────────────────────────────────────────
  const speak = useCallback((text: string) => {
    if (typeof window === 'undefined') return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.rate = 1.05;
    utt.onstart = () => setIsSpeaking(true);
    utt.onend   = () => setIsSpeaking(false);
    utt.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utt);
  }, []);

  // ── WebSocket connection ───────────────────────────────────────────────
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${protocol}://${window.location.host}/ws?type=mobile`;

    const connect = () => {
      try {
        const ws = new WebSocket(url);
        wsRef.current = ws;
        ws.onopen  = () => setWsConnected(true);
        ws.onclose = () => {
          setWsConnected(false);
          // Reconnect after 3s
          setTimeout(connect, 3000);
        };
        ws.onerror = () => ws.close();
      } catch { /* WebSocket not available */ }
    };
    connect();

    return () => {
      wsRef.current?.close();
    };
  }, []);

  const sendWs = useCallback((data: object) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  }, []);

  // ── Send task to agent ─────────────────────────────────────────────────
  const sendTask = useCallback(async (text: string) => {
    if (!text.trim() || isWorkingRef.current) return;

    setIsWorking(true);
    isWorkingRef.current = true;
    setStatusText('Working…');
    sendWs({ type: 'working', text });

    const mode = controlModeRef.current;
    const endpoint = mode ? '/api/agent' : '/api/chat';
    const body = mode
      ? JSON.stringify({ task: text.trim(), history: [], activeApp: '' })
      : JSON.stringify({ messages: [{ role: 'user', content: text.trim() }] });

    let fullText = '';
    let spokeStatus = false;

    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        for (const line of chunk.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          const payload = line.slice(6).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const data = JSON.parse(payload);
            if (data.type === 'done') break;
            if (data.type === 'status') {
              setStatusText(data.text);
              speak(data.text);
              spokeStatus = true;
              sendWs({ type: 'status', text: data.text });
            }
            if (data.type === 'text' && data.text) {
              fullText += (fullText ? ' ' : '') + data.text;
              setLastResponse(fullText);
            }
            if (data.type === 'screen') {
              fullText += (fullText ? ' ' : '') + data.text;
              setLastResponse(fullText);
              speak(data.text);
              spokeStatus = true;
            }
            if (data.type === 'error') {
              fullText = `Error: ${data.text}`;
              setLastResponse(fullText);
              speak(fullText);
            }
          } catch { /* partial */ }
        }
      }

      if (fullText && !spokeStatus) speak(fullText);
      sendWs({ type: 'done', result: fullText });
    } catch {
      const msg = 'Connection error. Please try again.';
      setLastResponse(msg);
      speak(msg);
    }

    setIsWorking(false);
    isWorkingRef.current = false;
    setStatusText('Tap to speak');
  }, [speak, sendWs]);

  // ── Handle final transcript ────────────────────────────────────────────
  const handleTranscript = useCallback((text: string) => {
    if (!text.trim()) return;
    setStatusText(`"${text.slice(0, 40)}${text.length > 40 ? '…' : ''}"`);
    sendWs({ type: 'transcript', text });
    sendTask(text);
  }, [sendTask, sendWs]);

  // ── Engine detection + recognition setup ──────────────────────────────
  useEffect(() => {
    type Ctor = new () => SpeechRecognition;
    const API: Ctor | undefined =
      (window as Window & { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor }).SpeechRecognition ??
      (window as Window & { webkitSpeechRecognition?: Ctor }).webkitSpeechRecognition;

    if (!API) {
      if (typeof MediaRecorder !== 'undefined') {
        setSttEngine('whisper');
      } else {
        setSupported(false);
      }
      return;
    }

    setSttEngine('webspeech');

    const rec = new API();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.maxAlternatives = 1;

    rec.onstart  = () => { setIsListening(true); setStatusText('Listening…'); };
    rec.onend    = () => { setIsListening(false); shouldListenRef.current = false; };
    rec.onerror  = () => { setIsListening(false); shouldListenRef.current = false; setStatusText('Tap to speak'); };

    rec.onresult = (e: SpeechRecognitionEvent) => {
      const text = e.results[0]?.[0]?.transcript?.trim() ?? '';
      if (text) handleTranscript(text);
    };

    recognitionRef.current = rec;
    return () => { shouldListenRef.current = false; rec.abort(); };
  }, [handleTranscript]);

  // ── Whisper recording ─────────────────────────────────────────────────
  const toggleWhisper = useCallback(async () => {
    if (isListening) {
      mediaRecorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '';
      const mr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      audioChunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        setIsListening(false);
        const blob = new Blob(audioChunksRef.current, { type: mimeType || 'audio/webm' });
        if (blob.size < 1000) { setStatusText('Tap to speak'); return; }
        setIsTranscribing(true);
        setStatusText('Transcribing…');
        try {
          const fd = new FormData();
          fd.append('audio', blob, `recording.${mimeType.includes('mp4') ? 'mp4' : 'webm'}`);
          const res = await fetch('/api/whisper', { method: 'POST', body: fd });
          const { text } = await res.json() as { text?: string };
          if (text?.trim()) handleTranscript(text.trim());
          else { speak('Could not transcribe. Please try again.'); setStatusText('Tap to speak'); }
        } catch {
          speak('Transcription failed.');
          setStatusText('Tap to speak');
        }
        setIsTranscribing(false);
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setIsListening(true);
      setStatusText('Recording… tap to stop');
    } catch {
      speak('Microphone access denied.');
    }
  }, [isListening, handleTranscript, speak]);

  const toggle = () => {
    if (isWorking || isTranscribing) return;
    if (sttEngine === 'whisper') { toggleWhisper(); return; }
    const rec = recognitionRef.current;
    if (!rec) return;
    if (shouldListenRef.current) {
      shouldListenRef.current = false;
      rec.stop();
    } else {
      shouldListenRef.current = true;
      setStatusText('Listening…');
      try { rec.start(); } catch { shouldListenRef.current = false; }
    }
  };

  if (!supported) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#07070e] p-8 text-center">
        <p className="text-[#555] text-sm">Voice not supported in this browser. Try Chrome or Safari.</p>
      </div>
    );
  }

  const busy = isWorking || isTranscribing;
  const micActive = isListening && !busy;

  return (
    <div className="flex flex-col h-[100dvh] bg-[#07070e] text-[#f0f0f5] select-none overflow-hidden">

      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-safe pt-4 pb-3 flex-shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center shadow-lg shadow-violet-900/40">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/>
            </svg>
          </div>
          <span className="text-white text-sm font-semibold tracking-tight">VoxPad Remote</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border ${
            wsConnected ? 'bg-green-500/10 border-green-500/20 text-green-400' : 'bg-white/[0.03] border-white/[0.05] text-[#333]'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-green-400 animate-pulse' : 'bg-[#333]'}`} />
            {wsConnected ? 'Live' : 'Offline'}
          </span>
          <div className="flex bg-[#111118] rounded-lg border border-white/[0.06] p-0.5">
            <button onClick={() => setControlMode(true)}
              className={`px-2.5 py-1 rounded text-[10px] font-medium transition-all ${controlMode ? 'bg-violet-600 text-white' : 'text-[#444]'}`}>
              Control
            </button>
            <button onClick={() => setControlMode(false)}
              className={`px-2.5 py-1 rounded text-[10px] font-medium transition-all ${!controlMode ? 'bg-violet-600 text-white' : 'text-[#444]'}`}>
              Chat
            </button>
          </div>
        </div>
      </div>

      {/* Main — mic centered */}
      <div className="flex-1 flex flex-col items-center justify-center gap-6 px-6 min-h-0">

        {/* Big mic button */}
        <div className="relative flex items-center justify-center">
          {micActive && (
            <>
              <span className="absolute w-44 h-44 rounded-full bg-violet-500/10 animate-ping" style={{ animationDuration: '1.5s' }} />
              <span className="absolute w-36 h-36 rounded-full bg-violet-500/15 animate-ping" style={{ animationDuration: '1s', animationDelay: '0.25s' }} />
            </>
          )}
          <button
            onPointerDown={sttEngine === 'webspeech' ? toggle : undefined}
            onClick={sttEngine !== 'webspeech' ? toggle : undefined}
            disabled={busy}
            className={`relative z-10 w-32 h-32 rounded-full flex items-center justify-center transition-all duration-200 shadow-2xl active:scale-95
              ${micActive
                ? 'bg-gradient-to-br from-violet-500 to-purple-700 scale-105 shadow-violet-900/50'
                : busy
                ? 'bg-gradient-to-br from-amber-500/30 to-orange-600/30 border border-amber-500/30'
                : 'bg-gradient-to-br from-[#1a1a28] to-[#252535] border border-white/[0.08] active:from-violet-600/30 active:to-purple-700/30'}`}
          >
            {busy ? (
              <svg className="animate-spin w-8 h-8 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
              </svg>
            ) : micActive ? (
              <div className="flex items-end gap-[3px]">
                {[14, 22, 32, 40, 32, 22, 14].map((h, i) => (
                  <span key={i} className="wave-bar block w-[3px] rounded-full bg-white" style={{ height: h }} />
                ))}
              </div>
            ) : (
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#555" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="2" width="6" height="11" rx="3"/>
                <path d="M5 10a7 7 0 0 0 14 0"/>
                <line x1="12" y1="19" x2="12" y2="22"/>
                <line x1="8" y1="22" x2="16" y2="22"/>
              </svg>
            )}
          </button>
        </div>

        {/* Status */}
        <p className={`text-sm font-medium tracking-widest uppercase text-center ${
          busy ? 'text-amber-400' : isSpeaking ? 'text-green-400' : micActive ? 'text-violet-400' : 'text-[#333]'
        }`}>
          {statusText}
        </p>

        {/* Last response */}
        {lastResponse && (
          <div className="w-full max-w-sm rounded-2xl bg-[#111118] border border-white/[0.07] p-4">
            <p className="text-sm text-[#888] leading-relaxed">{lastResponse.slice(0, 240)}{lastResponse.length > 240 ? '…' : ''}</p>
          </div>
        )}

        {/* Hint */}
        {!lastResponse && !micActive && !busy && (
          <p className="text-[#1a1a2a] text-xs text-center max-w-[200px]">
            {sttEngine === 'whisper' ? 'Tap and hold to record' : 'Tap the mic and speak a command'}
          </p>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-center gap-3 px-5 pb-safe pb-6 pt-3 flex-shrink-0">
        {isSpeaking && (
          <button onClick={() => window.speechSynthesis.cancel()}
            className="px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            Stop
          </button>
        )}
        <p className="text-[10px] text-[#1a1a2a] font-mono">
          {sttEngine === 'whisper' ? '✦ Whisper' : '◎ Web Speech'}
        </p>
      </div>
    </div>
  );
}
