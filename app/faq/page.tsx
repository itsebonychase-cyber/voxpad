'use client';

import { useState } from 'react';
import Link from 'next/link';
import SiteNav from '@/components/SiteNav';

const faqs = [
  {
    category: 'Getting Started',
    items: [
      {
        q: 'What is VoxPad?',
        a: 'VoxPad is a voice-controlled computer assistant designed for people who have difficulty using a keyboard or mouse. You speak commands and VoxPad acts on your computer — opening apps, browsing the web, typing for you — completely hands-free.',
      },
      {
        q: 'What do I need to get started?',
        a: 'You need three things: a Mac computer, the Chrome or Edge browser (not Safari), and a working microphone. That\'s it. No downloads, no installs. VoxPad runs entirely in your browser.',
      },
      {
        q: 'Does it work on Windows or iPhone?',
        a: 'The voice assistant and writing features work everywhere. However, the computer control features (opening apps, typing into other applications) currently only work on Mac. Windows support is planned. iPhone and iPad do not support the required browser APIs.',
      },
      {
        q: 'Why won\'t it work in Safari?',
        a: 'Safari does not support the Web Speech API that VoxPad uses for microphone input. Please use Google Chrome or Microsoft Edge — both are free to download.',
      },
    ],
  },
  {
    category: 'Permissions & Privacy',
    items: [
      {
        q: 'Why does VoxPad need Accessibility permission?',
        a: 'To type into other applications on your Mac (like Mail, Notes, Chrome, or Word), macOS requires explicit permission. This is a one-time system setting. Without it, VoxPad can still open apps and websites, but cannot type text into them.',
      },
      {
        q: 'How do I grant Accessibility permission?',
        a: 'Open System Settings → Privacy & Security → Accessibility. Find Terminal (or whichever app runs the VoxPad server) and toggle it ON. You only need to do this once.',
      },
      {
        q: 'Is my voice being recorded or stored?',
        a: 'No. Voice recognition happens entirely in your browser using your operating system\'s built-in speech engine. Your voice is never sent to any server, stored, or logged. The only data sent to VoxPad\'s server is the text after it has been converted from speech.',
      },
      {
        q: 'Can VoxPad access my passwords or private files?',
        a: 'No. VoxPad only performs actions you explicitly command it to. It cannot read files, access saved passwords, or operate in the background when you aren\'t using it.',
      },
      {
        q: 'Does VoxPad work when the browser is closed?',
        a: 'No. VoxPad only runs when the browser tab is open and active. It cannot operate in the background.',
      },
    ],
  },
  {
    category: 'Using VoxPad',
    items: [
      {
        q: 'What\'s the difference between Computer Control and Assistant mode?',
        a: 'Computer Control mode makes VoxPad take direct action on your Mac — opening apps, going to websites, typing text. Assistant mode is a voice conversation where VoxPad listens to your question and speaks the answer back, useful for writing content, getting information, or drafting messages.',
      },
      {
        q: 'How do I send a command?',
        a: 'Tap the microphone button and speak. Your words appear in the text box. When you\'re done, say "send" (or tap the Execute button). VoxPad will carry out the task.',
      },
      {
        q: 'What can I say to control VoxPad itself?',
        a: 'These voice commands work at any time: "send" or "submit" to execute, "clear" to erase the text box, "repeat" to hear the last response again, "stop talking" to mute VoxPad\'s voice, "new line" to add a line break while dictating, and "start over" to clear the conversation.',
      },
      {
        q: 'Can I dictate a long email or document?',
        a: 'Yes. There\'s no limit on length. Speak your content naturally — VoxPad will transcribe it in real time. When you\'re ready, say "send" and VoxPad will either read it back to you (Assistant mode) or paste it into a document (Computer Control mode).',
      },
      {
        q: 'Can VoxPad type in any app, including Word, Google Docs, or Slack?',
        a: 'Yes, once Accessibility permission is granted. VoxPad uses the system clipboard to paste text, which works in virtually any application. It can focus an app by name and paste your dictated content in.',
      },
      {
        q: 'Can I use keyboard shortcuts by voice?',
        a: 'Yes. You can tell VoxPad to press specific shortcuts: "press Command C to copy", "press Enter", "press Tab", "press Command Z to undo", and more. It supports all common macOS shortcuts.',
      },
    ],
  },
  {
    category: 'Troubleshooting',
    items: [
      {
        q: 'The microphone button isn\'t doing anything.',
        a: 'Make sure you\'re using Chrome or Edge (not Safari). Also check that your browser has microphone permission: look for a camera/mic icon in the address bar and make sure it\'s allowed. Reload the page after granting permission.',
      },
      {
        q: 'VoxPad says it can\'t type into apps.',
        a: 'You need to grant Accessibility permission. Go to System Settings → Privacy & Security → Accessibility and enable the terminal or app running VoxPad. See the "How to use" guide (top right) for step-by-step instructions.',
      },
      {
        q: 'VoxPad is misunderstanding my commands.',
        a: 'Speak clearly and at a normal pace. You can correct mistakes before sending — just say "clear" and try again. Being more specific helps: instead of "open a browser", say "open Chrome".',
      },
      {
        q: 'The voice readback isn\'t working.',
        a: 'Make sure the speaker icon in the toolbar is green (enabled). Also check your system volume. If it still doesn\'t work, try reloading the page — browser TTS sometimes needs a user interaction to start.',
      },
      {
        q: 'It opened the wrong app or went to the wrong website.',
        a: 'VoxPad uses AI to interpret your commands. If it got it wrong, say what you actually wanted and it will try again. Being more specific (e.g., "open Google Chrome" instead of "open the browser") reduces errors.',
      },
      {
        q: 'The page is loading slowly.',
        a: 'VoxPad uses an AI model in the cloud. The first response may take 3–5 seconds while the model starts up. After that, responses are faster. A slow internet connection can also cause delays.',
      },
    ],
  },
  {
    category: 'Accessibility & Who It\'s For',
    items: [
      {
        q: 'Who is VoxPad designed for?',
        a: 'Anyone who finds typing difficult or impossible. This includes people with motor impairments, chronic pain, arthritis, carpal tunnel syndrome, repetitive strain injuries, Parkinson\'s disease, cerebral palsy, limb differences, and more. It\'s also useful for people who simply prefer speaking over typing.',
      },
      {
        q: 'Does VoxPad work with screen readers?',
        a: 'VoxPad has its own built-in voice readback, so it works independently of screen readers. Compatibility with assistive technologies like VoiceOver is on the roadmap.',
      },
      {
        q: 'Can someone with no tech experience use VoxPad?',
        a: 'Yes. The only setup required is one permission in System Settings, and the app guides you through it. After that, just speak naturally — no technical knowledge needed.',
      },
      {
        q: 'Is VoxPad free?',
        a: 'VoxPad is currently in development. The demo is free to use. Future plans may include a free tier for basic use.',
      },
    ],
  },
];

export default function FaqPage() {
  const [openItem, setOpenItem] = useState<string | null>(null);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteNav />
      {/* Hero */}
      <section className="flex flex-col items-center text-center px-6 pt-14 pb-10 border-b border-white/[0.04]">
        <div className="inline-flex items-center gap-2 bg-violet-500/10 border border-violet-500/20 text-violet-400 text-xs font-medium px-3 py-1.5 rounded-full mb-5 tracking-wide">
          <span className="w-1.5 h-1.5 rounded-full bg-violet-400 inline-block" />
          Frequently Asked Questions
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight leading-tight max-w-lg">
          Everything you want to know about VoxPad
        </h1>
        <p className="mt-3 text-[#555] text-base max-w-sm leading-relaxed">
          Can't find your answer? Open the <button onClick={() => window.history.back()} className="text-violet-400 hover:text-violet-300 underline underline-offset-2">How to use guide</button> on the main page.
        </p>
      </section>

      {/* FAQ */}
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-12">
        <div className="flex flex-col gap-10">
          {faqs.map(({ category, items }) => (
            <div key={category}>
              <h2 className="text-xs font-semibold text-[#444] uppercase tracking-widest mb-4">{category}</h2>
              <div className="flex flex-col rounded-2xl border border-white/[0.07] overflow-hidden">
                {items.map(({ q, a }, i) => {
                  const id = `${category}-${i}`;
                  const isOpen = openItem === id;
                  return (
                    <div key={id} className={`border-b border-white/[0.05] last:border-0 ${isOpen ? 'bg-white/[0.02]' : ''}`}>
                      <button
                        onClick={() => setOpenItem(isOpen ? null : id)}
                        className="w-full flex items-start justify-between gap-4 px-6 py-4 text-left hover:bg-white/[0.02] transition-colors"
                      >
                        <span className={`text-sm font-medium leading-relaxed ${isOpen ? 'text-white' : 'text-[#aaa]'}`}>{q}</span>
                        <svg
                          width="12" height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke={isOpen ? '#a78bfa' : '#333'}
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className={`flex-shrink-0 mt-1 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                        >
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      </button>
                      {isOpen && (
                        <div className="px-6 pb-5">
                          <p className="text-sm text-[#777] leading-relaxed">{a}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* CTA */}
      <section className="border-t border-white/[0.05] py-12 px-6 text-center">
        <p className="text-[#555] text-sm mb-4">Ready to try it?</p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-sm transition-all shadow-lg shadow-violet-900/30"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="2" width="6" height="11" rx="3" /><path d="M5 10a7 7 0 0 0 14 0" /><line x1="12" y1="19" x2="12" y2="22" />
          </svg>
          Go to VoxPad
        </Link>
      </section>

      <footer className="text-center text-xs text-[#222] pb-6">
        VoxPad — Speak freely, type nothing
      </footer>
    </div>
  );
}
