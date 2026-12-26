import React from 'react';
import { motion } from 'framer-motion';
import { useLamp } from '../../context/LampContext';
import { LightingMood } from '../../types/auth';
import { Sparkles, Flame, Moon } from 'lucide-react';

export const MoodSelector: React.FC = () => {
  const { mood, setMood, currentMoodConfig, isLampOn } = useLamp();

  const moodList: { id: LightingMood; icon: React.ReactNode; label: string; temp: string }[] = [
    {
      id: 'amber',
      icon: <Flame className="w-3.5 h-3.5" />,
      label: 'Amber 2200K',
      temp: 'Warm Tungsten',
    },
    {
      id: 'cyan',
      icon: <Sparkles className="w-3.5 h-3.5" />,
      label: 'Cyber Cyan',
      temp: '8500K Neon',
    },
    {
      id: 'sunset',
      icon: <Moon className="w-3.5 h-3.5" />,
      label: 'Sunset Dusk',
      temp: 'Twilight Coral',
    },
  ];

  return (
    <div className="flex items-center space-x-1 sm:space-x-1.5 p-1 rounded-full bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl">
      {moodList.map((m) => {
        const isActive = mood === m.id;
        return (
          <button
            key={m.id}
            onClick={() => setMood(m.id)}
            className={`relative flex items-center space-x-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs font-medium transition-all duration-300 ${
              isActive
                ? 'text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
            }`}
            aria-label={`Switch lighting to ${m.label}`}
          >
            {isActive && (
              <motion.div
                layoutId="activeMoodPill"
                className="absolute inset-0 rounded-full"
                style={{
                  background: isLampOn
                    ? `linear-gradient(135deg, ${currentMoodConfig.accentColor}33 0%, ${currentMoodConfig.accentColor}66 100%)`
                    : 'rgba(255, 255, 255, 0.1)',
                  border: `1px solid ${currentMoodConfig.accentBorder}`,
                  boxShadow: isLampOn ? `0 0 12px ${currentMoodConfig.accentColor}40` : 'none',
                }}
                transition={{ type: 'spring', stiffness: 450, damping: 30 }}
              />
            )}
            <span
              className="relative z-10"
              style={{ color: isActive ? currentMoodConfig.bulbColor : undefined }}
            >
              {m.icon}
            </span>
            <span className="relative z-10 font-medium tracking-tight hidden sm:inline">
              {m.label}
            </span>
            <span className="relative z-10 font-medium tracking-tight sm:hidden">
              {m.label.split(' ')[0]}
            </span>
          </button>
        );
      })}
    </div>
  );
};
