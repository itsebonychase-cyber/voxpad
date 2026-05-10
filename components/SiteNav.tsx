'use client';

import { useState } from 'react';
import Link from 'next/link';
import HelpSidebar from './HelpSidebar';

export default function SiteNav() {
  const [helpOpen, setHelpOpen] = useState(false);

  return (
    <>
      <nav className="flex items-center justify-between px-8 py-5 border-b border-white/[0.05]">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center shadow-lg shadow-violet-900/40">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="2" width="6" height="11" rx="3" />
              <path d="M5 10a7 7 0 0 0 14 0" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
          </div>
          <span className="font-semibold text-white tracking-tight">VoxPad</span>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href="/faq"
            className="px-4 py-2 rounded-lg text-xs text-[#555] hover:text-[#888] font-medium tracking-wide transition-colors"
          >
            FAQ
          </Link>
          <button
            onClick={() => setHelpOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-500/10 border border-violet-500/20 text-violet-400 text-xs font-medium hover:bg-violet-500/15 transition-all"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" />
            </svg>
            How to use
          </button>
        </div>
      </nav>

      <HelpSidebar open={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}
