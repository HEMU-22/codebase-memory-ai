import React from 'react';
import { motion } from 'framer-motion';
import { useLamp } from '../../context/LampContext';

export const LightBeam: React.FC = () => {
  const { isLampOn, currentMoodConfig } = useLamp();

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden select-none z-0">
      {/* 1. Bulb Intense Core Corona */}
      <motion.div
        initial={false}
        animate={{
          opacity: isLampOn ? 1 : 0,
          scale: isLampOn ? 1 : 0.8,
        }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        style={{
          background: currentMoodConfig.radialGlow,
        }}
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[500px] sm:w-[900px] sm:h-[650px] rounded-full blur-2xl"
      />

      {/* 2. Conical Volumetric Light Beam */}
      <motion.div
        initial={false}
        animate={{
          opacity: isLampOn ? 0.85 : 0,
          scaleY: isLampOn ? 1 : 0.4,
        }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        className="absolute top-28 left-1/2 -translate-x-1/2 origin-top w-full max-w-4xl h-[85vh]"
        style={{
          background: currentMoodConfig.beamGradient,
          clipPath: 'polygon(42% 0%, 58% 0%, 95% 100%, 5% 100%)',
          filter: 'blur(30px)',
        }}
      />

      {/* 3. Secondary Softer Wider Diffuse Beam */}
      <motion.div
        initial={false}
        animate={{
          opacity: isLampOn ? 0.45 : 0,
        }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
        className="absolute top-24 left-1/2 -translate-x-1/2 origin-top w-full max-w-6xl h-full"
        style={{
          background: currentMoodConfig.beamGradient,
          clipPath: 'polygon(38% 0%, 62% 0%, 100% 100%, 0% 100%)',
          filter: 'blur(60px)',
        }}
      />

      {/* 4. Floor Reflection Pool */}
      <motion.div
        initial={false}
        animate={{
          opacity: isLampOn ? 0.35 : 0,
          scale: isLampOn ? 1 : 0.6,
        }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
        className="absolute bottom-[-10%] left-1/2 -translate-x-1/2 w-[800px] h-[300px] sm:w-[1200px] sm:h-[400px] rounded-[100%] blur-3xl"
        style={{
          background: `radial-gradient(ellipse at center, ${currentMoodConfig.accentColor}40 0%, ${currentMoodConfig.accentColor}10 50%, transparent 80%)`,
        }}
      />
    </div>
  );
};
