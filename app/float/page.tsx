'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

interface Shortcut { id: string; trigger: string; action: string; template?: string; }
interface SavedSnippet { id: string; name: string; text: string; }

const FEMALE_VOICES = ['Samantha', 'Karen', 'Victoria', 'Moira', 'Tessa', 'Fiona', 'Ava', 'Susan', 'Zoe'];
const MALE_VOICES   = ['Alex', 'Daniel', 'Tom', 'Fred', 'Ralph', 'Bruce', 'Nathan', 'Oliver'];

const BROWSER_APPS = new Set(['Google Chrome', 'Safari', 'Firefox', 'Microsoft Edge', 'Arc', 'Brave Browser', 'Opera', 'Chromium', 'WebKit Web Content']);

function getAppEmoji(app: string): string {
  const l = app.toLowerCase();
  if (l.includes('mail'))     return '📧';
  if (l.includes('chrome') || l.includes('edge') || l.includes('arc') || l.includes('brave') || l.includes('firefox')) return '🌐';
  if (l.includes('safari'))   return '🧭';
  if (l.includes('finder'))   return '📁';
  if (l.includes('slack'))    return '💬';
  if (l.includes('discord'))  return '🎮';
  if (l.includes('notes'))    return '📝';
  if (l.includes('calendar')) return '📅';
  if (l.includes('spotify'))  return '🎵';
  if (l.includes('terminal') || l.includes('iterm')) return '⌨️';
  if (l.includes('code') || l.includes('xcode'))     return '💻';
  if (l.includes('messages')) return '💌';
  return '🖥';
}

export default function FloatPage() {
  const [isListening,   setIsListening]   = useState(false);
  const [isWorking,     setIsWorking]     = useState(false);
  const [isSpeaking,    setIsSpeaking]    = useState(false);
  const [statusText,    setStatusText]    = useState('Tap to speak');
  const [lastResponse,  setLastResponse]  = useState('');
  const [draft,         setDraft]         = useState('');
  const [interim,       setInterim]       = useState('');
  const [controlMode,   setControlMode]   = useState(true);
  const [voiceGender,   setVoiceGender]   = useState<'default'|'female'|'male'>('default');
  const [selectedVoiceName, setSelectedVoiceName] = useState('');
  const [availableVoices,   setAvailableVoices]   = useState<SpeechSynthesisVoice[]>([]);
  const [supported,     setSupported]     = useState(true);
  const [sttEngine,     setSttEngine]     = useState<'webspeech' | 'whisper' | null>(null);
  const [activeApp,     setActiveApp]     = useState('');
  const [wakeStatus,    setWakeStatus]    = useState<{ enabled: boolean; listening: boolean; word: string } | null>(null);

  const recognitionRef         = useRef<SpeechRecognition | null>(null);
  const shouldListenRef        = useRef(false);
  const isWorkingRef           = useRef(false);
  const controlModeRef         = useRef(true);
  const selectedVoiceRef       = useRef('');
  const draftRef               = useRef('');
  const shortcutsRef           = useRef<Shortcut[]>([]);
  const savedSnippetsRef       = useRef<SavedSnippet[]>([]);
  const activeAppRef           = useRef('');
  const handleVoiceCommandRef  = useRef<(text: string) => boolean>(() => false);

  useEffect(() => { isWorkingRef.current = isWorking; },             [isWorking]);
  useEffect(() => { controlModeRef.current = controlMode; },         [controlMode]);
  useEffect(() => { selectedVoiceRef.current = selectedVoiceName; }, [selectedVoiceName]);
  useEffect(() => { draftRef.current = draft; },                     [draft]);
  useEffect(() => { activeAppRef.current = activeApp; },             [activeApp]);

  // Load voices + saved preferences, and sync when main window updates localStorage
  useEffect(() => {
    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
      setAvailableVoices(voices);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;

    const loadSettings = () => {
      try {
        const saved = localStorage.getItem('voxpad-settings');
        if (!saved) return;
        const s = JSON.parse(saved);
        if (s.voiceGender)       setVoiceGender(s.voiceGender);
        if (s.selectedVoiceName) setSelectedVoiceName(s.selectedVoiceName);
        if (s.shortcuts)         shortcutsRef.current = s.shortcuts;
      } catch { /* ignore */ }
      try {
        const snips = localStorage.getItem('voxpad-snippets');
        if (snips) savedSnippetsRef.current = JSON.parse(snips);
      } catch { /* ignore */ }
    };
    loadSettings();

    // Load initial wake word status
    try {
      const wake = localStorage.getItem('voxpad-wake');
      if (wake) setWakeStatus(JSON.parse(wake));
    } catch { /* ignore */ }

    // Stay in sync when main app changes settings
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'voxpad-settings') loadSettings();
      if (e.key === 'voxpad-wake') {
        try { if (e.newValue) setWakeStatus(JSON.parse(e.newValue)); else setWakeStatus(null); } catch { /* ignore */ }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Poll active Mac app every 2.5s — keep last non-browser app as context
  useEffect(() => {
    const poll = async () => {
      try {
        const res = await fetch('/api/active-app');
        const { app } = await res.json() as { app: string };
        if (app && !BROWSER_APPS.has(app)) setActiveApp(app);
      } catch { /* ignore */ }
    };
    poll();
    const id = setInterval(poll, 2500);
    return () => clearInterval(id);
  }, []);

  const speak = useCallback((text: string) => {
    if (typeof window === 'undefined') return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.rate = 1.05;
    const voices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
    const voice = voices.find(v => v.name === selectedVoiceRef.current);
    if (voice) utt.voice = voice;
    utt.onstart = () => setIsSpeaking(true);
    utt.onend   = () => setIsSpeaking(false);
    utt.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utt);
  }, []);

  const stopSpeaking = useCallback(() => {
    window.speechSynthesis?.cancel();
    setIsSpeaking(false);
  }, []);

  const sendTask = useCallback(async (text: string) => {
    if (!text.trim() || isWorkingRef.current) return;
    setDraft('');
    setInterim('');
    setIsWorking(true);
    isWorkingRef.current = true;
    setStatusText('Working…');
    stopSpeaking();

    const mode = controlModeRef.current;
    const endpoint = mode ? '/api/agent' : '/api/chat';
    const body = mode
      ? JSON.stringify({ task: text.trim(), history: [], activeApp: activeAppRef.current })
      : JSON.stringify({ messages: [{ role: 'user', content: text.trim() }] });

    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      if (!res.ok) throw new Error(`Server error ${res.status}`);

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let fullText = '';
      let spokeStatus = false;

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
            if (data.type === 'status')  { setStatusText(data.text); speak(data.text); spokeStatus = true; }
            if (data.type === 'click')   { setStatusText(`✓ ${data.text}`); }
            if (data.type === 'screen')  { setStatusText('👁 Screen read'); fullText += (fullText ? ' ' : '') + data.text; setLastResponse(fullText); speak(data.text); spokeStatus = true; }
            if (data.type === 'text' && data.text) { fullText += (fullText ? ' ' : '') + data.text; setLastResponse(fullText); }
            if (data.type === 'error')   { fullText = `Error: ${data.text}`; setLastResponse(fullText); speak(fullText); }
          } catch { /* partial */ }
        }
      }
      if (fullText && !spokeStatus) speak(fullText);
    } catch {
      const msg = 'Connection error. Please try again.';
      setLastResponse(msg);
      speak(msg);
    }

    setIsWorking(false);
    isWorkingRef.current = false;
    setStatusText('Tap to speak');
  }, [speak, stopSpeaking]);

  const handleVoiceCommand = useCallback((text: string): boolean => {
    const lower = text.trim().toLowerCase();

    for (const s of shortcutsRef.current) {
      if (lower === s.trigger.toLowerCase()) {
        switch (s.action) {
          case 'send':     sendTask(draftRef.current); break;
          case 'clear':    setDraft(''); break;
          case 'stop':     stopSpeaking(); break;
          case 'template': if (s.template) setDraft(d => d + (d ? ' ' : '') + s.template!); break;
        }
        return true;
      }
    }

    if (['send','submit','go','execute'].includes(lower)) { sendTask(draftRef.current); return true; }
    if (['clear','erase'].includes(lower))                { setDraft(''); return true; }
    if (['stop talking','stop','silence'].includes(lower)) { stopSpeaking(); return true; }
    if (['new line'].includes(lower))                     { setDraft(d => d + '\n'); return true; }

    if (lower === 'copy that') {
      const toCopy = draftRef.current;
      if (toCopy) {
        fetch('/api/clipboard', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: toCopy }) }).catch(() => {});
        speak('Copied to clipboard.');
      } else { speak('Nothing to copy.'); }
      return true;
    }
    if (lower === 'paste that') {
      fetch('/api/clipboard').then(r => r.json()).then(({ text }: { text: string }) => {
        if (text) { setDraft(d => d + (d && !d.endsWith('\n') ? ' ' : '') + text.trim()); speak('Pasted.'); }
        else speak('Clipboard is empty.');
      }).catch(() => {});
      return true;
    }
    if (lower === 'read my clipboard') {
      fetch('/api/clipboard').then(r => r.json()).then(({ text }: { text: string }) => {
        speak(text ? text.slice(0, 300) : 'Clipboard is empty.');
      }).catch(() => {});
      return true;
    }
    const saveMatch = lower.match(/^save (?:this|draft) as (.+)$/);
    if (saveMatch) {
      const name = saveMatch[1].trim();
      const text = draftRef.current;
      if (text) {
        const existing = savedSnippetsRef.current.filter(s => s.name.toLowerCase() !== name.toLowerCase());
        const updated = [...existing, { id: Date.now().toString(), name, text }];
        savedSnippetsRef.current = updated;
        try { localStorage.setItem('voxpad-snippets', JSON.stringify(updated)); } catch {}
        speak(`Saved snippet: ${name}`);
      } else { speak('Nothing to save.'); }
      return true;
    }
    const insertMatch = lower.match(/^insert (.+)$/);
    if (insertMatch) {
      const name = insertMatch[1].trim();
      const snippet = savedSnippetsRef.current.find(s => s.name.toLowerCase() === name.toLowerCase());
      if (snippet) { setDraft(d => d + (d && !d.endsWith('\n') ? ' ' : '') + snippet.text); speak(`Inserted ${name}.`); }
      else speak(`No snippet named ${name}.`);
      return true;
    }

    return false;
  }, [sendTask, stopSpeaking, speak]);

  useEffect(() => { handleVoiceCommandRef.current = handleVoiceCommand; });

  // Recognition: set up once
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
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    rec.maxAlternatives = 1;

    rec.onstart = () => { setIsListening(true); setStatusText('Listening…'); };
    rec.onend = () => {
      setIsListening(false);
      setInterim('');
      if (shouldListenRef.current) {
        setTimeout(() => {
          if (shouldListenRef.current) try { rec.start(); } catch { shouldListenRef.current = false; }
        }, 200);
      } else {
        setStatusText('Tap to speak');
      }
    };
    rec.onerror = (e: Event) => {
      const error = (e as Event & { error?: string }).error;
      setIsListening(false);
      setInterim('');
      if (error === 'aborted' || error === 'not-allowed') {
        shouldListenRef.current = false;
        setStatusText('Tap to speak');
        return;
      }
      if (shouldListenRef.current) {
        setTimeout(() => {
          if (shouldListenRef.current) try { rec.start(); } catch { shouldListenRef.current = false; }
        }, 500);
      }
    };
    rec.onresult = (e: SpeechRecognitionEvent) => {
      let interimText = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          const word = r[0].transcript.trim();
          if (word && !handleVoiceCommandRef.current(word)) {
            setDraft(d => d + (d && !d.endsWith('\n') ? ' ' : '') + word);
          }
        } else {
          interimText += r[0].transcript;
        }
      }
      setInterim(interimText);
    };

    recognitionRef.current = rec;
    return () => { shouldListenRef.current = false; rec.abort(); };
  }, []);

  const toggle = () => {
    const rec = recognitionRef.current;
    if (!rec) return;
    if (shouldListenRef.current) {
      shouldListenRef.current = false;
      rec.stop();
    } else {
      shouldListenRef.current = true;
      setInterim('');
      try { rec.start(); } catch { shouldListenRef.current = false; }
    }
  };

  const pickGender = (gender: 'default'|'female'|'male') => {
    setVoiceGender(gender);
    if (gender === 'default') { setSelectedVoiceName(''); return; }
    const names = gender === 'female' ? FEMALE_VOICES : MALE_VOICES;
    const match = availableVoices.find(v => names.some(n => v.name.includes(n)));
    if (match) setSelectedVoiceName(match.name);
  };

  if (!supported) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#0a0a0f] text-center p-4">
        <p className="text-[#555] text-sm">Voice requires Chrome or Edge.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-[#0a0a0f] text-[#f0f0f5] select-none overflow-hidden">

      {/* Title bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06] flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-md bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center">
            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/>
            </svg>
          </div>
          <span className="text-white text-xs font-semibold">VoxPad</span>
          {wakeStatus?.enabled && (
            <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium ${wakeStatus.listening ? 'bg-violet-500/15 text-violet-400' : 'bg-white/[0.04] text-[#444]'}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${wakeStatus.listening ? 'bg-violet-400 animate-pulse' : 'bg-[#333]'}`} />
              {wakeStatus.listening ? wakeStatus.word || 'hey voxpad' : 'wake off'}
            </span>
          )}
        </div>
        {sttEngine === 'whisper' && (
          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-blue-500/10 border border-blue-500/20 text-blue-400">✦ Whisper</span>
        )}
        <div className="flex bg-[#111118] rounded-lg border border-white/[0.06] p-0.5 gap-0.5">
          <button onClick={() => setControlMode(true)}
            className={`px-2.5 py-1 rounded text-[10px] font-medium transition-all ${controlMode ? 'bg-violet-600 text-white' : 'text-[#444] hover:text-[#666]'}`}>
            Control
          </button>
          <button onClick={() => setControlMode(false)}
            className={`px-2.5 py-1 rounded text-[10px] font-medium transition-all ${!controlMode ? 'bg-violet-600 text-white' : 'text-[#444] hover:text-[#666]'}`}>
            Chat
          </button>
        </div>
      </div>

      {/* Active app context strip */}
      {controlMode && activeApp && (
        <div className="flex items-center gap-2 px-4 py-1.5 bg-white/[0.02] border-b border-white/[0.04] flex-shrink-0">
          <span className="text-sm leading-none">{getAppEmoji(activeApp)}</span>
          <span className="text-[10px] text-[#444] font-mono truncate flex-1">{activeApp}</span>
          <span className="w-1 h-1 rounded-full bg-green-500/60" />
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-4 py-4 min-h-0">

        {/* Mic */}
        <div className="relative flex items-center justify-center">
          {isListening && (
            <>
              <span className="pulse-ring absolute w-24 h-24 rounded-full bg-violet-500/20" />
              <span className="pulse-ring absolute w-24 h-24 rounded-full bg-violet-500/10" style={{ animationDelay:'0.5s' }} />
            </>
          )}
          <button onClick={toggle} aria-label={isListening ? 'Stop' : 'Speak'}
            className={`relative z-10 w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 shadow-xl
              ${isListening ? 'bg-gradient-to-br from-violet-500 to-purple-700 scale-105'
              : isWorking  ? 'bg-gradient-to-br from-amber-500/30 to-orange-600/30 border border-amber-500/30'
              : 'bg-gradient-to-br from-[#1a1a28] to-[#252535] hover:from-violet-600/30 hover:to-purple-700/30 border border-white/[0.08]'}`}>
            {isListening
              ? <div className="flex items-center gap-[2px]">{[10,18,24,30,24,18,10].map((h,i) => <span key={i} className="wave-bar block w-[2px] rounded-full bg-white" style={{height:h}} />)}</div>
              : isWorking
              ? <svg className="animate-spin w-6 h-6 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
              : <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#555" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
            }
          </button>
        </div>

        <p className={`text-[11px] font-medium tracking-widest uppercase ${isWorking ? 'text-amber-400' : isSpeaking ? 'text-green-400' : isListening ? 'text-violet-400' : 'text-[#333]'}`}>
          {statusText}
        </p>

        {/* Draft / response */}
        <div className="w-full rounded-xl bg-[#111118] border border-white/[0.07] overflow-hidden">
          <div className="max-h-24 overflow-y-auto p-3 text-xs leading-relaxed whitespace-pre-wrap">
            {draft || interim ? (
              <><span className="text-[#ddd]">{draft}</span>{draft && interim && ' '}<span className="text-[#444] italic">{interim}</span></>
            ) : lastResponse ? (
              <span className="text-[#666]">{lastResponse.slice(0, 180)}{lastResponse.length > 180 ? '…' : ''}</span>
            ) : (
              <span className="text-[#2a2a2a] italic">Speak a command…</span>
            )}
          </div>
        </div>

        {/* Send + clear + stop */}
        <div className="flex gap-2 w-full">
          <button onClick={() => sendTask(draft)} disabled={!draft.trim() || isWorking}
            className="flex-1 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-all disabled:opacity-30 disabled:cursor-not-allowed">
            {isWorking ? 'Working…' : controlMode ? '🖥 Execute' : 'Send'}
          </button>
          <button onClick={() => { setDraft(''); setInterim(''); }} disabled={!draft && !interim}
            className="px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.06] text-[#555] text-xs transition-all disabled:opacity-20">
            Clear
          </button>
          {isSpeaking && (
            <button onClick={stopSpeaking} className="px-3 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">■</button>
          )}
        </div>
      </div>

      {/* Voice gender strip */}
      <div className="flex items-center gap-2 px-4 pb-4 pt-2 border-t border-white/[0.05] flex-shrink-0">
        <span className="text-[10px] text-[#333] uppercase tracking-widest">Voice</span>
        {(['default','female','male'] as const).map(g => (
          <button key={g} onClick={() => pickGender(g)}
            className={`px-3 py-1 rounded-lg text-[10px] font-medium transition-all border ${voiceGender === g && !selectedVoiceName ? 'bg-violet-600/20 border-violet-500/40 text-violet-300' : 'bg-white/[0.03] border-white/[0.05] text-[#444] hover:text-[#666]'}`}>
            {g === 'female' ? '♀' : g === 'male' ? '♂' : '—'}
          </button>
        ))}
        {availableVoices.length > 0 && (
          <select value={selectedVoiceName} onChange={e => { setSelectedVoiceName(e.target.value); setVoiceGender('default'); }}
            className="flex-1 bg-[#0d0d14] border border-white/[0.06] rounded-lg px-2 py-1 text-[10px] text-[#555] focus:outline-none min-w-0">
            <option value="">Default</option>
            {availableVoices.map(v => <option key={v.name} value={v.name}>{v.name}</option>)}
          </select>
        )}
      </div>
    </div>
  );
}
