'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';

const FEMALE_VOICES = ['Samantha', 'Karen', 'Victoria', 'Moira', 'Tessa', 'Fiona', 'Ava', 'Susan', 'Zoe', 'Kate'];
const MALE_VOICES   = ['Alex', 'Daniel', 'Tom', 'Fred', 'Ralph', 'Bruce', 'Nathan', 'Oliver', 'Rishi'];

const TOTAL_STEPS = 5;

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep]               = useState(0);
  const [direction, setDirection]     = useState<'forward' | 'back'>('forward');
  const [animating, setAnimating]     = useState(false);

  // Mic step
  const [micState, setMicState]       = useState<'idle' | 'requesting' | 'granted' | 'denied'>('idle');

  // Permissions step
  const [accOpened, setAccOpened]     = useState(false);
  const [scrOpened, setScrOpened]     = useState(false);

  // Prefs step
  const [voices, setVoices]           = useState<SpeechSynthesisVoice[]>([]);
  const [voiceGender, setVoiceGender] = useState<'default' | 'female' | 'male'>('default');
  const [selectedVoice, setSelectedVoice] = useState('');
  const [defaultMode, setDefaultMode] = useState<'control' | 'chat'>('control');
  const [wakeWordEnabled, setWakeWordEnabled] = useState(false);
  const [wakeWord, setWakeWord]       = useState('hey voxpad');
  const [testPlaying, setTestPlaying] = useState(false);
  const hasSavedRef = useRef(false);

  useEffect(() => {
    const load = () => {
      const v = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
      setVoices(v);
    };
    load();
    window.speechSynthesis.onvoiceschanged = load;
  }, []);

  const navigate = useCallback((nextStep: number, dir: 'forward' | 'back') => {
    if (animating) return;
    setAnimating(true);
    setDirection(dir);
    setTimeout(() => {
      setStep(nextStep);
      setAnimating(false);
    }, 220);
  }, [animating]);

  const next = useCallback(() => navigate(Math.min(step + 1, TOTAL_STEPS - 1), 'forward'), [step, navigate]);
  const back = useCallback(() => navigate(Math.max(step - 1, 0), 'back'), [step, navigate]);

  const requestMic = useCallback(async () => {
    setMicState('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(t => t.stop());
      setMicState('granted');
    } catch {
      setMicState('denied');
    }
  }, []);

  const openSystem = async (panel: string) => {
    await fetch('/api/open-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ panel }),
    }).catch(() => {});
  };

  const pickGender = (gender: 'default' | 'female' | 'male') => {
    setVoiceGender(gender);
    if (gender === 'default') { setSelectedVoice(''); return; }
    const names = gender === 'female' ? FEMALE_VOICES : MALE_VOICES;
    const match = voices.find(v => names.some(n => v.name.includes(n)));
    if (match) setSelectedVoice(match.name);
  };

  const testVoice = () => {
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance("VoxPad is ready. Let's go.");
    const voice = voices.find(v => v.name === selectedVoice);
    if (voice) utt.voice = voice;
    utt.onstart = () => setTestPlaying(true);
    utt.onend   = () => setTestPlaying(false);
    utt.onerror = () => setTestPlaying(false);
    window.speechSynthesis.speak(utt);
  };

  const finish = useCallback(() => {
    if (hasSavedRef.current) return;
    hasSavedRef.current = true;

    try {
      const existing = JSON.parse(localStorage.getItem('voxpad-settings') ?? '{}');
      localStorage.setItem('voxpad-settings', JSON.stringify({
        ...existing,
        voiceGender,
        selectedVoiceName: selectedVoice,
        defaultMode,
        wakeWordEnabled,
        wakeWord,
        ttsEnabled: true,
        ttsSpeed: 1.05,
      }));
      localStorage.setItem('voxpad-onboarded', '1');
    } catch {}

    router.replace('/');
  }, [voiceGender, selectedVoice, defaultMode, wakeWordEnabled, wakeWord, router]);

  const skip = useCallback(() => {
    try { localStorage.setItem('voxpad-onboarded', '1'); } catch {}
    router.replace('/');
  }, [router]);

  // ── Step content ───────────────────────────────────────────────────────
  const steps = [
    // 0: Welcome
    <StepWelcome key="welcome" onNext={next} onSkip={skip} />,

    // 1: Microphone
    <StepMic key="mic" micState={micState} onRequest={requestMic} onNext={next} onBack={back} />,

    // 2: Permissions
    <StepPermissions key="perms"
      accOpened={accOpened} scrOpened={scrOpened}
      onOpenAcc={() => { openSystem('accessibility');    setAccOpened(true); }}
      onOpenScr={() => { openSystem('screen-recording'); setScrOpened(true); }}
      onNext={next} onBack={back} />,

    // 3: Voice & Mode
    <StepPrefs key="prefs"
      voices={voices} voiceGender={voiceGender} selectedVoice={selectedVoice}
      defaultMode={defaultMode} wakeWordEnabled={wakeWordEnabled} wakeWord={wakeWord}
      testPlaying={testPlaying}
      onPickGender={pickGender} onSelectVoice={setSelectedVoice}
      onTestVoice={testVoice}
      onSetMode={setDefaultMode}
      onToggleWake={() => setWakeWordEnabled(v => !v)}
      onSetWakeWord={setWakeWord}
      onNext={next} onBack={back} />,

    // 4: Done
    <StepDone key="done"
      voiceGender={voiceGender} defaultMode={defaultMode} wakeWordEnabled={wakeWordEnabled}
      onFinish={finish} onBack={back} />,
  ];

  return (
    <div className="min-h-screen bg-[#07070e] text-[#f0f0f5] flex flex-col items-center justify-center px-4 py-8">

      {/* Progress dots */}
      <div className="flex items-center gap-2 mb-10">
        {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
          <div key={i} className={`rounded-full transition-all duration-300 ${
            i === step ? 'w-6 h-2 bg-violet-500' : i < step ? 'w-2 h-2 bg-violet-800' : 'w-2 h-2 bg-white/[0.08]'
          }`} />
        ))}
      </div>

      {/* Step card */}
      <div className={`w-full max-w-md transition-all duration-200 ${
        animating
          ? direction === 'forward' ? 'opacity-0 translate-x-4' : 'opacity-0 -translate-x-4'
          : 'opacity-100 translate-x-0'
      }`}>
        {steps[step]}
      </div>

      {/* Skip */}
      {step < TOTAL_STEPS - 1 && (
        <button onClick={skip} className="mt-8 text-[11px] text-[#222] hover:text-[#444] transition-colors">
          Skip setup
        </button>
      )}
    </div>
  );
}

// ── Step components ────────────────────────────────────────────────────────

function StepWelcome({ onNext, onSkip }: { onNext: () => void; onSkip: () => void }) {
  return (
    <Card>
      <div className="flex flex-col items-center text-center gap-6">
        <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-violet-500 to-purple-800 flex items-center justify-center shadow-2xl shadow-violet-900/50">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="2" width="6" height="11" rx="3"/>
            <path d="M5 10a7 7 0 0 0 14 0"/>
            <line x1="12" y1="19" x2="12" y2="22"/>
            <line x1="8" y1="22" x2="16" y2="22"/>
          </svg>
        </div>

        <div>
          <h1 className="text-2xl font-bold text-white mb-2">Welcome to VoxPad</h1>
          <p className="text-[#555] text-sm leading-relaxed">Control your Mac entirely by voice. Open apps, click buttons, write emails, and more — completely hands-free.</p>
        </div>

        <div className="w-full flex flex-col gap-2 text-left">
          {[
            { icon: '🖥', text: 'Control any app on your Mac' },
            { icon: '💬', text: 'Chat with an AI assistant' },
            { icon: '📱', text: 'Use your phone as a remote mic' },
            { icon: '⌨', text: 'Wake word, shortcuts & snippets' },
          ].map(({ icon, text }) => (
            <div key={text} className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.05]">
              <span className="text-base">{icon}</span>
              <span className="text-xs text-[#888]">{text}</span>
            </div>
          ))}
        </div>

        <button onClick={onNext}
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-violet-600 to-purple-700 hover:from-violet-500 hover:to-purple-600 text-white font-semibold text-base transition-all shadow-lg shadow-violet-900/30 active:scale-[0.98]">
          Get Started →
        </button>
      </div>
    </Card>
  );
}

function StepMic({ micState, onRequest, onNext, onBack }: {
  micState: 'idle' | 'requesting' | 'granted' | 'denied';
  onRequest: () => void; onNext: () => void; onBack: () => void;
}) {
  return (
    <Card>
      <StepHeader step={2} title="Microphone Access" subtitle="VoxPad needs your microphone to hear your voice commands." onBack={onBack} />

      <div className="flex flex-col items-center gap-5 mt-6">
        <div className={`w-20 h-20 rounded-full flex items-center justify-center transition-all ${
          micState === 'granted' ? 'bg-green-500/20 border-2 border-green-500/40'
          : micState === 'denied' ? 'bg-red-500/15 border-2 border-red-500/30'
          : 'bg-violet-500/10 border-2 border-violet-500/20'
        }`}>
          {micState === 'granted' ? (
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          ) : micState === 'denied' ? (
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          ) : (
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="2" width="6" height="11" rx="3"/>
              <path d="M5 10a7 7 0 0 0 14 0"/>
              <line x1="12" y1="19" x2="12" y2="22"/>
            </svg>
          )}
        </div>

        {micState === 'granted' && (
          <div className="text-center">
            <p className="text-green-400 font-semibold text-sm">Microphone access granted!</p>
            <p className="text-[#444] text-xs mt-1">VoxPad can now hear your voice.</p>
          </div>
        )}
        {micState === 'denied' && (
          <div className="text-center">
            <p className="text-red-400 font-semibold text-sm">Microphone access denied</p>
            <p className="text-[#444] text-xs mt-1 leading-relaxed">Open your browser settings and allow microphone access for this site, then reload.</p>
          </div>
        )}
        {micState === 'idle' && (
          <p className="text-[#444] text-xs text-center leading-relaxed">
            Your browser will show a permission prompt. Click "Allow" to continue.
          </p>
        )}

        <div className="flex flex-col gap-3 w-full">
          {micState !== 'granted' && (
            <button onClick={onRequest} disabled={micState === 'requesting'}
              className={`w-full py-3.5 rounded-xl font-semibold text-sm transition-all ${
                micState === 'requesting'
                  ? 'bg-violet-600/30 text-violet-400 cursor-not-allowed'
                  : 'bg-violet-600 hover:bg-violet-500 text-white active:scale-[0.98]'
              }`}>
              {micState === 'requesting' ? '…Waiting for permission' : '🎙 Allow Microphone'}
            </button>
          )}
          <button onClick={onNext}
            className={`w-full py-3.5 rounded-xl font-semibold text-sm transition-all ${
              micState === 'granted'
                ? 'bg-gradient-to-r from-violet-600 to-purple-700 hover:from-violet-500 hover:to-purple-600 text-white shadow-lg shadow-violet-900/30 active:scale-[0.98]'
                : 'bg-white/[0.04] border border-white/[0.07] text-[#444] hover:text-[#666]'
            }`}>
            {micState === 'granted' ? 'Next →' : 'Skip for now'}
          </button>
        </div>
      </div>
    </Card>
  );
}

function StepPermissions({ accOpened, scrOpened, onOpenAcc, onOpenScr, onNext, onBack }: {
  accOpened: boolean; scrOpened: boolean;
  onOpenAcc: () => void; onOpenScr: () => void;
  onNext: () => void; onBack: () => void;
}) {
  return (
    <Card>
      <StepHeader step={3} title="macOS Permissions" subtitle="Two permissions unlock VoxPad's full power. You can grant these now or later." onBack={onBack} />

      <div className="flex flex-col gap-3 mt-6">
        <PermCard
          icon="🖱"
          title="Accessibility"
          desc="Lets VoxPad click buttons, type text, and control apps on your screen."
          opened={accOpened}
          onOpen={onOpenAcc}
        />
        <PermCard
          icon="🖥"
          title="Screen Recording"
          desc='Lets VoxPad see your screen for "read my screen" and vision-guided clicking.'
          opened={scrOpened}
          onOpen={onOpenScr}
        />
      </div>

      <p className="text-[11px] text-[#2a2a3a] mt-4 text-center leading-relaxed">
        After granting, VoxPad may need a restart. You can always grant these later via Settings → Permissions.
      </p>

      <button onClick={onNext}
        className="mt-5 w-full py-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-700 hover:from-violet-500 hover:to-purple-600 text-white font-semibold text-sm transition-all shadow-lg shadow-violet-900/30 active:scale-[0.98]">
        Next →
      </button>
    </Card>
  );
}

function PermCard({ icon, title, desc, opened, onOpen }: { icon: string; title: string; desc: string; opened: boolean; onOpen: () => void }) {
  return (
    <div className={`flex items-start gap-4 p-4 rounded-xl border transition-all ${
      opened ? 'bg-green-500/[0.06] border-green-500/20' : 'bg-white/[0.02] border-white/[0.07]'
    }`}>
      <span className="text-xl mt-0.5">{icon}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <p className="text-sm font-medium text-[#ccc]">{title}</p>
          {opened && <span className="text-[10px] text-green-400 font-medium">Opened ✓</span>}
        </div>
        <p className="text-xs text-[#444] leading-relaxed">{desc}</p>
      </div>
      <button onClick={onOpen}
        className="flex-shrink-0 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-xs text-[#666] hover:text-[#999] hover:border-white/[0.15] transition-all">
        Open →
      </button>
    </div>
  );
}

function StepPrefs({ voices, voiceGender, selectedVoice, defaultMode, wakeWordEnabled, wakeWord, testPlaying,
  onPickGender, onSelectVoice, onTestVoice, onSetMode, onToggleWake, onSetWakeWord, onNext, onBack }: {
  voices: SpeechSynthesisVoice[]; voiceGender: 'default' | 'female' | 'male'; selectedVoice: string;
  defaultMode: 'control' | 'chat'; wakeWordEnabled: boolean; wakeWord: string; testPlaying: boolean;
  onPickGender: (g: 'default' | 'female' | 'male') => void;
  onSelectVoice: (n: string) => void; onTestVoice: () => void;
  onSetMode: (m: 'control' | 'chat') => void; onToggleWake: () => void;
  onSetWakeWord: (w: string) => void; onNext: () => void; onBack: () => void;
}) {
  return (
    <Card>
      <StepHeader step={4} title="Your Preferences" subtitle="Customise how VoxPad sounds and behaves. You can change these any time." onBack={onBack} />

      <div className="flex flex-col gap-5 mt-5">

        {/* Voice */}
        <div>
          <p className="text-xs text-[#555] font-medium uppercase tracking-widest mb-3">Voice</p>
          <div className="flex gap-2 mb-3">
            {(['default', 'female', 'male'] as const).map(g => (
              <button key={g} onClick={() => onPickGender(g)}
                className={`flex-1 py-2 rounded-lg text-xs font-medium capitalize transition-all border ${
                  voiceGender === g ? 'bg-violet-600/20 border-violet-500/40 text-violet-300' : 'bg-white/[0.03] border-white/[0.06] text-[#555] hover:text-[#888]'
                }`}>
                {g === 'female' ? '♀ Female' : g === 'male' ? '♂ Male' : 'Default'}
              </button>
            ))}
          </div>
          {voices.length > 0 && (
            <select value={selectedVoice} onChange={e => { onSelectVoice(e.target.value); }}
              className="w-full bg-[#111118] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-[#aaa] focus:outline-none focus:border-violet-500/40 mb-2">
              <option value="">System default</option>
              {voices.map(v => <option key={v.name} value={v.name}>{v.name}</option>)}
            </select>
          )}
          <button onClick={onTestVoice} disabled={testPlaying}
            className="px-4 py-2 rounded-lg bg-violet-600/15 border border-violet-500/25 text-violet-400 text-xs font-medium hover:bg-violet-600/25 transition-all disabled:opacity-40">
            {testPlaying ? '🔊 Playing…' : '▶ Preview'}
          </button>
        </div>

        {/* Default mode */}
        <div>
          <p className="text-xs text-[#555] font-medium uppercase tracking-widest mb-3">Default Mode</p>
          <div className="flex gap-2">
            <button onClick={() => onSetMode('control')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-semibold transition-all border ${defaultMode === 'control' ? 'bg-violet-600 border-violet-500 text-white' : 'bg-white/[0.03] border-white/[0.06] text-[#555] hover:text-[#888]'}`}>
              🖥 Computer Control
            </button>
            <button onClick={() => onSetMode('chat')}
              className={`flex-1 py-2.5 rounded-xl text-xs font-semibold transition-all border ${defaultMode === 'chat' ? 'bg-violet-600 border-violet-500 text-white' : 'bg-white/[0.03] border-white/[0.06] text-[#555] hover:text-[#888]'}`}>
              💬 Assistant
            </button>
          </div>
        </div>

        {/* Wake word */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-xs text-[#555] font-medium uppercase tracking-widest">Wake Word</p>
              <p className="text-[11px] text-[#333] mt-0.5">Activate mic by saying a phrase</p>
            </div>
            <button onClick={onToggleWake}
              className={`relative w-10 h-5 rounded-full transition-colors ${wakeWordEnabled ? 'bg-violet-600' : 'bg-white/[0.08]'}`}>
              <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${wakeWordEnabled ? 'left-[22px]' : 'left-0.5'}`} />
            </button>
          </div>
          {wakeWordEnabled && (
            <input value={wakeWord} onChange={e => onSetWakeWord(e.target.value)}
              placeholder="hey voxpad"
              className="w-full bg-[#111118] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-[#ddd] placeholder-[#333] focus:outline-none focus:border-violet-500/40" />
          )}
        </div>
      </div>

      <button onClick={onNext}
        className="mt-6 w-full py-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-700 hover:from-violet-500 hover:to-purple-600 text-white font-semibold text-sm transition-all shadow-lg shadow-violet-900/30 active:scale-[0.98]">
        Next →
      </button>
    </Card>
  );
}

function StepDone({ voiceGender, defaultMode, wakeWordEnabled, onFinish, onBack }: {
  voiceGender: string; defaultMode: string; wakeWordEnabled: boolean;
  onFinish: () => void; onBack: () => void;
}) {
  return (
    <Card>
      <div className="flex flex-col items-center text-center gap-6">
        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-green-500/20 to-emerald-600/20 border-2 border-green-500/30 flex items-center justify-center">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        </div>

        <div>
          <h2 className="text-2xl font-bold text-white mb-2">You're all set!</h2>
          <p className="text-[#555] text-sm leading-relaxed">VoxPad is configured and ready to use.</p>
        </div>

        <div className="w-full flex flex-col gap-2 text-left">
          <SummaryRow label="Default mode" value={defaultMode === 'control' ? '🖥 Computer Control' : '💬 Assistant'} />
          <SummaryRow label="Voice" value={voiceGender === 'default' ? 'System default' : `${voiceGender === 'female' ? '♀ Female' : '♂ Male'} voice`} />
          <SummaryRow label="Wake word" value={wakeWordEnabled ? '✓ Enabled' : '✗ Off'} />
        </div>

        <div className="w-full flex flex-col gap-2.5">
          <button onClick={onFinish}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-violet-600 to-purple-700 hover:from-violet-500 hover:to-purple-600 text-white font-bold text-base transition-all shadow-lg shadow-violet-900/30 active:scale-[0.98]">
            Start using VoxPad →
          </button>
          <button onClick={onBack}
            className="w-full py-3 rounded-xl bg-white/[0.03] border border-white/[0.06] text-[#444] text-sm hover:text-[#666] transition-all">
            ← Back
          </button>
        </div>

        <p className="text-[11px] text-[#222] leading-relaxed">
          Tip: say <span className="text-violet-700 font-mono">"open YouTube"</span> to try your first command, or visit <a href="/settings" className="text-violet-700 underline underline-offset-2">Settings</a> to keep tweaking.
        </p>
      </div>
    </Card>
  );
}

// ── Shared sub-components ──────────────────────────────────────────────────

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full bg-[#0d0d16] border border-white/[0.08] rounded-3xl p-6 shadow-2xl">
      {children}
    </div>
  );
}

function StepHeader({ step, title, subtitle, onBack }: { step: number; title: string; subtitle: string; onBack: () => void }) {
  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <button onClick={onBack}
          className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/[0.07] flex items-center justify-center text-[#555] hover:text-[#888] transition-colors flex-shrink-0">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 5l-7 7 7 7"/>
          </svg>
        </button>
        <span className="text-[10px] text-[#333] font-mono uppercase tracking-widest">Step {step} of {TOTAL_STEPS}</span>
      </div>
      <h2 className="text-xl font-bold text-white mb-1.5">{title}</h2>
      <p className="text-[#555] text-sm leading-relaxed">{subtitle}</p>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.05]">
      <span className="text-xs text-[#444]">{label}</span>
      <span className="text-xs text-[#888] font-medium">{value}</span>
    </div>
  );
}
