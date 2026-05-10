'use client';

import dynamic from 'next/dynamic';
import SiteNav from '@/components/SiteNav';

const VoiceInput = dynamic(() => import('@/components/VoiceInput'), { ssr: false });

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col">
      <SiteNav />

      {/* Hero */}
      <section className="flex flex-col items-center text-center px-6 pt-16 pb-12 border-b border-white/[0.04]">
        <div className="inline-flex items-center gap-2 bg-violet-500/10 border border-violet-500/20 text-violet-400 text-xs font-medium px-3 py-1.5 rounded-full mb-6 tracking-wide">
          <span className="w-1.5 h-1.5 rounded-full bg-violet-400 inline-block" />
          No keyboard required
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold text-white tracking-tight leading-tight max-w-lg">
          Speak your words.<br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-400 to-purple-500">
            Type with your voice.
          </span>
        </h1>
        <p className="mt-4 text-[#666] text-lg max-w-sm leading-relaxed">
          Real-time voice transcription for people who find typing difficult or impossible.
        </p>
      </section>

      {/* Voice tool */}
      <main className="flex-1 py-12">
        <VoiceInput />
      </main>

      {/* Features strip */}
      <section className="border-t border-white/[0.05] px-8 py-10">
        <div className="max-w-2xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-6">
          {[
            {
              icon: '🎤',
              title: 'Real-time transcription',
              body: 'Words appear as you speak. No delays, no waiting.',
            },
            {
              icon: '⌨️',
              title: 'Voice commands',
              body: 'Say "clear", "copy", "new line" — control everything by voice.',
            },
            {
              icon: '♿',
              title: 'Built for accessibility',
              body: 'Designed for motor impairments, arthritis, injury, and more.',
            },
          ].map(({ icon, title, body }) => (
            <div key={title} className="flex flex-col gap-2">
              <span className="text-2xl">{icon}</span>
              <h3 className="text-sm font-semibold text-white">{title}</h3>
              <p className="text-xs text-[#555] leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing CTA */}
      <section className="border-t border-white/[0.05] px-8 py-12 text-center">
        <p className="text-[#444] text-sm mb-2">Ready to run VoxPad on your Mac?</p>
        <h2 className="text-2xl font-bold text-white mb-1">$9 / month</h2>
        <p className="text-[#444] text-sm mb-6">7-day free trial · no credit card required upfront</p>
        <a
          href="/pricing"
          className="inline-block bg-violet-600 hover:bg-violet-500 text-white font-semibold px-8 py-3 rounded-xl transition-colors"
        >
          Start free trial
        </a>
      </section>

      <footer className="text-center text-xs text-[#333] pb-6">
        VoxPad — Speak freely, type nothing
      </footer>
    </div>
  );
}
