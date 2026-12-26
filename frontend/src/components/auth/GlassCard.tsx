import React from 'react';
import { motion } from 'framer-motion';
import { useLamp } from '../../context/LampContext';

interface GlassCardProps {
  children: React.ReactNode;
}

export const GlassCard: React.FC<GlassCardProps> = ({ children }) => {
  const { currentMoodConfig } = useLamp();

  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -20, scale: 0.96 }}
      transition={{
        duration: 0.6,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="relative w-full max-w-md mx-auto p-6 sm:p-8 rounded-3xl overflow-hidden glass-panel z-20"
      style={{
        boxShadow: `
          0 25px 60px -15px rgba(0, 0, 0, 0.8),
          0 0 50px -15px ${currentMoodConfig.accentColor}25,
          0 0 0 1px rgba(255, 255, 255, 0.08) inset
        `,
      }}
    >
      {/* Subtle top edge specular teal/emerald glow */}
      <div
        className="absolute top-0 inset-x-0 h-[2px] opacity-80"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${currentMoodConfig.accentColor} 50%, transparent 100%)`,
        }}
      />

      {/* Radial soft internal light reflection */}
      <div
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-48 h-48 rounded-full blur-3xl pointer-events-none opacity-20"
        style={{ background: currentMoodConfig.bulbColor }}
      />

      {/* Card Content */}
      <div className="relative z-10 space-y-6">
        {children}
      </div>
    </motion.div>
  );
};
