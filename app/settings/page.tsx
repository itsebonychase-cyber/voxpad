'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';

interface Shortcut { id: string; trigger: string; action: string; template?: string; }
interface SavedSnippet { id: string; name: string; text: string; }

interface Settings {
  voiceGender: 'default' | 'female' | 'male';
  selectedVoiceName: string;
  shortcuts: Shortcut[];
  permissionDismissed: boolean;
  wakeWordEnabled: boolean;
  wakeWord: string;
  ttsEnabled: boolean;
  ttsSpeed: number;
  defaultMode: 'control' | 'chat';
}

const DEFAULT_SETTINGS: Settings = {
  voiceGender: 'default',
  selectedVoiceName: '',
  shortcuts: [],
  permissionDismissed: false,
  wakeWordEnabled: false,
  wakeWord: 'hey voxpad',
  ttsEnabled: true,
  ttsSpeed: 1.05,
  defaultMode: 'control',
};

const SHORTCUT_ACTIONS = [
  { value: 'send',     label: 'Submit / Execute' },
  { value: 'clear',    label: 'Clear draft' },
  { value: 'repeat',   label: 'Repeat last response' },
  { value: 'stop',     label: 'Stop speaking' },
  { value: 'reset',    label: 'Clear conversation' },
  { value: 'template', label: 'Insert text snippet' },
];

const FEMALE_VOICES = ['Samantha', 'Karen', 'Victoria', 'Moira', 'Tessa', 'Fiona', 'Ava', 'Susan', 'Zoe', 'Kate'];
const MALE_VOICES   = ['Alex', 'Daniel', 'Tom', 'Fred', 'Ralph', 'Bruce', 'Nathan', 'Oliver', 'Rishi'];

export default function SettingsPage() {
  const [settings, setSettings]           = useState<Settings>(DEFAULT_SETTINGS);
  const [snippets, setSnippets]           = useState<SavedSnippet[]>([]);
  const [voices, setVoices]               = useState<SpeechSynthesisVoice[]>([]);
  const [saved, setSaved]                 = useState(false);
  const [testPlaying, setTestPlaying]     = useState(false);
  const [newTrigger, setNewTrigger]       = useState('');
  const [newAction, setNewAction]         = useState('send');
  const [newTemplate, setNewTemplate]     = useState('');
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Load ───────────────────────────────────────────────────────────────
  useEffect(() => {
    try {
      const raw = localStorage.getItem('voxpad-settings');
      if (raw) setSettings(s => ({ ...s, ...JSON.parse(raw) }));
    } catch {}
    try {
      const raw = localStorage.getItem('voxpad-snippets');
      if (raw) setSnippets(JSON.parse(raw));
    } catch {}

    const loadVoices = () => {
      const v = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
      setVoices(v);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }, []);

  // ── Auto-save with flash ───────────────────────────────────────────────
  const persist = useCallback((next: Settings) => {
    try { localStorage.setItem('voxpad-settings', JSON.stringify(next)); } catch {}
    setSaved(true);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => setSaved(false), 1800);
  }, []);

  const update = useCallback(<K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings(prev => {
      const next = { ...prev, [key]: value };
      persist(next);
      return next;
    });
  }, [persist]);

  const saveSnippets = useCallback((next: SavedSnippet[]) => {
    setSnippets(next);
    try { localStorage.setItem('voxpad-snippets', JSON.stringify(next)); } catch {}
  }, []);

  // ── TTS preview ────────────────────────────────────────────────────────
  const testVoice = useCallback(() => {
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance("Hey there, VoxPad is ready to help.");
    utt.rate = settings.ttsSpeed;
    const voice = voices.find(v => v.name === settings.selectedVoiceName);
    if (voice) utt.voice = voice;
    utt.onstart = () => setTestPlaying(true);
    utt.onend   = () => setTestPlaying(false);
    utt.onerror = () => setTestPlaying(false);
    window.speechSynthesis.speak(utt);
  }, [settings.ttsSpeed, settings.selectedVoiceName, voices]);

  const addShortcut = () => {
    if (!newTrigger.trim()) return;
    const s: Shortcut = { id: Date.now().toString(), trigger: newTrigger.trim(), action: newAction };
    if (newAction === 'template') s.template = newTemplate;
    const next = { ...settings, shortcuts: [...settings.shortcuts, s] };
    setSettings(next);
    persist(next);
    setNewTrigger(''); setNewTemplate('');
  };

  const removeShortcut = (id: string) => {
    const next = { ...settings, shortcuts: settings.shortcuts.filter(s => s.id !== id) };
    setSettings(next);
    persist(next);
  };

  const openSystem = async (panel: string) => {
    await fetch('/api/open-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ panel }),
    }).catch(() => {});
  };

  return (
    <div className="min-h-screen bg-[#07070e] text-[#f0f0f5]">

      {/* Nav */}
      <div className="sticky top-0 z-10 bg-[#07070e]/90 backdrop-blur border-b border-white/[0.06] px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/" className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center text-[#555] hover:text-[#888] transition-colors">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M12 5l-7 7 7 7"/>
            </svg>
          </Link>
          <h1 className="text-sm font-semibold text-white">Settings</h1>
        </div>
        <span className={`text-[11px] font-medium transition-all duration-300 ${saved ? 'text-green-400' : 'text-transparent'}`}>
          ✓ Saved
        </span>
      </div>

      <div className="max-w-xl mx-auto px-4 py-6 flex flex-col gap-5">

        {/* ── Wake Word ──────────────────────────────────────────────────── */}
        <Section title="Wake Word">
          <Row label="Enable wake word" hint="Activate mic by voice without pressing a button">
            <Toggle value={settings.wakeWordEnabled} onChange={v => update('wakeWordEnabled', v)} />
          </Row>
          {settings.wakeWordEnabled && (
            <>
              <div className="mt-3">
                <label className="text-xs text-[#555] mb-1.5 block">Wake phrase</label>
                <input
                  value={settings.wakeWord}
                  onChange={e => update('wakeWord', e.target.value)}
                  placeholder="hey voxpad"
                  className="w-full bg-[#111118] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-[#ddd] placeholder-[#333] focus:outline-none focus:border-violet-500/40"
                />
              </div>
              <p className="text-[11px] text-[#333] mt-2 leading-relaxed">
                VoxPad listens continuously for this phrase, then switches to command mode for 15 seconds. Background tab support is limited by browser.
              </p>
            </>
          )}
        </Section>

        {/* ── Voice & TTS ────────────────────────────────────────────────── */}
        <Section title="Voice & Speech">
          <Row label="Text-to-speech readback">
            <Toggle value={settings.ttsEnabled} onChange={v => update('ttsEnabled', v)} />
          </Row>

          {settings.ttsEnabled && (
            <>
              <div className="mt-4">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs text-[#555]">Speed</label>
                  <span className="text-xs text-violet-400 font-mono">{settings.ttsSpeed.toFixed(2)}×</span>
                </div>
                <input
                  type="range" min="0.7" max="1.6" step="0.05"
                  value={settings.ttsSpeed}
                  onChange={e => update('ttsSpeed', parseFloat(e.target.value))}
                  className="w-full accent-violet-500"
                />
                <div className="flex justify-between text-[10px] text-[#333] mt-1">
                  <span>0.7× Slow</span><span>1.0× Normal</span><span>1.6× Fast</span>
                </div>
              </div>

              <div className="mt-4">
                <label className="text-xs text-[#555] mb-2 block">Voice gender</label>
                <div className="flex gap-2">
                  {(['default', 'female', 'male'] as const).map(g => (
                    <button key={g} onClick={() => {
                      update('voiceGender', g);
                      if (g === 'default') { update('selectedVoiceName', ''); return; }
                      const names = g === 'female' ? FEMALE_VOICES : MALE_VOICES;
                      const match = voices.find(v => names.some(n => v.name.includes(n)));
                      if (match) update('selectedVoiceName', match.name);
                    }}
                      className={`px-4 py-2 rounded-lg text-xs font-medium capitalize transition-all border ${
                        settings.voiceGender === g
                          ? 'bg-violet-600/20 border-violet-500/40 text-violet-300'
                          : 'bg-white/[0.03] border-white/[0.06] text-[#555] hover:text-[#888]'
                      }`}>
                      {g === 'female' ? '♀ Female' : g === 'male' ? '♂ Male' : 'Default'}
                    </button>
                  ))}
                </div>
              </div>

              {voices.length > 0 && (
                <div className="mt-3">
                  <label className="text-xs text-[#555] mb-1.5 block">Specific voice</label>
                  <select value={settings.selectedVoiceName}
                    onChange={e => { update('selectedVoiceName', e.target.value); update('voiceGender', 'default'); }}
                    className="w-full bg-[#111118] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-[#aaa] focus:outline-none focus:border-violet-500/40">
                    <option value="">System default</option>
                    {voices.map(v => <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>)}
                  </select>
                </div>
              )}

              <button onClick={testVoice} disabled={testPlaying}
                className="mt-3 px-4 py-2 rounded-lg bg-violet-600/15 border border-violet-500/25 text-violet-400 text-xs font-medium hover:bg-violet-600/25 transition-all disabled:opacity-40">
                {testPlaying ? '🔊 Playing…' : '▶ Preview voice'}
              </button>
            </>
          )}
        </Section>

        {/* ── Default Mode ───────────────────────────────────────────────── */}
        <Section title="Default Mode">
          <p className="text-xs text-[#444] mb-3">Which mode opens when you launch VoxPad.</p>
          <div className="flex gap-2">
            {(['control', 'chat'] as const).map(m => (
              <button key={m} onClick={() => update('defaultMode', m)}
                className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all border ${
                  settings.defaultMode === m
                    ? 'bg-violet-600 border-violet-500 text-white'
                    : 'bg-white/[0.03] border-white/[0.06] text-[#555] hover:text-[#888]'
                }`}>
                {m === 'control' ? '🖥 Computer Control' : '💬 Assistant'}
              </button>
            ))}
          </div>
        </Section>

        {/* ── Voice Shortcuts ────────────────────────────────────────────── */}
        <Section title="Voice Shortcuts">
          <p className="text-xs text-[#444] mb-3">Custom phrases that trigger specific actions instantly.</p>

          {settings.shortcuts.length > 0 && (
            <div className="flex flex-col gap-2 mb-4">
              {settings.shortcuts.map(s => (
                <div key={s.id} className="flex items-center gap-3 bg-[#111118] border border-white/[0.06] rounded-xl px-4 py-2.5">
                  <span className="font-mono text-violet-500 text-xs flex-1 truncate">"{s.trigger}"</span>
                  <span className="text-[#333] text-xs">→</span>
                  <span className="text-[#555] text-xs flex-1 truncate">
                    {s.action === 'template' ? `insert "${s.template}"` : SHORTCUT_ACTIONS.find(a => a.value === s.action)?.label}
                  </span>
                  <button onClick={() => removeShortcut(s.id)}
                    className="text-[#333] hover:text-red-400 transition-colors text-base leading-none flex-shrink-0">×</button>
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
        </Section>

        {/* ── Saved Snippets ─────────────────────────────────────────────── */}
        <Section title="Saved Snippets">
          {snippets.length === 0 ? (
            <p className="text-xs text-[#333] py-2">No snippets saved yet. Say "save this as [name]" in the main app.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {snippets.map(s => (
                <div key={s.id} className="flex items-start gap-3 bg-[#111118] border border-white/[0.06] rounded-xl px-4 py-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-violet-400 font-medium mb-0.5">{s.name}</p>
                    <p className="text-xs text-[#444] leading-relaxed truncate">{s.text.slice(0, 100)}{s.text.length > 100 ? '…' : ''}</p>
                  </div>
                  <button onClick={() => saveSnippets(snippets.filter(x => x.id !== s.id))}
                    className="text-[#333] hover:text-red-400 transition-colors text-base leading-none flex-shrink-0 mt-0.5">×</button>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* ── Permissions ────────────────────────────────────────────────── */}
        <Section title="macOS Permissions">
          <p className="text-xs text-[#444] mb-3">VoxPad needs these to control your computer.</p>
          <div className="flex flex-col gap-2">
            {[
              { panel: 'accessibility',    label: 'Accessibility',     desc: 'Required to click UI elements and type text' },
              { panel: 'screen-recording', label: 'Screen Recording',  desc: 'Required for "read my screen" vision commands' },
              { panel: 'microphone',       label: 'Microphone',        desc: 'Required for voice input' },
              { panel: 'automation',       label: 'Automation',        desc: 'Required to control apps via AppleScript' },
            ].map(({ panel, label, desc }) => (
              <button key={panel} onClick={() => openSystem(panel)}
                className="flex items-center gap-3 w-full bg-[#111118] border border-white/[0.06] hover:border-white/[0.1] rounded-xl px-4 py-3 text-left transition-all group">
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-[#ccc] font-medium group-hover:text-white transition-colors">{label}</p>
                  <p className="text-[11px] text-[#333] mt-0.5">{desc}</p>
                </div>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                  <polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
                </svg>
              </button>
            ))}
          </div>
        </Section>

        {/* ── About ──────────────────────────────────────────────────────── */}
        <Section title="About">
          <div className="flex flex-col gap-2 text-xs text-[#333]">
            <div className="flex justify-between"><span>Version</span><span className="font-mono text-[#555]">1.0.0</span></div>
            <div className="flex justify-between"><span>Engine</span><span className="font-mono text-[#555]">Claude Opus 4.7</span></div>
            <div className="flex justify-between"><span>Platform</span><span className="font-mono text-[#555]">macOS / Web</span></div>
          </div>
          <div className="flex gap-2 mt-4">
            <a href="/" className="flex-1 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold text-center transition-all">
              Back to VoxPad
            </a>
            <a href="/float" target="_blank"
              className="px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.06] text-[#555] text-xs hover:text-[#888] transition-all text-center">
              Float
            </a>
            <a href="/mobile" target="_blank"
              className="px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.06] text-[#555] text-xs hover:text-[#888] transition-all text-center">
              Mobile
            </a>
          </div>
          <button
            onClick={() => { try { localStorage.removeItem('voxpad-onboarded'); } catch {} window.location.href = '/onboarding'; }}
            className="mt-3 w-full py-2.5 rounded-xl bg-white/[0.02] border border-white/[0.05] text-[#333] text-xs hover:text-[#555] hover:border-white/[0.08] transition-all">
            ↺ Restart onboarding wizard
          </button>
        </Section>

      </div>
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="w-full rounded-2xl bg-[#0d0d16] border border-white/[0.08] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-white/[0.06]">
        <p className="text-xs font-semibold text-[#555] uppercase tracking-widest">{title}</p>
      </div>
      <div className="px-5 py-4">{children}</div>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex-1 min-w-0">
        <p className="text-sm text-[#ccc]">{label}</p>
        {hint && <p className="text-[11px] text-[#333] mt-0.5">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!value)}
      className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${value ? 'bg-violet-600' : 'bg-white/[0.08]'}`}>
      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${value ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}
