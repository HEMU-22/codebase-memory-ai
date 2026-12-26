import React from 'react';
import { motion } from 'framer-motion';
import { useLamp } from '../../context/LampContext';
import { PullChain } from './PullChain';

export const FloorLamp: React.FC = () => {
  const { isLampOn, currentMoodConfig } = useLamp();

  return (
    <div className="relative flex flex-col items-center pointer-events-none select-none z-20">
      {/* 1. Top Finial & Turned Cap */}
      <div className="w-2.5 h-3 rounded-t-sm bg-gradient-to-r from-amber-600 via-amber-400 to-amber-700 shadow-sm border border-amber-500/40" />
      <div className="w-6 h-1 rounded-sm bg-gradient-to-r from-amber-700 via-amber-500 to-amber-800" />

      {/* 2. Realistic Lamp Shade */}
      <div className="relative flex flex-col items-center">
        {/* Shade trapezoid body */}
        <motion.div
          animate={{
            filter: isLampOn
              ? `drop-shadow(0 0 25px ${currentMoodConfig.accentColor}80)`
              : 'drop-shadow(0 10px 15px rgba(0,0,0,0.8))',
          }}
          transition={{ duration: 0.5 }}
          className="relative w-48 sm:w-64 h-24 sm:h-32 transition-all duration-500"
          style={{
            clipPath: 'polygon(22% 0%, 78% 0%, 100% 100%, 0% 100%)',
            background: isLampOn
              ? 'linear-gradient(180deg, #1e2433 0%, #29354d 60%, #3d4a66 100%)'
              : 'linear-gradient(180deg, #131824 0%, #1a2030 60%, #202738 100%)',
          }}
        >
          {/* Subtle textured vertical ribbing highlights */}
          <div className="absolute inset-0 bg-gradient-to-r from-black/40 via-transparent to-black/40" />
          
          {/* Internal warm glow peeking through fabric bottom */}
          <motion.div
            animate={{ opacity: isLampOn ? 0.9 : 0 }}
            transition={{ duration: 0.5 }}
            className="absolute bottom-0 inset-x-0 h-10 blur-sm"
            style={{
              background: `linear-gradient(to top, ${currentMoodConfig.bulbColor} 0%, transparent 100%)`,
            }}
          />
        </motion.div>

        {/* Shade bottom brass trim rim */}
        <div className="w-48 sm:w-64 h-2 rounded-b-sm bg-gradient-to-r from-amber-800 via-amber-500 to-amber-900 border-t border-amber-400/40 shadow-md -mt-0.5" />

        {/* 3. Socket & Bulb Cluster */}
        <div className="relative w-full flex justify-center">
          {/* Central brass bulb socket */}
          <div className="w-5 h-4 bg-gradient-to-b from-amber-600 to-amber-900 rounded-b-sm border border-amber-600/50 shadow-inner" />

          {/* Glowing Incandescent Filament Bulb */}
          <motion.div
            animate={{
              scale: isLampOn ? [1, 1.02, 1] : 0.95,
              opacity: isLampOn ? 1 : 0.15,
              boxShadow: isLampOn
                ? `0 0 45px 15px ${currentMoodConfig.bulbColor}, 0 0 90px 30px ${currentMoodConfig.accentColor}`
                : 'none',
            }}
            transition={{
              scale: { duration: 3, repeat: Infinity, ease: 'easeInOut' },
              opacity: { duration: 0.3 },
            }}
            className="absolute top-3 w-7 h-7 rounded-full transition-colors duration-500 border border-amber-100/40"
            style={{
              backgroundColor: isLampOn ? currentMoodConfig.bulbColor : '#27272a',
            }}
          />

          {/* 4. Hanging Pull Chain (Positioned just under shade on the right) */}
          <div className="absolute top-3 left-[58%] sm:left-[56%] z-30 pointer-events-auto">
            <PullChain />
          </div>
        </div>
      </div>

      {/* 5. Slender Brass Lamp Rod Column */}
      <div className="relative w-2.5 h-16 sm:h-20 bg-gradient-to-r from-amber-700 via-amber-400 to-amber-800 shadow-md">
        {/* Joint rings */}
        <div className="absolute top-6 inset-x-0 h-1 bg-amber-900/80 border-y border-amber-300/40" />
      </div>

      {/* 6. Heavy Turned Brass Base */}
      <div className="relative flex flex-col items-center">
        {/* Tier 1 base neck */}
        <div className="w-6 h-2 bg-gradient-to-r from-amber-800 via-amber-500 to-amber-900 rounded-t-sm" />
        {/* Tier 2 pedestal */}
        <div className="w-14 h-2 bg-gradient-to-r from-amber-700 via-amber-400 to-amber-800 rounded-t-md border-t border-amber-300/50" />
        {/* Tier 3 weighted round foot */}
        <div className="w-24 sm:w-28 h-3 rounded-full bg-gradient-to-r from-amber-950 via-amber-600 to-amber-950 shadow-2xl border-t border-amber-400/40" />
      </div>
    </div>
  );
};
