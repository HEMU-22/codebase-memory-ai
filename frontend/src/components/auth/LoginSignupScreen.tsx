import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Code2, ArrowRight } from 'lucide-react';
import { CinematicAtmosphere } from '../character/CinematicAtmosphere';
import { AnimeBoyWalking } from '../character/AnimeBoyWalking';
import { FuturisticAuthCard } from './FuturisticAuthCard';
import { useApp } from '../../context/AppContext';

export const LoginSignupScreen: React.FC = () => {
  const { setActiveScreen, user } = useApp();
  const [reducedMotion, setReducedMotion] = useState(false);

  return (
    <div
      className={`relative min-h-screen w-full flex flex-col justify-between bg-[#03060d] text-slate-100 overflow-x-hidden ${
        reducedMotion ? 'motion-reduce' : ''
      }`}
    >
      {/* 1. Cinematic Background with Blue Atmospheric Depth & Grid */}
      <CinematicAtmosphere />

      {/* 2. Top Header Navigation */}
      <header className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6 flex items-center justify-between pointer-events-auto">
        {/* Brand Chip */}
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2.5 px-3.5 py-1.5 rounded-full bg-[#111315] border border-cyan-500/30  shadow-[0_0_20px_rgba(6,182,212,0.15)]">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_8px_#22d3ee]" />
            <span className="text-xs font-semibold tracking-wide text-slate-100">
              Codebase Memory AI
            </span>
            <span className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-cyan-950/80 text-cyan-300 border border-cyan-500/30">
              v1.0
            </span>
          </div>
        </div>

        {/* Top Right Actions */}
        <div className="flex items-center space-x-3">
          {/* Reduced Motion Accessibility Toggle */}
          <button
            onClick={() => setReducedMotion(!reducedMotion)}
            className={`px-3 py-1.5 rounded-full text-xs border transition-colors flex items-center space-x-1.5 ${
              reducedMotion
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-[#111315] border-slate-700/60 text-slate-400 hover:text-slate-200'
            }`}
            title="Toggle reduced motion accessibility mode"
          >
            <span>Motion: {reducedMotion ? 'Reduced' : 'Full'}</span>
          </button>

          {/* Quick Preview Bypass for Developer Review */}
          <button
            onClick={() => setActiveScreen('dashboard')}
            className="px-3.5 py-1.5 rounded-full text-xs font-medium text-cyan-400 bg-cyan-950/60 border border-cyan-500/30 hover:bg-cyan-900/50 hover:border-cyan-400 transition-all flex items-center space-x-1.5 cursor-pointer shadow-sm"
            title="Preview workspace dashboard"
          >
            <span>Skip to Workspace</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* 3. Main Stage: Split Layout (Anime Boy Left | Futuristic Card Right) */}
      <main className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-8 flex-1 flex flex-col lg:flex-row items-center justify-center gap-8 lg:gap-14">
        {/* LEFT COLUMN: 3D Anime Boy Walking Animation Reference Stage */}
        <motion.div
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="w-full lg:w-1/2 flex flex-col items-center justify-center relative order-1 lg:order-1"
        >
          {/* Ambient blue highlight spot */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-cyan-500/10 rounded-full blur-[90px] pointer-events-none" />

          {/* Stylized 3D Anime Boy Walking Rig */}
          <AnimeBoyWalking />

          {/* Subtitle tag beneath character */}
          <div className="mt-2 text-center hidden sm:block">
            <p className="text-[11px] text-slate-400 tracking-wide font-mono">
              Autonomous Code Understanding • AST Intelligence • Semantic Memory
            </p>
          </div>
        </motion.div>

        {/* RIGHT COLUMN: Futuristic Glassmorphism Authentication Card */}
        <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
          className="w-full lg:w-1/2 flex items-center justify-center order-2 lg:order-2"
        >
          <FuturisticAuthCard />
        </motion.div>
      </main>

      {/* 4. Footer */}
      <footer className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-400 border-t border-[#1F2428]/40">
        <div className="flex items-center space-x-2">
          <span>&copy; {new Date().getFullYear()} Codebase Memory AI. All rights reserved.</span>
          {user && <span className="text-cyan-400">• Signed in as {user.name}</span>}
        </div>

        <div className="flex items-center space-x-4 mt-2 sm:mt-0 font-mono text-[10px] text-slate-400">
          <span className="flex items-center space-x-1 text-cyan-400">
            <Code2 className="w-3 h-3" />
            <span>Tree-sitter AST & pgvector Engine Ready</span>
          </span>
          <span className="hidden md:inline">•</span>
          <span className="hidden md:inline text-slate-400">Cinematic 3D Anime Edition</span>
        </div>
      </footer>
    </div>
  );
};
