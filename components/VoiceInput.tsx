'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

interface Message { role: 'user' | 'assistant'; content: string; }
interface ActionLog { text: string; ts: number; kind?: 'action' | 'click' | 'scroll' | 'screen' | 'error'; retryTask?: string; }
interface Shortcut { id: string; trigger: string; action: string; template?: string; }
interface SavedSnippet { id: string; name: string; text: string; }
interface TaskRecord { task: string; result: string; }
type PendingPrompt =
  | { kind: 'snippet-name'; draftText: string }
  | { kind: 'snippet-insert' }
  | null;

const FEMALE_VOICES = ['Samantha', 'Karen', 'Victoria', 'Moira', 'Tessa', 'Fiona', 'Ava', 'Susan', 'Zoe', 'Kate'];
const MALE_VOICES   = ['Alex', 'Daniel', 'Tom', 'Fred', 'Ralph', 'Bruce', 'Nathan', 'Oliver', 'Rishi'];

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
  if (l.includes('facetime')) return '📹';
  if (l.includes('zoom') || l.includes('teams'))     return '📹';
  if (l.includes('word') || l.includes('pages'))     return '📄';
  if (l.includes('excel') || l.includes('numbers'))  return '📊';
  if (l.includes('keynote'))  return '🎭';
  if (l.includes('photoshop') || l.includes('figma') || l.includes('sketch')) return '🎨';
  return '🖥';
}

const SHORTCUT_ACTIONS = [
  { value: 'send',     label: 'Submit / Execute' },
  { value: 'clear',    label: 'Clear draft' },
  { value: 'repeat',   label: 'Repeat last response' },
  { value: 'stop',     label: 'Stop speaking' },
  { value: 'reset',    label: 'Clear conversation' },
  { value: 'template', label: 'Insert text snippet' },
];

export default function VoiceInput() {
  // ── Core state ─────────────────────────────────────────────────────────
  const [isListening, setIsListening]   = useState(false);
  const [draft, setDraft]               = useState('');
  const [interim, setInterim]           = useState('');
  const [messages, setMessages]         = useState<Message[]>([]);
  const [isWorking, setIsWorking]       = useState(false);
  const [isSpeaking, setIsSpeaking]     = useState(false);
  const [ttsEnabled, setTtsEnabled]     = useState(true);
  const [ttsSpeed, setTtsSpeed]         = useState(1.05);
  const [supported, setSupported]       = useState(true);
  const [actionLog, setActionLog]       = useState<ActionLog[]>([]);
  const [controlMode, setControlMode]   = useState(true);
  const [activeApp, setActiveApp]       = useState('');

  // ── Settings state ─────────────────────────────────────────────────────
  const [permissionDismissed, setPermissionDismissed]         = useState(false);
  const [permissionErrorDetected, setPermissionErrorDetected] = useState(false);
  const [showSettings, setShowSettings]                       = useState(false);
  const [voiceGender, setVoiceGender]     = useState<'default'|'female'|'male'>('default');
  const [selectedVoiceName, setSelectedVoiceName] = useState('');
  const [availableVoices, setAvailableVoices]     = useState<SpeechSynthesisVoice[]>([]);
  const [shortcuts, setShortcuts]         = useState<Shortcut[]>([]);
  const [newTrigger, setNewTrigger]       = useState('');
  const [newAction, setNewAction]         = useState('send');
  const [newTemplate, setNewTemplate]     = useState('');

  // ── Snippets + interaction state ───────────────────────────────────────
  const [savedSnippets, setSavedSnippets] = useState<SavedSnippet[]>([]);
  const [showSnippets, setShowSnippets]   = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<PendingPrompt>(null);

  // ── Task history (context chaining) ───────────────────────────────────
  const [taskHistory, setTaskHistory]     = useState<TaskRecord[]>([]);

  // ── STT engine + platform + mobile ────────────────────────────────────
  const [sttEngine, setSttEngine]           = useState<'webspeech' | 'whisper' | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [agentPlatform, setAgentPlatform]   = useState<'mac' | 'windows' | null>(null);
  const [mobileCount, setMobileCount]       = useState(0);
  const [localIp, setLocalIp]               = useState<string | null>(null);

  const desktopWsRef = useRef<WebSocket | null>(null);

  // ── Wake word state ────────────────────────────────────────────────────
  const [wakeWordEnabled, setWakeWordEnabled]   = useState(false);
  const [wakeWord, setWakeWord]                 = useState('hey voxpad');
  // true = recognition is running but intercepting for wake word (not commands)
  const [wakeWordListening, setWakeWordListening] = useState(false);

  // ── Refs ───────────────────────────────────────────────────────────────
  const recognitionRef        = useRef<SpeechRecognition | null>(null);
  const messagesEndRef        = useRef<HTMLDivElement>(null);
  const shouldListenRef       = useRef(false);
  const isWorkingRef          = useRef(false);
  const controlModeRef        = useRef(true);
  const ttsEnabledRef         = useRef(true);
  const ttsSpeedRef           = useRef(1.05);
  const selectedVoiceRef      = useRef('');
  const draftRef              = useRef('');
  const messagesRef           = useRef<Message[]>([]);
  const shortcutsRef          = useRef<Shortcut[]>([]);
  const savedSnippetsRef      = useRef<SavedSnippet[]>([]);
  const activeAppRef          = useRef('');
  const pendingPromptRef      = useRef<PendingPrompt>(null);
  const taskHistoryRef        = useRef<TaskRecord[]>([]);
  const lastTaskRef           = useRef('');
  // Wake word refs
  const wakeWordEnabledRef    = useRef(false);
  const wakeWordRef           = useRef('hey voxpad');
  const wakeWordListeningRef  = useRef(false);
  const wakeInactivityTimer   = useRef<ReturnType<typeof setTimeout> | null>(null);
  // TTS queue
  const ttsQueueRef           = useRef<string[]>([]);
  const ttsActiveRef          = useRef(false);
  const speakNextRef          = useRef<() => void>(() => {});
  // Whisper / MediaRecorder refs
  const mediaRecorderRef      = useRef<MediaRecorder | null>(null);
  const audioChunksRef        = useRef<Blob[]>([]);
  const sttEngineRef          = useRef<'webspeech' | 'whisper' | null>(null);
  // Stable ref updated each render, read inside recognition callback
  const handleVoiceCommandRef = useRef<(text: string) => boolean>(() => false);

  // ── Keep refs in sync with state ───────────────────────────────────────
  useEffect(() => { isWorkingRef.current = isWorking; },               [isWorking]);
  useEffect(() => { controlModeRef.current = controlMode; },           [controlMode]);
  useEffect(() => { ttsEnabledRef.current = ttsEnabled; },             [ttsEnabled]);
  useEffect(() => { ttsSpeedRef.current  = ttsSpeed; },               [ttsSpeed]);
  useEffect(() => { selectedVoiceRef.current = selectedVoiceName; },   [selectedVoiceName]);
  useEffect(() => { draftRef.current = draft; },                       [draft]);
  useEffect(() => { messagesRef.current = messages; },                 [messages]);
  useEffect(() => { shortcutsRef.current = shortcuts; },               [shortcuts]);
  useEffect(() => { savedSnippetsRef.current = savedSnippets; },       [savedSnippets]);
  useEffect(() => { activeAppRef.current = activeApp; },               [activeApp]);
  useEffect(() => { pendingPromptRef.current = pendingPrompt; },       [pendingPrompt]);
  useEffect(() => { taskHistoryRef.current = taskHistory; },           [taskHistory]);
  useEffect(() => { wakeWordEnabledRef.current = wakeWordEnabled; },   [wakeWordEnabled]);
  useEffect(() => { wakeWordRef.current = wakeWord; },                 [wakeWord]);
  useEffect(() => { wakeWordListeningRef.current = wakeWordListening; }, [wakeWordListening]);
  useEffect(() => { sttEngineRef.current = sttEngine; },               [sttEngine]);

  // ── Broadcast wake word state to other windows (float) ─────────────────
  useEffect(() => {
    try {
      localStorage.setItem('voxpad-wake', JSON.stringify({ enabled: wakeWordEnabled, listening: wakeWordListening, word: wakeWord }));
    } catch { /* ignore */ }
  }, [wakeWordEnabled, wakeWordListening, wakeWord]);

  // ── Load system voices ─────────────────────────────────────────────────
  useEffect(() => {
    const load = () => {
      const voices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
      setAvailableVoices(voices);
    };
    load();
    window.speechSynthesis.onvoiceschanged = load;
  }, []);

  // ── Load persisted settings ────────────────────────────────────────────
  useEffect(() => {
    try {
      const saved = localStorage.getItem('voxpad-settings');
      if (!saved) return;
      const s = JSON.parse(saved);
      if (s.voiceGender)           setVoiceGender(s.voiceGender);
      if (s.selectedVoiceName)     setSelectedVoiceName(s.selectedVoiceName);
      if (s.shortcuts)             setShortcuts(s.shortcuts);
      if (s.permissionDismissed)   setPermissionDismissed(true);
      if (s.wakeWordEnabled)       setWakeWordEnabled(true);
      if (s.wakeWord)              setWakeWord(s.wakeWord);
      if (s.ttsEnabled === false)  setTtsEnabled(false);
      if (typeof s.ttsSpeed === 'number') setTtsSpeed(s.ttsSpeed);
      if (s.defaultMode === 'chat') setControlMode(false);
    } catch { /* ignore */ }
  }, []);

  // ── Persist settings on change ─────────────────────────────────────────
  useEffect(() => {
    try {
      localStorage.setItem('voxpad-settings', JSON.stringify({
        voiceGender, selectedVoiceName, shortcuts, permissionDismissed,
        wakeWordEnabled, wakeWord, ttsEnabled, ttsSpeed,
        defaultMode: controlMode ? 'control' : 'chat',
      }));
    } catch { /* ignore */ }
  }, [voiceGender, selectedVoiceName, shortcuts, permissionDismissed, wakeWordEnabled, wakeWord, ttsEnabled, ttsSpeed, controlMode]);

  // ── Reload settings if changed from the /settings page ───────────────
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== 'voxpad-settings' || !e.newValue) return;
      try {
        const s = JSON.parse(e.newValue);
        if (s.voiceGender)           setVoiceGender(s.voiceGender);
        if (s.selectedVoiceName !== undefined) setSelectedVoiceName(s.selectedVoiceName);
        if (s.shortcuts)             setShortcuts(s.shortcuts);
        if (s.wakeWordEnabled !== undefined) setWakeWordEnabled(Boolean(s.wakeWordEnabled));
        if (s.wakeWord)              setWakeWord(s.wakeWord);
        if (s.ttsEnabled !== undefined)      setTtsEnabled(Boolean(s.ttsEnabled));
        if (typeof s.ttsSpeed === 'number')  setTtsSpeed(s.ttsSpeed);
        if (s.defaultMode)           setControlMode(s.defaultMode === 'control');
      } catch { /* ignore */ }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // ── Load + persist snippets ────────────────────────────────────────────
  useEffect(() => {
    try {
      const saved = localStorage.getItem('voxpad-snippets');
      if (saved) setSavedSnippets(JSON.parse(saved));
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem('voxpad-snippets', JSON.stringify(savedSnippets)); } catch {}
  }, [savedSnippets]);

  // ── First-visit redirect to onboarding ────────────────────────────────
  useEffect(() => {
    try {
      if (!localStorage.getItem('voxpad-onboarded')) {
        window.location.replace('/onboarding');
      }
    } catch {}
  }, []);

  // ── Detect platform / Windows agent ───────────────────────────────────
  useEffect(() => {
    fetch('/api/platform')
      .then(r => r.json())
      .then((d: { platform: string; agentConnected: boolean }) => {
        if (d.platform === 'windows' && d.agentConnected) setAgentPlatform('windows');
        else setAgentPlatform('mac');
      })
      .catch(() => setAgentPlatform('mac'));

    fetch('/api/local-ip')
      .then(r => r.json())
      .then((d: { ip: string | null }) => { if (d.ip) setLocalIp(d.ip); })
      .catch(() => {});
  }, []);

  // ── Desktop WebSocket — receive commands from mobile ──────────────────
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const wsUrl = `${protocol}://${window.location.host}/ws?type=desktop`;

    const connect = () => {
      try {
        const ws = new WebSocket(wsUrl);
        desktopWsRef.current = ws;

        ws.onmessage = (e) => {
          try {
            const msg = JSON.parse(e.data) as { type: string; mobileCount?: number; count?: number; text?: string; source?: string };
            if (msg.type === 'init')               setMobileCount(msg.mobileCount ?? 0);
            if (msg.type === 'mobile_connected')   setMobileCount(msg.count ?? 1);
            if (msg.type === 'mobile_disconnected') setMobileCount(msg.count ?? 0);
            // Execute transcript from mobile as if spoken locally
            if (msg.type === 'transcript' && msg.source === 'mobile' && msg.text) {
              if (!handleVoiceCommandRef.current(msg.text)) {
                setDraft(d => d + (d && !d.endsWith('\n') ? ' ' : '') + msg.text);
              }
            }
          } catch {}
        };
        ws.onclose = () => setTimeout(connect, 3000);
        ws.onerror = () => ws.close();
      } catch { /* WebSocket not available in this environment */ }
    };
    connect();

    return () => { desktopWsRef.current?.close(); };
  }, []);

  // ── Poll active Mac app every 2.5s ─────────────────────────────────────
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

  // ── TTS queue: drain loop set up once, reads everything via refs ────────
  useEffect(() => {
    speakNextRef.current = () => {
      const text = ttsQueueRef.current.shift();
      if (!text) {
        ttsActiveRef.current = false;
        setIsSpeaking(false);
        return;
      }
      const utt = new SpeechSynthesisUtterance(text);
      utt.rate = ttsSpeedRef.current;
      const voices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
      const voice = voices.find(v => v.name === selectedVoiceRef.current);
      if (voice) utt.voice = voice;
      utt.onstart = () => setIsSpeaking(true);
      utt.onend   = () => speakNextRef.current();
      utt.onerror = () => speakNextRef.current();
      window.speechSynthesis.speak(utt);
    };
  }, []);

  // ── speak: enqueues; finishes current utterance before next ────────────
  const speak = useCallback((text: string) => {
    if (!ttsEnabledRef.current || typeof window === 'undefined') return;
    ttsQueueRef.current.push(text);
    if (!ttsActiveRef.current) {
      ttsActiveRef.current = true;
      speakNextRef.current();
    }
  }, []);

  // ── stopSpeaking: clears queue + cancels immediately ───────────────────
  const stopSpeaking = useCallback(() => {
    ttsQueueRef.current = [];
    ttsActiveRef.current = false;
    window.speechSynthesis?.cancel();
    setIsSpeaking(false);
  }, []);

  // ── addAction ──────────────────────────────────────────────────────────
  const addAction = useCallback((text: string, kind: ActionLog['kind'] = 'action', retryTask?: string) => {
    setActionLog(prev => [...prev.slice(-6), { text, ts: Date.now(), kind, retryTask }]);
  }, []);

  // ── Clipboard helpers ──────────────────────────────────────────────────
  const copyToClipboard = useCallback(async (text: string) => {
    try {
      await fetch('/api/clipboard', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
    } catch { /* ignore */ }
  }, []);

  const readClipboard = useCallback(async (): Promise<string> => {
    try {
      const res = await fetch('/api/clipboard');
      const { text } = await res.json() as { text: string };
      return text || '';
    } catch { return ''; }
  }, []);

  // ── System Settings openers ────────────────────────────────────────────
  const openAccessibilitySettings = useCallback(async () => {
    await fetch('/api/open-settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ panel: 'accessibility' }) }).catch(() => {});
  }, []);

  const openScreenRecordingSettings = useCallback(async () => {
    await fetch('/api/open-settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ panel: 'screen-recording' }) }).catch(() => {});
  }, []);

  // ── Wake word: reset inactivity timer ─────────────────────────────────
  // After 15s of command-mode silence → return to wake word mode
  const resetWakeInactivityTimer = useCallback(() => {
    if (wakeInactivityTimer.current) clearTimeout(wakeInactivityTimer.current);
    if (!wakeWordEnabledRef.current) return;
    wakeInactivityTimer.current = setTimeout(() => {
      if (wakeWordEnabledRef.current) {
        setWakeWordListening(true);
      }
    }, 15000);
  }, []);

  // ── Wake word: enable/disable effect ──────────────────────────────────
  useEffect(() => {
    const rec = recognitionRef.current;
    if (!wakeWordEnabled) {
      setWakeWordListening(false);
      if (wakeInactivityTimer.current) clearTimeout(wakeInactivityTimer.current);
      return;
    }
    // On enable: if mic isn't already active, enter wake word mode and start listening
    if (!shouldListenRef.current && rec) {
      shouldListenRef.current = true;
      setWakeWordListening(true);
      try { rec.start(); } catch { /* already running */ }
    }
  }, [wakeWordEnabled]);

  // ── Wake word: recover recognition when tab returns to foreground ──────
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) return;
      if (!wakeWordEnabledRef.current) return;
      const rec = recognitionRef.current;
      if (!rec) return;
      // Resume wake-word listening when tab becomes visible again
      if (!shouldListenRef.current) {
        shouldListenRef.current = true;
        setWakeWordListening(true);
        try { rec.start(); } catch { /* ignore */ }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // ── AudioContext keepalive for background tab ──────────────────────────
  // A silent oscillator keeps the audio pipeline alive so Chrome is less
  // likely to suspend the speech recognition process in background tabs.
  useEffect(() => {
    if (!wakeWordEnabled) return;
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.0001; // effectively silent but not 0 (avoids optimisation)
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
    } catch { /* AudioContext not supported */ }
    return () => { ctx?.close().catch(() => {}); };
  }, [wakeWordEnabled]);

  // ── Feature 3: executeControl — direct AppleScript, no AI roundtrip ────
  const executeControl = useCallback(async (
    action: 'click' | 'right-click' | 'double-click' | 'scroll',
    target?: string,
    direction?: string,
  ) => {
    const verb = { click: 'Clicking', 'right-click': 'Right-clicking', 'double-click': 'Double-clicking', scroll: 'Scrolling' }[action];
    addAction(`${verb}${target ? ` "${target}"` : direction ? ` ${direction}` : ''}…`, 'action');

    try {
      const res = await fetch('/api/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, target, direction }),
      });
      const data = await res.json() as {
        ok: boolean; error?: string; notFound?: boolean; target?: string;
        elementName?: string; direction?: string; isPermissionError?: boolean;
      };

      if (data.ok) {
        if (action === 'scroll') {
          addAction(`↕ Scrolled ${data.direction}`, 'action');
          speak(`Scrolled ${data.direction}.`);
        } else {
          const verb2 = { click: 'Clicked', 'right-click': 'Right-clicked', 'double-click': 'Double-clicked' }[action];
          addAction(`🎯 ${verb2}: ${data.elementName}`, 'click');
          speak(`${verb2} ${data.elementName}.`);
        }
      } else if (data.notFound) {
        addAction(`⚠ Not found: "${target}"`, 'error');
        speak(`Couldn't find "${target}". Try being more specific.`);
      } else if (data.isPermissionError) {
        addAction(`❌ ${data.error?.replace('Error: ', '') ?? 'Permission required'}`, 'error');
        setPermissionErrorDetected(true);
        speak('Accessibility permission is needed. Check the permission banner on screen.');
      } else {
        addAction(`❌ ${data.error?.replace('Error: ', '') ?? 'Action failed'}`, 'error');
        speak('That action failed. Try a different command.');
      }
    } catch {
      addAction('❌ Connection error', 'error');
      speak('Connection error. Please try again.');
    }
  }, [speak, addAction]);

  // ── resolvePendingPrompt ───────────────────────────────────────────────
  const resolvePendingPrompt = useCallback((response: string) => {
    const pending = pendingPromptRef.current;
    if (!pending) return;
    setPendingPrompt(null);

    if (pending.kind === 'snippet-name') {
      const name = response.trim();
      setSavedSnippets(prev => [
        ...prev.filter(s => s.name.toLowerCase() !== name.toLowerCase()),
        { id: Date.now().toString(), name, text: pending.draftText },
      ]);
      speak(`Saved as ${name}.`);
      addAction(`💾 Saved snippet: ${name}`);
    } else if (pending.kind === 'snippet-insert') {
      const name = response.trim().toLowerCase();
      const snippet = savedSnippetsRef.current.find(s => s.name.toLowerCase() === name);
      if (snippet) {
        setDraft(d => d + (d && !d.endsWith('\n') ? ' ' : '') + snippet.text);
        speak(`Inserted ${snippet.name}.`);
        addAction(`📝 Inserted: ${snippet.name}`);
      } else {
        speak(`No snippet named ${response}.`);
      }
    }
  }, [speak, addAction]);

  // ── sendTask ───────────────────────────────────────────────────────────
  const sendTask = useCallback(async (text: string) => {
    if (!text.trim() || isWorkingRef.current) return;

    lastTaskRef.current = text.trim();
    // Leave wake word mode while the agent works
    setWakeWordListening(false);
    if (wakeInactivityTimer.current) clearTimeout(wakeInactivityTimer.current);

    const userMsg: Message = { role: 'user', content: text.trim() };
    const updated = [...messagesRef.current, userMsg];
    setMessages(updated);
    setDraft('');
    setInterim('');
    setIsWorking(true);
    isWorkingRef.current = true;
    setActionLog([]);
    stopSpeaking();

    let assistantText = '';
    setMessages(prev => [...prev, { role: 'assistant', content: '' }]);

    const mode = controlModeRef.current;
    const endpoint = mode ? '/api/agent' : '/api/chat';
    const body = mode
      ? JSON.stringify({
          task: text.trim(),
          history: updated.slice(0, -1).slice(-6),
          taskHistory: taskHistoryRef.current.slice(-5),
          activeApp: activeAppRef.current,
        })
      : JSON.stringify({ messages: updated });

    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      if (!res.ok) throw new Error(`Server error ${res.status}`);

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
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

            if (data.type === 'action') addAction(data.text, 'action');

            if (data.type === 'tool_error') {
              const isPermission = Boolean(data.isPermissionError);
              const friendly = isPermission
                ? `Permission required — ${data.text.replace('Error: ', '').split('.')[0]}.`
                : data.text.replace('Error: ', '');
              addAction(friendly, 'error', lastTaskRef.current);
              if (isPermission) setPermissionErrorDetected(true);
              if (!spokeStatus) {
                speak(isPermission
                  ? 'A permission is needed. Check the permission banner on screen.'
                  : 'That action failed. You can tap Retry or try a different command.');
                spokeStatus = true;
              }
            }

            if (data.type === 'click') addAction(data.text, 'click');

            if (data.type === 'status') {
              addAction(`💬 ${data.text}`, 'action');
              speak(data.text);
              spokeStatus = true;
            }

            if (data.type === 'screen') {
              addAction(data.text, 'screen');
              speak(data.text);
              spokeStatus = true;
            }

            if (data.type === 'text' && data.text) {
              assistantText += (assistantText ? ' ' : '') + data.text;
              setMessages(prev => {
                const c = [...prev];
                c[c.length - 1] = { role: 'assistant', content: assistantText };
                return c;
              });
            }

            if (data.type === 'error') {
              assistantText = `Sorry, something went wrong: ${data.text}`;
              setMessages(prev => {
                const c = [...prev];
                c[c.length - 1] = { role: 'assistant', content: assistantText };
                return c;
              });
              speak(assistantText);
            }
          } catch { /* partial JSON chunk */ }
        }
      }

      if (assistantText && !spokeStatus) speak(assistantText);

      if (assistantText) {
        const newHistory = [...taskHistoryRef.current.slice(-4), { task: text.trim(), result: assistantText }];
        setTaskHistory(newHistory);
        taskHistoryRef.current = newHistory;
      }
    } catch (err) {
      const errMsg = err instanceof Error && err.message.includes('500')
        ? 'The AI service had an error. Please try again.'
        : 'Connection lost. Check your internet and try again.';
      setMessages(prev => {
        const c = [...prev];
        c[c.length - 1] = { role: 'assistant', content: errMsg };
        return c;
      });
      speak(errMsg);
    }

    setIsWorking(false);
    isWorkingRef.current = false;
    // After task completes, restart wake word inactivity timer if enabled
    resetWakeInactivityTimer();
  }, [speak, stopSpeaking, addAction, resetWakeInactivityTimer]);

  // ── handleVoiceCommand ─────────────────────────────────────────────────
  const executeShortcutAction = useCallback((action: string, template?: string) => {
    switch (action) {
      case 'send':     sendTask(draftRef.current); break;
      case 'clear':    setDraft(''); break;
      case 'repeat': {
        const last = messagesRef.current.filter(m => m.role === 'assistant').pop();
        if (last) speak(last.content);
        break;
      }
      case 'stop':     stopSpeaking(); break;
      case 'reset':    setMessages([]); setDraft(''); break;
      case 'template': if (template) setDraft(d => d + (d ? ' ' : '') + template); break;
    }
  }, [sendTask, speak, stopSpeaking]);

  const handleVoiceCommand = useCallback((text: string): boolean => {
    // ── 1. Wake word mode: intercept ALL utterances ────────────────────
    if (wakeWordListeningRef.current) {
      const lower = text.trim().toLowerCase();
      const target = wakeWordRef.current.toLowerCase();
      // Accept exact match OR common speech-reco variants
      if (lower.includes(target) || lower.includes(target.replace(/\s+/g, ''))) {
        setWakeWordListening(false);
        if (wakeInactivityTimer.current) clearTimeout(wakeInactivityTimer.current);
        speak('Listening.');
        resetWakeInactivityTimer();
      }
      return true; // always consume utterance in wake word mode
    }

    // ── 2. Pending prompt: route as answer ─────────────────────────────
    if (pendingPromptRef.current) {
      resolvePendingPrompt(text);
      return true;
    }

    const lower = text.trim().toLowerCase();

    // ── 3. Custom shortcuts ────────────────────────────────────────────
    for (const s of shortcutsRef.current) {
      if (lower === s.trigger.toLowerCase()) {
        executeShortcutAction(s.action, s.template);
        return true;
      }
    }

    // ── 4. Built-in text commands ──────────────────────────────────────
    if (['send','submit','go','do it','execute'].includes(lower))          { sendTask(draftRef.current); return true; }
    if (['clear','clear text','erase'].includes(lower))                    { setDraft(''); return true; }
    if (['new conversation','clear history','start over'].includes(lower)) { setMessages([]); setDraft(''); return true; }
    if (['stop talking','be quiet','silence'].includes(lower))             { stopSpeaking(); return true; }
    if (lower === 'stop') {
      stopSpeaking();
      if (wakeWordEnabledRef.current) {
        setWakeWordListening(true);
        speak(`Say ${wakeWordRef.current} to start again.`);
      }
      return true;
    }
    if (['repeat','read that again','say that again'].includes(lower)) {
      const last = messagesRef.current.filter(m => m.role === 'assistant').pop();
      if (last) speak(last.content);
      return true;
    }
    if (['new line','next line'].includes(lower)) { setDraft(d => d + '\n'); return true; }

    // ── 5. Feature 3: Direct screen control (control mode only) ───────
    if (controlModeRef.current) {
      // Click
      const clickM = lower.match(/^click (.+)$/);
      if (clickM) { executeControl('click', clickM[1]); return true; }

      // Right-click
      const rightM = lower.match(/^right[- ]click (.+)$/);
      if (rightM) { executeControl('right-click', rightM[1]); return true; }

      // Double-click
      const doubleM = lower.match(/^double[- ]click (.+)$/);
      if (doubleM) { executeControl('double-click', doubleM[1]); return true; }

      // Scroll — normalise "to top" → "top" etc.
      const scrollM = lower.match(/^scroll (down|up|(?:to )?top|(?:to )?bottom)$/);
      if (scrollM) {
        const dir = scrollM[1].replace(/^to /, '');
        executeControl('scroll', undefined, dir);
        return true;
      }
    }

    // ── 6. Clipboard ──────────────────────────────────────────────────
    if (lower === 'copy that') {
      const toCopy = draftRef.current;
      if (toCopy) { copyToClipboard(toCopy); speak('Copied to clipboard.'); addAction('📋 Copied to clipboard'); }
      else speak('Nothing to copy.');
      return true;
    }
    if (lower === 'paste that') {
      readClipboard().then(t => {
        if (t) { setDraft(d => d + (d && !d.endsWith('\n') ? ' ' : '') + t.trim()); speak('Pasted from clipboard.'); }
        else speak('Clipboard is empty.');
      });
      return true;
    }
    if (lower === 'read my clipboard') {
      readClipboard().then(t => {
        if (t) { speak(t.slice(0, 300)); addAction('📋 Reading clipboard'); }
        else speak('Clipboard is empty.');
      });
      return true;
    }

    // ── 7. Snippets ───────────────────────────────────────────────────
    const saveInline = lower.match(/^save (?:this|draft) as (.+)$/);
    if (saveInline) {
      const name = saveInline[1].trim();
      const t = draftRef.current;
      if (t) {
        setSavedSnippets(prev => [...prev.filter(s => s.name.toLowerCase() !== name.toLowerCase()), { id: Date.now().toString(), name, text: t }]);
        speak(`Saved snippet: ${name}`);
        addAction(`💾 Saved snippet: ${name}`);
      } else speak('Nothing to save.');
      return true;
    }
    if (['save this as','save draft as','save as'].includes(lower)) {
      const t = draftRef.current;
      if (t) { setPendingPrompt({ kind: 'snippet-name', draftText: t }); speak('Saving draft. What should I call it?'); }
      else speak('Nothing to save.');
      return true;
    }
    const insertInline = lower.match(/^insert (.+)$/);
    if (insertInline) {
      const name = insertInline[1].trim();
      const snippet = savedSnippetsRef.current.find(s => s.name.toLowerCase() === name.toLowerCase());
      if (snippet) { setDraft(d => d + (d && !d.endsWith('\n') ? ' ' : '') + snippet.text); speak(`Inserted ${name}.`); addAction(`📝 Inserted: ${name}`); }
      else speak(`No snippet named ${name}.`);
      return true;
    }
    if (lower === 'insert') {
      const snips = savedSnippetsRef.current;
      if (!snips.length) speak('No snippets saved yet.');
      else { setPendingPrompt({ kind: 'snippet-insert' }); speak(`Which snippet? You have: ${snips.map(s => s.name).join(', ')}`); }
      return true;
    }

    return false;
  }, [sendTask, speak, stopSpeaking, executeShortcutAction, copyToClipboard, readClipboard, addAction, resolvePendingPrompt, executeControl, resetWakeInactivityTimer]);

  // Keep the ref current every render
  useEffect(() => { handleVoiceCommandRef.current = handleVoiceCommand; });

  // ── Recognition: set up ONCE ───────────────────────────────────────────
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

    rec.onstart = () => setIsListening(true);

    rec.onend = () => {
      setIsListening(false);
      setInterim('');
      if (shouldListenRef.current) {
        setTimeout(() => {
          if (shouldListenRef.current) {
            try { rec.start(); } catch { shouldListenRef.current = false; }
          }
        }, 200);
      }
    };

    rec.onerror = (e: Event) => {
      const error = (e as Event & { error?: string }).error;
      setIsListening(false);
      setInterim('');
      if (error === 'aborted' || error === 'not-allowed') {
        shouldListenRef.current = false;
        setWakeWordListening(false);
        if (error === 'not-allowed') speak('Microphone access was denied. Please allow it in your browser settings.');
        return;
      }
      if (shouldListenRef.current) {
        setTimeout(() => {
          if (shouldListenRef.current) {
            try { rec.start(); } catch { shouldListenRef.current = false; }
          }
        }, 500);
      }
    };

    rec.onresult = (e: SpeechRecognitionEvent) => {
      let interimText = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          const word = r[0].transcript.trim();
          // handleVoiceCommandRef handles both wake-word mode and normal mode
          if (word && !handleVoiceCommandRef.current(word)) {
            // Only add to draft if NOT in wake word mode
            if (!wakeWordListeningRef.current) {
              setDraft(d => d + (d && !d.endsWith('\n') ? ' ' : '') + word);
            }
          }
        } else {
          // Don't show interim text in wake word mode (confusing)
          if (!wakeWordListeningRef.current) {
            interimText += r[0].transcript;
          }
        }
      }
      setInterim(interimText);
    };

    recognitionRef.current = rec;
    return () => {
      shouldListenRef.current = false;
      rec.abort();
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── Whisper: record → transcribe ──────────────────────────────────────
  const toggleWhisper = useCallback(async () => {
    if (isListening) {
      mediaRecorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4'
        : '';
      const mr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      audioChunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        setIsListening(false);
        setInterim('');
        const blob = new Blob(audioChunksRef.current, { type: mimeType || 'audio/webm' });
        if (blob.size < 1000) return; // too short, ignore
        setIsTranscribing(true);
        try {
          const fd = new FormData();
          fd.append('audio', blob, `recording.${mimeType.includes('mp4') ? 'mp4' : 'webm'}`);
          const res = await fetch('/api/whisper', { method: 'POST', body: fd });
          const { text, error } = await res.json() as { text?: string; error?: string };
          if (text?.trim()) {
            if (!handleVoiceCommandRef.current(text.trim())) {
              setDraft(d => d + (d && !d.endsWith('\n') ? ' ' : '') + text.trim());
            }
          } else {
            const msg = error?.includes('OPENAI_API_KEY')
              ? 'Whisper needs an OpenAI API key — add OPENAI_API_KEY to .env.local.'
              : 'Could not transcribe. Please try again.';
            speak(msg);
            addAction(`❌ ${msg}`, 'error');
          }
        } catch {
          speak('Transcription failed. Check your connection.');
        }
        setIsTranscribing(false);
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setIsListening(true);
    } catch {
      speak('Microphone access denied. Allow mic access in your browser settings.');
    }
  }, [isListening, speak, addAction]);

  // ── toggle ─────────────────────────────────────────────────────────────
  const toggle = () => {
    if (sttEngineRef.current === 'whisper') { toggleWhisper(); return; }
    const rec = recognitionRef.current;
    if (!rec) return;
    if (shouldListenRef.current) {
      // Manual stop
      shouldListenRef.current = false;
      rec.stop();
      // If wake word is on, re-enter wake word mode instead of going fully idle
      if (wakeWordEnabledRef.current) {
        shouldListenRef.current = true;
        setWakeWordListening(true);
        try { rec.start(); } catch { /* already running */ }
      } else {
        setWakeWordListening(false);
      }
    } else {
      // Manual start — exit wake word mode and go straight to command mode
      shouldListenRef.current = true;
      setWakeWordListening(false);
      setInterim('');
      if (wakeInactivityTimer.current) clearTimeout(wakeInactivityTimer.current);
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

  const addShortcut = () => {
    if (!newTrigger.trim()) return;
    const s: Shortcut = { id: Date.now().toString(), trigger: newTrigger.trim(), action: newAction };
    if (newAction === 'template') s.template = newTemplate;
    setShortcuts(prev => [...prev, s]);
    setNewTrigger(''); setNewTemplate('');
  };

  const popOut = () => {
    window.open('/float', 'VoxPad Float', 'width=340,height=420,menubar=no,toolbar=no,location=no,status=no,resizable=yes');
  };

  if (!supported) {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center px-6">
        <p className="text-white font-semibold">Voice not available</p>
        <p className="text-[#555] text-sm">Your browser doesn't support the Web Speech API or MediaRecorder. Use Chrome, Edge, or Safari 17+.</p>
      </div>
    );
  }

  // Derived mic state
  const micState = isTranscribing ? 'transcribing'
    : isWorking ? 'working'
    : wakeWordListening ? 'wake'
    : isListening ? 'listening'
    : 'idle';

  return (
    <div className="flex flex-col gap-4 w-full max-w-2xl mx-auto px-4">

      {/* Accessibility permission banner */}
      {controlMode && !permissionDismissed && (
        <div className="flex items-start gap-3 bg-amber-500/8 border border-amber-500/20 rounded-xl px-4 py-3">
          <span className="text-amber-400 text-sm mt-0.5">⚠</span>
          <div className="flex-1 min-w-0">
            <p className="text-amber-300/80 text-xs leading-relaxed">
              <strong className="text-amber-300">Typing into apps</strong> requires Accessibility + Automation permission in System Settings.
              Opening apps and websites works without it.{' '}
              <a href="/faq" className="underline underline-offset-2 hover:text-amber-200">Learn more →</a>
            </p>
          </div>
          <button onClick={() => setPermissionDismissed(true)} className="text-amber-500/50 hover:text-amber-400 transition-colors flex-shrink-0 text-lg leading-none">×</button>
        </div>
      )}

      {/* Permission error banner */}
      {permissionErrorDetected && (
        <div className="flex items-start gap-3 bg-red-500/8 border border-red-500/20 rounded-xl px-4 py-3">
          <span className="text-red-400 text-sm mt-0.5">🔒</span>
          <div className="flex-1 min-w-0">
            <p className="text-red-300/80 text-xs leading-relaxed mb-2">
              <strong className="text-red-300">Permission required.</strong> VoxPad needs Accessibility or Screen Recording access to complete that action.
            </p>
            <div className="flex gap-2 flex-wrap">
              <button onClick={openAccessibilitySettings}
                className="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/25 text-red-300 text-[11px] font-medium hover:bg-red-500/25 transition-all">
                Open Accessibility Settings
              </button>
              <button onClick={openScreenRecordingSettings}
                className="px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.07] text-[#555] text-[11px] hover:text-[#888] transition-all">
                Screen Recording
              </button>
            </div>
          </div>
          <button onClick={() => setPermissionErrorDetected(false)} className="text-red-500/50 hover:text-red-400 text-lg leading-none flex-shrink-0">×</button>
        </div>
      )}

      {/* Mode toggle + controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex bg-[#111118] rounded-2xl border border-white/[0.07] p-1 gap-1">
          <button onClick={() => setControlMode(true)}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${controlMode ? 'bg-violet-600 text-white shadow' : 'text-[#555] hover:text-[#888]'}`}>
            🖥 Computer Control
          </button>
          <button onClick={() => setControlMode(false)}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${!controlMode ? 'bg-violet-600 text-white shadow' : 'text-[#555] hover:text-[#888]'}`}>
            💬 Assistant
          </button>
        </div>
        <div className="flex items-center gap-2">
          {sttEngine && (
            <span className={`px-2 py-1 rounded-lg text-[10px] font-mono border flex-shrink-0 ${
              sttEngine === 'whisper'
                ? 'bg-blue-500/10 border-blue-500/20 text-blue-400'
                : 'bg-white/[0.03] border-white/[0.05] text-[#333]'
            }`}>
              {sttEngine === 'whisper' ? '✦ Whisper' : '◎ Web Speech'}
            </span>
          )}
          {agentPlatform === 'windows' && (
            <span className="px-2 py-1 rounded-lg text-[10px] font-mono border bg-sky-500/10 border-sky-500/20 text-sky-400 flex-shrink-0">
              ⊞ Windows
            </span>
          )}
          {mobileCount > 0 ? (
            <span className="px-2 py-1 rounded-lg text-[10px] font-mono border bg-green-500/10 border-green-500/20 text-green-400 flex-shrink-0 animate-pulse">
              📱 {mobileCount} mobile
            </span>
          ) : localIp ? (
            <button
              onClick={() => navigator.clipboard?.writeText(`http://${localIp}:3000/mobile`).catch(() => {})}
              title={`Open http://${localIp}:3000/mobile on your phone`}
              className="px-2 py-1 rounded-lg text-[10px] font-mono border bg-white/[0.02] border-white/[0.05] text-[#2a2a3a] hover:text-[#555] hover:border-white/[0.1] transition-all flex-shrink-0">
              📱 {localIp}
            </button>
          ) : null}
          <button onClick={popOut} title="Pop out floating mic"
            className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center text-[#444] hover:text-[#888] hover:bg-white/[0.07] transition-all">
            <PopOutIcon />
          </button>
          <button onClick={() => setShowSettings(v => !v)} title="Settings"
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all ${showSettings ? 'bg-violet-500/15 border-violet-500/30 text-violet-400' : 'bg-white/[0.04] border-white/[0.07] text-[#444] hover:text-[#888] hover:bg-white/[0.07]'}`}>
            <GearIcon />
          </button>
          <button onClick={() => setShowSnippets(v => !v)} title="Saved snippets"
            className={`relative w-9 h-9 rounded-xl border flex items-center justify-center transition-all ${showSnippets ? 'bg-violet-500/15 border-violet-500/30 text-violet-400' : 'bg-white/[0.04] border-white/[0.07] text-[#444] hover:text-[#888] hover:bg-white/[0.07]'}`}>
            <BookmarkIcon />
            {savedSnippets.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-violet-600 text-[9px] text-white flex items-center justify-center font-bold leading-none">
                {savedSnippets.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Active app context badge */}
      {controlMode && activeApp && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.05]">
          <span className="text-sm leading-none">{getAppEmoji(activeApp)}</span>
          <span className="text-xs text-[#555] font-mono truncate flex-1">{activeApp}</span>
          <span className="text-[10px] text-[#333] uppercase tracking-widest">Active</span>
          <span className="w-1.5 h-1.5 rounded-full bg-green-500/60 flex-shrink-0" />
        </div>
      )}

      {/* Settings panel */}
      {showSettings && (
        <div className="w-full rounded-2xl bg-[#0d0d16] border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.06]">
            <p className="text-xs text-[#555] font-medium uppercase tracking-widest">Settings</p>
          </div>

          {/* Wake word */}
          <div className="px-5 py-4 border-b border-white/[0.05]">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs text-[#666] font-medium">Wake Word</p>
              <button
                onClick={() => setWakeWordEnabled(v => !v)}
                className={`relative w-10 h-5 rounded-full transition-colors ${wakeWordEnabled ? 'bg-violet-600' : 'bg-white/[0.08]'}`}
                aria-label="Toggle wake word">
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${wakeWordEnabled ? 'left-[22px]' : 'left-0.5'}`} />
              </button>
            </div>
            {wakeWordEnabled && (
              <input
                value={wakeWord}
                onChange={e => setWakeWord(e.target.value)}
                placeholder="hey voxpad"
                className="w-full bg-[#111118] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-[#ddd] placeholder-[#333] focus:outline-none focus:border-violet-500/40 mb-2" />
            )}
            {sttEngine === 'whisper' ? (
              <p className="text-[11px] text-amber-400/60 leading-relaxed">
                Wake word requires Web Speech API (Chrome or Edge). Not available in this browser.
              </p>
            ) : (
              <p className="text-[11px] text-[#333] leading-relaxed">
                {wakeWordEnabled
                  ? 'VoxPad listens for your wake word and activates automatically. Background tab support limited by browser.'
                  : 'Enable to activate the mic by voice without pressing a button.'}
              </p>
            )}
          </div>

          {/* Voice */}
          <div className="px-5 py-4 border-b border-white/[0.05]">
            <p className="text-xs text-[#666] font-medium mb-3">Voice</p>
            <div className="flex gap-2 mb-3">
              {(['default','female','male'] as const).map(g => (
                <button key={g} onClick={() => pickGender(g)}
                  className={`px-4 py-2 rounded-lg text-xs font-medium capitalize transition-all border ${voiceGender === g ? 'bg-violet-600/20 border-violet-500/40 text-violet-300' : 'bg-white/[0.03] border-white/[0.06] text-[#555] hover:text-[#888]'}`}>
                  {g === 'female' ? '♀ Female' : g === 'male' ? '♂ Male' : 'Default'}
                </button>
              ))}
            </div>
            {availableVoices.length > 0 && (
              <select value={selectedVoiceName} onChange={e => { setSelectedVoiceName(e.target.value); setVoiceGender('default'); }}
                className="w-full bg-[#111118] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-[#aaa] focus:outline-none focus:border-violet-500/40">
                <option value="">System default</option>
                {availableVoices.map(v => <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>)}
              </select>
            )}
          </div>

          {/* Custom shortcuts */}
          <div className="px-5 py-4">
            <p className="text-xs text-[#666] font-medium mb-3">Custom Voice Shortcuts</p>
            {shortcuts.length > 0 && (
              <div className="flex flex-col gap-2 mb-3">
                {shortcuts.map(s => (
                  <div key={s.id} className="flex items-center gap-3 bg-[#111118] border border-white/[0.06] rounded-lg px-3 py-2">
                    <span className="font-mono text-violet-500 text-xs flex-1">"{s.trigger}"</span>
                    <span className="text-[#555] text-xs">→</span>
                    <span className="text-[#666] text-xs flex-1">{s.action === 'template' ? `insert "${s.template}"` : SHORTCUT_ACTIONS.find(a => a.value === s.action)?.label}</span>
                    <button onClick={() => setShortcuts(prev => prev.filter(x => x.id !== s.id))} className="text-[#333] hover:text-red-400 transition-colors text-base leading-none">×</button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-col gap-2">
              <input value={newTrigger} onChange={e => setNewTrigger(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addShortcut()}
                placeholder='Say this (e.g. "hey send it")'
                className="w-full bg-[#111118] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-[#ddd] placeholder-[#333] focus:outline-none focus:border-violet-500/40" />
              <div className="flex gap-2">
                <select value={newAction} onChange={e => setNewAction(e.target.value)}
                  className="flex-1 bg-[#111118] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-[#aaa] focus:outline-none focus:border-violet-500/40">
                  {SHORTCUT_ACTIONS.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                </select>
                <button onClick={addShortcut} disabled={!newTrigger.trim()}
                  className="px-4 py-2 rounded-lg bg-violet-600/20 border border-violet-500/30 text-violet-400 text-xs font-medium hover:bg-violet-600/30 transition-all disabled:opacity-30">
                  Add
                </button>
              </div>
              {newAction === 'template' && (
                <input value={newTemplate} onChange={e => setNewTemplate(e.target.value)}
                  placeholder="Text to insert into draft…"
                  className="w-full bg-[#111118] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-[#ddd] placeholder-[#333] focus:outline-none focus:border-violet-500/40" />
              )}
            </div>
          </div>
          {/* Link to full settings page */}
          <div className="px-5 py-3 border-t border-white/[0.05] flex items-center justify-between">
            <span className="text-[11px] text-[#333]">TTS speed, default mode, and more</span>
            <a href="/settings" target="_blank"
              className="text-[11px] text-violet-500 hover:text-violet-400 transition-colors font-medium">
              Full Settings →
            </a>
          </div>
        </div>
      )}

      {/* Snippets panel */}
      {showSnippets && (
        <div className="w-full rounded-2xl bg-[#0d0d16] border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
            <p className="text-xs text-[#555] font-medium uppercase tracking-widest">Saved Snippets</p>
            <span className="text-xs text-[#333]">{savedSnippets.length} saved</span>
          </div>
          {savedSnippets.length === 0 ? (
            <div className="px-5 py-6 text-center">
              <p className="text-xs text-[#333]">No snippets yet.</p>
              <p className="text-[11px] text-[#222] mt-1">Say "save this as [name]" to save your current draft.</p>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-white/[0.04]">
              {savedSnippets.map(s => (
                <div key={s.id} className="flex items-start gap-3 px-5 py-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-violet-400 font-medium mb-0.5">{s.name}</p>
                    <p className="text-xs text-[#444] truncate leading-relaxed">{s.text.slice(0, 80)}{s.text.length > 80 ? '…' : ''}</p>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <button
                      onClick={() => { setDraft(d => d + (d && !d.endsWith('\n') ? ' ' : '') + s.text); speak(`Inserted ${s.name}.`); addAction(`📝 Inserted: ${s.name}`); }}
                      className="px-3 py-1.5 rounded-lg bg-violet-600/15 border border-violet-500/25 text-violet-400 text-[11px] font-medium hover:bg-violet-600/25 transition-all">
                      Insert
                    </button>
                    <button onClick={() => setSavedSnippets(prev => prev.filter(x => x.id !== s.id))}
                      className="w-7 h-7 rounded-lg bg-white/[0.03] border border-white/[0.06] text-[#333] hover:text-red-400 hover:border-red-500/20 transition-all flex items-center justify-center text-sm leading-none">
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pending prompt banner */}
      {pendingPrompt && (
        <div className="flex items-center gap-3 bg-violet-500/8 border border-violet-500/20 rounded-xl px-4 py-3">
          <span className="text-violet-400 text-base animate-pulse">●</span>
          <p className="flex-1 text-violet-300/80 text-xs leading-relaxed">
            {pendingPrompt.kind === 'snippet-name'
              ? 'What should I call this snippet? Speak the name now.'
              : 'Which snippet? Speak the name now.'}
          </p>
          <button onClick={() => setPendingPrompt(null)} className="text-violet-500/50 hover:text-violet-400 text-lg leading-none flex-shrink-0">×</button>
        </div>
      )}

      {/* Action log */}
      {controlMode && actionLog.length > 0 && (
        <div className="w-full rounded-2xl bg-[#0a0a10] border border-violet-500/20 p-4">
          <p className="text-xs text-violet-500 font-medium tracking-widest uppercase mb-3">
            {isWorking ? '⚡ Working…' : '✓ Completed'}
          </p>
          <div className="flex flex-col gap-1.5">
            {actionLog.map((a, i) => (
              a.kind === 'error' ? (
                <div key={`${i}-${a.ts}`} className="flex items-center gap-2 px-3 py-2 -mx-1 rounded-lg bg-red-500/[0.07] border border-red-500/15">
                  <span className="text-red-400 text-xs flex-shrink-0">❌</span>
                  <p className="text-xs text-red-300/80 leading-relaxed flex-1">{a.text}</p>
                  {a.retryTask && (
                    <button onClick={() => sendTask(a.retryTask!)}
                      className="px-2.5 py-1 rounded-md bg-violet-600/20 border border-violet-500/30 text-violet-400 text-[10px] font-semibold hover:bg-violet-600/30 transition-all flex-shrink-0 whitespace-nowrap">
                      Retry
                    </button>
                  )}
                </div>
              ) : a.kind === 'click' ? (
                <div key={`${i}-${a.ts}`} className="click-flash flex items-center gap-2 px-2 py-1 -mx-2">
                  <span className="text-yellow-400 text-xs flex-shrink-0">🎯</span>
                  <p className="text-xs text-yellow-300 font-mono leading-relaxed font-medium">{a.text}</p>
                </div>
              ) : a.kind === 'screen' ? (
                <div key={`${i}-${a.ts}`} className="flex items-start gap-2 px-2 py-1 -mx-2 rounded-md bg-blue-500/[0.07] border border-blue-500/20">
                  <span className="text-blue-400 text-xs flex-shrink-0 mt-0.5">👁</span>
                  <p className="text-xs text-blue-300 font-mono leading-relaxed">{a.text}</p>
                </div>
              ) : (
                <p key={i} className="text-xs text-[#555] font-mono leading-relaxed">{a.text}</p>
              )
            ))}
          </div>
        </div>
      )}

      {/* Conversation */}
      {messages.length > 0 && (
        <div className="w-full rounded-2xl bg-[#111118] border border-white/[0.07] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-white/[0.06]">
            <span className="text-xs text-[#444] font-medium tracking-widest uppercase">{controlMode ? 'Activity' : 'Conversation'}</span>
            <button onClick={() => { setMessages([]); setActionLog([]); stopSpeaking(); }} className="text-xs text-[#333] hover:text-[#666] transition-colors">Clear</button>
          </div>
          <div className="flex flex-col gap-3 p-5 max-h-64 overflow-y-auto">
            {messages.map((msg, i) => (
              <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.role === 'assistant' && (
                  <div className="w-6 h-6 rounded-full bg-violet-600/20 border border-violet-500/20 flex items-center justify-center flex-shrink-0 mt-1">
                    <span className="text-violet-400 text-[10px] font-bold">V</span>
                  </div>
                )}
                <div className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user' ? 'bg-violet-600/20 border border-violet-500/20 text-[#c8bef0]' : 'bg-white/[0.04] border border-white/[0.06] text-[#bbb]'
                }`}>
                  {msg.content || (
                    <span className="flex gap-1 items-center py-0.5">
                      {[0,150,300].map(d => <span key={d} className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay:`${d}ms` }} />)}
                    </span>
                  )}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        </div>
      )}

      {/* Mic + wake word status */}
      <div className="flex flex-col items-center gap-3 py-2">

        {/* Wake word status pill — visible when enabled */}
        {wakeWordEnabled && (
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-medium border transition-all ${
            wakeWordListening
              ? 'bg-violet-500/10 border-violet-500/25 text-violet-400'
              : 'bg-white/[0.03] border-white/[0.05] text-[#333]'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${wakeWordListening ? 'bg-violet-400 animate-pulse' : 'bg-[#2a2a3a]'}`} />
            {wakeWordListening ? `Say "${wakeWord}"` : 'Wake word ready'}
          </div>
        )}

        <div className="relative flex items-center justify-center">
          {/* Pulse rings */}
          {micState === 'listening' && (
            <>
              <span className="pulse-ring absolute w-28 h-28 rounded-full bg-violet-500/20" />
              <span className="pulse-ring absolute w-28 h-28 rounded-full bg-violet-500/10" style={{ animationDelay:'0.5s' }} />
            </>
          )}
          {micState === 'wake' && (
            <span className="pulse-ring absolute w-28 h-28 rounded-full bg-violet-800/20" style={{ animationDuration:'2s' }} />
          )}

          <button onClick={toggle} disabled={isTranscribing || isWorking}
            aria-label={isListening && !wakeWordListening ? 'Stop listening' : 'Start listening'}
            className={`relative z-10 w-24 h-24 rounded-full flex items-center justify-center transition-all duration-300 shadow-xl
              ${micState === 'listening'
                ? 'bg-gradient-to-br from-violet-500 to-purple-700 scale-105'
                : micState === 'wake'
                ? 'bg-gradient-to-br from-violet-900/60 to-purple-900/50 border border-violet-700/30 scale-100'
                : micState === 'working' || micState === 'transcribing'
                ? 'bg-gradient-to-br from-amber-500/30 to-orange-600/30 border border-amber-500/30'
                : 'bg-gradient-to-br from-[#1a1a28] to-[#252535] hover:from-violet-600/30 hover:to-purple-700/30 border border-white/[0.08] hover:border-violet-500/40'}`}>
            {micState === 'listening' ? <Waveform />
              : micState === 'wake' ? <WakeIcon />
              : micState === 'working' || micState === 'transcribing' ? <Spinner />
              : <MicIcon />}
          </button>
        </div>

        <p className={`text-xs font-medium tracking-widest uppercase ${
          micState === 'transcribing' ? 'text-amber-400'
          : micState === 'working'    ? 'text-amber-400'
          : micState === 'wake'       ? 'text-violet-600'
          : isSpeaking                ? 'text-green-400'
          : micState === 'listening'  ? (pendingPrompt ? 'text-violet-300' : 'text-violet-400')
          : 'text-[#333]'
        }`}>
          {micState === 'transcribing' ? 'Transcribing…'
            : micState === 'working'   ? 'Working on it…'
            : micState === 'wake'      ? `Say "${wakeWord}"…`
            : isSpeaking               ? 'Speaking…'
            : micState === 'listening' ? (sttEngine === 'whisper' ? 'Recording… tap to stop' : pendingPrompt ? 'Waiting for your answer…' : 'Listening…')
            : 'Tap to speak'}
        </p>
      </div>

      {/* Draft */}
      <div className="w-full rounded-2xl bg-[#111118] border border-white/[0.07] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/[0.06]">
          <span className="text-xs text-[#333] font-medium tracking-widest uppercase">
            {pendingPrompt ? 'Speak your answer' : wakeWordListening ? 'Wake word mode' : controlMode ? 'Voice command' : 'Your message'}
          </span>
          <span className="text-xs text-[#2a2a3a]">{draft.split(/\s+/).filter(Boolean).length}w</span>
        </div>
        <div className="min-h-24 max-h-36 overflow-y-auto p-5 text-base leading-relaxed whitespace-pre-wrap" aria-live="polite">
          {draft || interim ? (
            <><span className="text-[#e0e0f0]">{draft}</span>{draft && interim && ' '}<span className="text-[#333] italic">{interim}</span></>
          ) : (
            <span className="text-[#222] italic text-sm">
              {isTranscribing
                ? 'Transcribing with Whisper…'
                : pendingPrompt
                ? (pendingPrompt.kind === 'snippet-name' ? 'Speak the snippet name…' : 'Speak the snippet name to insert…')
                : wakeWordListening
                ? `Listening for "${wakeWord}"…`
                : sttEngine === 'whisper'
                ? (isListening ? 'Recording… tap the mic to stop' : 'Tap mic to record, then release to transcribe')
                : controlMode
                ? 'Say "click [name]", "scroll down", or any Mac command'
                : 'Speak your message, then say "send"'}
            </span>
          )}
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex gap-3">
        <button onClick={() => sendTask(draft)} disabled={!draft.trim() || isWorking}
          className="flex-1 flex items-center justify-center gap-2 py-4 rounded-xl bg-violet-600 hover:bg-violet-500 active:scale-95 text-white font-semibold text-base transition-all disabled:opacity-30 disabled:cursor-not-allowed shadow-lg shadow-violet-900/30">
          {isWorking ? <><Spinner /> Working…</> : controlMode ? <><span>🖥</span> Execute</> : <><SendIcon /> Send</>}
        </button>
        <button onClick={() => { setDraft(''); setInterim(''); }} disabled={!draft && !interim}
          className="px-5 py-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.07] active:scale-95 text-[#666] transition-all disabled:opacity-20 border border-white/[0.06]">
          <TrashIcon />
        </button>
        <button onClick={() => { setTtsEnabled(v => !v); if (isSpeaking) stopSpeaking(); }}
          className={`px-5 py-4 rounded-xl text-sm font-medium transition-all border ${ttsEnabled ? 'bg-green-500/10 border-green-500/20 text-green-400' : 'bg-white/[0.03] border-white/[0.06] text-[#444]'}`}>
          {ttsEnabled ? <SpeakerOn /> : <SpeakerOff />}
        </button>
        {isSpeaking && (
          <button onClick={stopSpeaking} className="px-5 py-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 transition-all"><StopIcon /></button>
        )}
      </div>

      {/* Voice commands reference */}
      <div className="w-full rounded-2xl bg-[#0a0a0f] border border-white/[0.04] p-5">
        <p className="text-xs text-[#222] font-medium tracking-widest uppercase mb-3">Voice Commands</p>
        <div className="grid grid-cols-2 gap-y-2.5 gap-x-4">
          {[
            { cmd: '"send"',                  desc: 'Execute / submit' },
            { cmd: '"click [name]"',           desc: 'Click element directly' },
            { cmd: '"right click [name]"',     desc: 'Context menu' },
            { cmd: '"double click [name]"',    desc: 'Double-click element' },
            { cmd: '"scroll down/up"',         desc: 'Scroll the page' },
            { cmd: '"scroll to top/bottom"',   desc: 'Jump to edge' },
            { cmd: '"read my screen"',         desc: 'Describe screen (AI)' },
            { cmd: '"fill this form"',         desc: 'Auto-fill form fields' },
            { cmd: '"stop talking"',           desc: 'Mute readback' },
            { cmd: '"clear"',                  desc: 'Wipe text box' },
            { cmd: '"repeat"',                 desc: 'Replay response' },
            { cmd: '"start over"',             desc: 'Clear conversation' },
            { cmd: '"copy that"',              desc: 'Copy draft to clipboard' },
            { cmd: '"paste that"',             desc: 'Paste clipboard to draft' },
            { cmd: '"read my clipboard"',      desc: 'Speak clipboard contents' },
            { cmd: '"save this as [name]"',    desc: 'Save draft as snippet' },
            { cmd: '"insert [name]"',          desc: 'Insert saved snippet' },
            { cmd: '"add event [title]"',       desc: 'Add to Calendar' },
            { cmd: '"remind me to [task]"',     desc: 'Create Reminder' },
            { cmd: '"send email to [person]"',  desc: 'Open Mail compose' },
            { cmd: '"send message to [name]"',  desc: 'Send iMessage (confirms)' },
            ...shortcuts.map(s => ({ cmd: `"${s.trigger}"`, desc: s.action === 'template' ? 'insert text' : SHORTCUT_ACTIONS.find(a => a.value === s.action)?.label ?? s.action })),
          ].map(({ cmd, desc }) => (
            <div key={cmd} className="flex flex-col gap-0.5">
              <span className="font-mono text-violet-600 text-xs">{cmd}</span>
              <span className="text-[#333] text-xs">{desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Icons ──────────────────────────────────────────────────────────────────
function MicIcon() {
  return <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#555" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="8" y1="22" x2="16" y2="22"/></svg>;
}
function WakeIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6d28d9" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/><circle cx="12" cy="12" r="4"/></svg>;
}
function Waveform() {
  return <div className="flex items-center gap-[3px]">{[12,22,30,36,30,22,12,8].map((h,i)=><span key={i} className="wave-bar block w-[3px] rounded-full bg-white" style={{height:h}}/>)}</div>;
}
function Spinner() {
  return <svg className="animate-spin w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>;
}
function SendIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>;
}
function TrashIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>;
}
function SpeakerOn() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>;
}
function SpeakerOff() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>;
}
function StopIcon() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>;
}
function GearIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>;
}
function PopOutIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>;
}
function BookmarkIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>;
}
