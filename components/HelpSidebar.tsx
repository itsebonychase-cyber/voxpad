'use client';

import { useState } from 'react';

interface HelpSidebarProps {
  open: boolean;
  onClose: () => void;
}

const sections = [
  {
    id: 'setup',
    label: 'First-Time Setup',
    content: (
      <div className="flex flex-col gap-4">
        <p className="text-[#aaa] text-sm leading-relaxed">
          VoxPad controls your Mac directly. To allow this, macOS needs your permission once.
        </p>
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4">
          <p className="text-amber-400 text-xs font-semibold uppercase tracking-widest mb-2">Required: Accessibility Permission</p>
          <ol className="flex flex-col gap-2 text-sm text-[#bbb]">
            <li className="flex gap-2"><span className="text-amber-400 font-bold flex-shrink-0">1.</span>Open <strong className="text-white">System Settings</strong> on your Mac</li>
            <li className="flex gap-2"><span className="text-amber-400 font-bold flex-shrink-0">2.</span>Go to <strong className="text-white">Privacy &amp; Security → Accessibility</strong></li>
            <li className="flex gap-2"><span className="text-amber-400 font-bold flex-shrink-0">3.</span>Find <strong className="text-white">Terminal</strong> (or the app you use to run VoxPad) and toggle it <strong className="text-white">ON</strong></li>
            <li className="flex gap-2"><span className="text-amber-400 font-bold flex-shrink-0">4.</span>Come back — VoxPad can now type in any app on your Mac</li>
          </ol>
        </div>
        <p className="text-[#555] text-xs">You only need to do this once. VoxPad never accesses anything in the background — it only acts when you give it a command.</p>
      </div>
    ),
  },
  {
    id: 'modes',
    label: 'Two Modes Explained',
    content: (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="text-lg">🖥</span>
            <span className="text-white font-semibold text-sm">Computer Control</span>
          </div>
          <p className="text-[#888] text-sm leading-relaxed">
            VoxPad takes action on your Mac directly. It opens apps, navigates websites, types text into any application — all hands-free. Use this when you want to get something <em>done</em>.
          </p>
          <div className="bg-[#111118] rounded-lg p-3 mt-1">
            <p className="text-xs text-[#555] mb-2 uppercase tracking-widest font-medium">Examples</p>
            <ul className="flex flex-col gap-1 text-xs text-[#666]">
              <li>"Open YouTube and search for jazz music"</li>
              <li>"Open Notes and write a grocery list"</li>
              <li>"Go to Gmail and compose an email to Sarah"</li>
              <li>"Search Google for the weather in Miami"</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/[0.05] pt-4 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="text-lg">💬</span>
            <span className="text-white font-semibold text-sm">Assistant Mode</span>
          </div>
          <p className="text-[#888] text-sm leading-relaxed">
            VoxPad listens, thinks, and speaks back to you. Use this when you want to write something, get an answer, or have a conversation — without controlling the computer.
          </p>
          <div className="bg-[#111118] rounded-lg p-3 mt-1">
            <p className="text-xs text-[#555] mb-2 uppercase tracking-widest font-medium">Examples</p>
            <ul className="flex flex-col gap-1 text-xs text-[#666]">
              <li>"Write a short email apologizing for being late"</li>
              <li>"What are good exercises for wrist pain?"</li>
              <li>"Help me write a birthday message for my mom"</li>
            </ul>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 'speaking',
    label: 'How to Speak to VoxPad',
    content: (
      <div className="flex flex-col gap-4">
        <p className="text-[#aaa] text-sm leading-relaxed">
          Tap the big microphone button and speak naturally. VoxPad fills in the text box as you talk.
        </p>
        <div className="flex flex-col gap-3">
          <p className="text-xs text-[#555] uppercase tracking-widest font-medium">Tips for best results</p>
          <ul className="flex flex-col gap-2 text-sm text-[#888]">
            <li className="flex gap-2"><span className="text-violet-400">→</span>Speak at a normal pace — no need to slow down</li>
            <li className="flex gap-2"><span className="text-violet-400">→</span>Be specific: "Open Chrome and go to YouTube" works better than "open a browser"</li>
            <li className="flex gap-2"><span className="text-violet-400">→</span>You can dictate long messages and tasks — no limit on length</li>
            <li className="flex gap-2"><span className="text-violet-400">→</span>Say <span className="font-mono text-violet-500">"new line"</span> to start a new paragraph while dictating</li>
            <li className="flex gap-2"><span className="text-violet-400">→</span>Use Chrome or Edge — Safari does not support the microphone API</li>
          </ul>
        </div>
        <div className="bg-[#111118] border border-white/[0.06] rounded-xl p-4">
          <p className="text-xs text-[#444] uppercase tracking-widest font-medium mb-3">Voice Commands</p>
          <div className="grid grid-cols-2 gap-y-3 gap-x-4">
            {[
              { cmd: '"send"', desc: 'Submit / execute' },
              { cmd: '"clear"', desc: 'Erase text box' },
              { cmd: '"repeat"', desc: 'Replay last response' },
              { cmd: '"stop talking"', desc: 'Mute VoxPad' },
              { cmd: '"new line"', desc: 'Insert line break' },
              { cmd: '"start over"', desc: 'Clear conversation' },
            ].map(({ cmd, desc }) => (
              <div key={cmd} className="flex flex-col gap-0.5">
                <span className="font-mono text-violet-500 text-xs">{cmd}</span>
                <span className="text-[#444] text-xs">{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 'cando',
    label: 'What VoxPad Can Do',
    content: (
      <div className="flex flex-col gap-3">
        {[
          { icon: '✓', color: 'text-green-400', items: [
            'Open any Mac application by voice',
            'Navigate to any website',
            'Search Google or the web',
            'Type text into any app (after Accessibility setup)',
            'Press keyboard shortcuts (Enter, Tab, Cmd+C, etc.)',
            'Write emails, essays, messages — read aloud to you',
            'Draft and dictate long-form content',
            'Answer questions and have a conversation',
            'Execute multi-step tasks in sequence',
          ]},
        ].map(({ icon, color, items }) =>
          items.map(item => (
            <div key={item} className="flex gap-2.5 items-start">
              <span className={`${color} font-bold text-sm flex-shrink-0 mt-0.5`}>{icon}</span>
              <span className="text-[#888] text-sm leading-relaxed">{item}</span>
            </div>
          ))
        )}
      </div>
    ),
  },
  {
    id: 'cantdo',
    label: 'What VoxPad Cannot Do (Yet)',
    content: (
      <div className="flex flex-col gap-3">
        {[
          { icon: '✗', color: 'text-red-400/70', items: [
            'Click specific buttons on a webpage (e.g. the Gmail compose button) — coming soon',
            'See what\'s currently on your screen',
            'Handle passwords or login forms',
            'Work on iPhone or iPad — Mac only for computer control',
            'Use Safari — requires Chrome or Edge for voice input',
            'Control other users\' computers remotely',
            'Run when the browser tab is closed',
          ]},
        ].map(({ icon, color, items }) =>
          items.map(item => (
            <div key={item} className="flex gap-2.5 items-start">
              <span className={`${color} font-bold text-sm flex-shrink-0 mt-0.5`}>{icon}</span>
              <span className="text-[#777] text-sm leading-relaxed">{item}</span>
            </div>
          ))
        )}
      </div>
    ),
  },
];

export default function HelpSidebar({ open, onClose }: HelpSidebarProps) {
  const [expanded, setExpanded] = useState<string | null>('setup');

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-black/50 z-40 transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      {/* Panel */}
      <aside
        className={`fixed top-0 right-0 h-full w-full max-w-sm bg-[#0d0d14] border-l border-white/[0.07] z-50 flex flex-col transition-transform duration-300 ease-in-out ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/[0.07] flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" />
              </svg>
            </div>
            <span className="text-white font-semibold text-sm">How to Use VoxPad</span>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#444] hover:text-[#888] hover:bg-white/[0.05] transition-all"
            aria-label="Close"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Sections */}
        <div className="flex-1 overflow-y-auto py-4">
          {sections.map(({ id, label, content }) => (
            <div key={id} className="border-b border-white/[0.05] last:border-0">
              <button
                onClick={() => setExpanded(expanded === id ? null : id)}
                className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-white/[0.02] transition-colors"
              >
                <span className={`text-sm font-medium ${expanded === id ? 'text-violet-400' : 'text-[#888]'}`}>{label}</span>
                <svg
                  width="12" height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={expanded === id ? '#a78bfa' : '#333'}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`flex-shrink-0 transition-transform duration-200 ${expanded === id ? 'rotate-180' : ''}`}
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              {expanded === id && (
                <div className="px-6 pb-5">
                  {content}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/[0.05] flex-shrink-0">
          <a
            href="/faq"
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-violet-500/20 text-violet-400 text-sm font-medium hover:bg-violet-500/10 transition-all"
          >
            View full FAQ
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
            </svg>
          </a>
        </div>
      </aside>
    </>
  );
}
