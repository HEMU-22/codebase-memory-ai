import React from 'react';
import { motion } from 'framer-motion';
import { Binary, Sparkles } from 'lucide-react';
import { useLamp } from '../../context/LampContext';

interface BrandingHeaderProps {
  title: string;
  subtitle: string;
}

export const BrandingHeader: React.FC<BrandingHeaderProps> = ({ title, subtitle }) => {
  const { currentMoodConfig } = useLamp();

  return (
    <div className="flex flex-col items-center text-center space-y-3">
      {/* Glowing Neural-Code Icon */}
      <motion.div
        whileHover={{ scale: 1.06, rotate: 2 }}
        className="relative flex items-center justify-center w-12 h-12 rounded-[4px] bg-gradient-to-br from-slate-800 to-slate-900 border border-white/15 shadow-xl"
        style={{
          boxShadow: `0 0 25px -4px ${currentMoodConfig.accentColor}55`,
        }}
      >
        {/* Glow halo */}
        <div
          className="absolute inset-0 rounded-[4px] blur-md opacity-40 transition-colors duration-500"
          style={{ background: currentMoodConfig.accentColor }}
        />

        {/* Icon */}
        <div className="relative z-10 flex items-center justify-center text-emerald-400">
          <Binary className="w-6 h-6" style={{ color: currentMoodConfig.bulbColor }} />
        </div>

        {/* Micro sparkle badge */}
        <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#111315] border border-white/20 flex items-center justify-center text-amber-300">
          <Sparkles className="w-2.5 h-2.5" />
        </div>
      </motion.div>

      {/* Brand title */}
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white flex items-center justify-center space-x-1.5">
          <span>{title}</span>
        </h2>
        <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-xs font-normal">
          {subtitle}
        </p>
      </div>
    </div>
  );
};
