import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { useLamp } from '../../context/LampContext';

interface Particle {
  id: number;
  x: number; // percentage
  startY: number; // percentage
  size: number;
  duration: number;
  delay: number;
  opacity: number;
  isFirefly: boolean;
}

export const DustParticles: React.FC = () => {
  const { isLampOn, currentMoodConfig } = useLamp();

  // Generate 45 deterministic particles with smooth random variation
  const particles: Particle[] = useMemo(() => {
    return Array.from({ length: 42 }).map((_, index) => {
      const isFirefly = index % 7 === 0;
      return {
        id: index,
        x: 25 + Math.random() * 50, // concentrated in center light cone
        startY: 20 + Math.random() * 70,
        size: isFirefly ? Math.random() * 2.5 + 2 : Math.random() * 2 + 1,
        duration: isFirefly ? Math.random() * 6 + 7 : Math.random() * 9 + 8,
        delay: Math.random() * 4,
        opacity: isFirefly ? 0.8 : Math.random() * 0.45 + 0.15,
        isFirefly,
      };
    });
  }, []);

  if (!isLampOn) return null;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-10">
      {particles.map((p) => (
        <motion.div
          key={p.id}
          initial={{
            x: `${p.x}vw`,
            y: `${p.startY}vh`,
            opacity: 0,
            scale: 0.8,
          }}
          animate={{
            x: [
              `${p.x}vw`,
              `${p.x + (p.isFirefly ? (Math.random() * 8 - 4) : 2)}vw`,
              `${p.x - (p.isFirefly ? (Math.random() * 8 - 4) : 2)}vw`,
              `${p.x}vw`,
            ],
            y: [
              `${p.startY}vh`,
              `${p.startY - (p.isFirefly ? 15 : 25)}vh`,
            ],
            opacity: p.isFirefly
              ? [0, p.opacity, 0.2, p.opacity * 1.2, 0]
              : [0, p.opacity, p.opacity * 0.8, 0],
            scale: p.isFirefly ? [0.8, 1.3, 0.9, 1.2, 0.8] : 1,
          }}
          transition={{
            duration: p.duration,
            repeat: Infinity,
            delay: p.delay,
            ease: 'easeInOut',
          }}
          className="absolute rounded-full"
          style={{
            width: `${p.size}px`,
            height: `${p.size}px`,
            backgroundColor: p.isFirefly ? currentMoodConfig.bulbColor : currentMoodConfig.dustColor,
            boxShadow: p.isFirefly
              ? `0 0 10px 2px ${currentMoodConfig.accentColor}, 0 0 20px 4px ${currentMoodConfig.bulbColor}`
              : `0 0 4px ${currentMoodConfig.dustColor}`,
          }}
        />
      ))}
    </div>
  );
};
