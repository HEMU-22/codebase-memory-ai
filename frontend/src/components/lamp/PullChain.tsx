import React, { useState } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { useLamp } from '../../context/LampContext';

export const PullChain: React.FC = () => {
  const { isLampOn, toggleLamp, currentMoodConfig } = useLamp();
  const [isHovered, setIsHovered] = useState(false);

  // Motion values for realistic chain pull & release spring physics
  const y = useMotionValue(0);
  const springY = useSpring(y, { stiffness: 500, damping: 25 });

  const handlePullAction = () => {
    // Quick down bounce animation
    y.set(38);
    setTimeout(() => {
      toggleLamp();
      y.set(0);
    }, 140);
  };

  return (
    <div className="relative flex flex-col items-center select-none pointer-events-auto">
      {/* Chain beads */}
      <motion.div
        style={{ y: springY }}
        className="flex flex-col items-center cursor-pointer group"
        onClick={handlePullAction}
        onHoverStart={() => setIsHovered(true)}
        onHoverEnd={() => setIsHovered(false)}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        role="button"
        tabIndex={0}
        aria-label={isLampOn ? "Pull chain to switch off lamp" : "Pull chain to illuminate Codebase Memory AI"}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handlePullAction();
          }
        }}
      >
        {/* Upper attachment point */}
        <div className="w-1.5 h-1.5 rounded-full bg-amber-600/80 shadow-sm" />

        {/* Chain beads link */}
        <div className="flex flex-col items-center space-y-1 my-0.5">
          {[...Array(14)].map((_, i) => (
            <motion.div
              key={i}
              className={`w-1 h-1.5 rounded-full transition-colors duration-300 ${
                isLampOn
                  ? 'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 shadow-[0_0_4px_rgba(251,191,36,0.5)]'
                  : 'bg-gradient-to-b from-neutral-400 via-neutral-600 to-neutral-700'
              }`}
              style={{
                filter: isHovered ? 'brightness(1.3)' : 'none',
              }}
            />
          ))}
        </div>

        {/* Brass Bell / Weighted Pendant at the bottom */}
        <div className="relative mt-0.5 flex flex-col items-center">
          {/* Connector ring */}
          <div className="w-1.5 h-1.5 rounded-full border border-amber-600/60 bg-amber-800" />
          
          {/* Teardrop / Bell weight */}
          <motion.div
            animate={{
              boxShadow: isLampOn
                ? `0 0 12px 2px ${currentMoodConfig.accentColor}60`
                : '0 2px 4px rgba(0,0,0,0.5)',
            }}
            className={`w-3.5 h-6 rounded-b-full rounded-t-sm border border-amber-500/40 transition-colors duration-500 ${
              isLampOn
                ? 'bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 shadow-md'
                : 'bg-gradient-to-b from-zinc-500 via-zinc-600 to-zinc-800'
            }`}
          >
            {/* Specular metallic highlight streak */}
            <div className="w-0.5 h-4 mx-auto mt-0.5 rounded-full bg-white/40" />
          </motion.div>
        </div>
      </motion.div>

      {/* Floating Interactive Pull Hint */}
      {!isLampOn && (
        <motion.div
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: [0.6, 1, 0.6], y: [0, 4, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-28 whitespace-nowrap pointer-events-none flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-slate-900/90 border border-amber-500/30 text-amber-300 text-xs shadow-xl backdrop-blur-md"
        >
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping mr-1" />
          <span className="font-medium tracking-wide">Pull chain to turn on</span>
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-slate-700">L</kbd>
        </motion.div>
      )}
    </div>
  );
};
