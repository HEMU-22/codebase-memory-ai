import React, { createContext, useContext, useState, useEffect } from 'react';
import { LightingMood, MoodConfig } from '../types/auth';

export const MOODS: Record<LightingMood, MoodConfig> = {
  amber: {
    id: 'amber',
    name: 'Amber 2200K',
    temperature: '2200K Warm Tungsten',
    beamGradient: 'linear-gradient(180deg, rgba(254, 215, 170, 0.42) 0%, rgba(245, 158, 11, 0.16) 45%, rgba(180, 83, 9, 0.03) 85%, transparent 100%)',
    radialGlow: 'radial-gradient(circle at 50% 12%, rgba(253, 230, 138, 0.6) 0%, rgba(245, 158, 11, 0.3) 30%, rgba(217, 119, 6, 0.08) 60%, transparent 80%)',
    bulbColor: '#fef08a',
    accentColor: '#f59e0b',
    accentBorder: 'rgba(245, 158, 11, 0.4)',
    dustColor: 'rgba(253, 230, 138, 0.7)',
    description: 'Cinematic warm incandescent radiance',
  },
  cyan: {
    id: 'cyan',
    name: 'Cyber Cyan',
    temperature: '8500K Electric Teal',
    beamGradient: 'linear-gradient(180deg, rgba(165, 243, 252, 0.42) 0%, rgba(6, 182, 212, 0.18) 45%, rgba(14, 116, 144, 0.03) 85%, transparent 100%)',
    radialGlow: 'radial-gradient(circle at 50% 12%, rgba(207, 250, 254, 0.6) 0%, rgba(6, 182, 212, 0.3) 30%, rgba(8, 145, 178, 0.08) 60%, transparent 80%)',
    bulbColor: '#a5f3fc',
    accentColor: '#06b6d4',
    accentBorder: 'rgba(6, 182, 212, 0.4)',
    dustColor: 'rgba(165, 243, 252, 0.7)',
    description: 'High-tech AI codebase intelligence',
  },
  sunset: {
    id: 'sunset',
    name: 'Sunset Dusk',
    temperature: '3200K Twilight Coral',
    beamGradient: 'linear-gradient(180deg, rgba(254, 205, 211, 0.42) 0%, rgba(244, 63, 94, 0.18) 45%, rgba(190, 18, 60, 0.03) 85%, transparent 100%)',
    radialGlow: 'radial-gradient(circle at 50% 12%, rgba(254, 205, 211, 0.6) 0%, rgba(244, 63, 94, 0.3) 30%, rgba(190, 24, 93, 0.08) 60%, transparent 80%)',
    bulbColor: '#fecdd3',
    accentColor: '#f43f5e',
    accentBorder: 'rgba(244, 63, 94, 0.4)',
    dustColor: 'rgba(254, 205, 211, 0.7)',
    description: 'Moody atmospheric twilight glow',
  },
};

interface LampContextType {
  isLampOn: boolean;
  toggleLamp: () => void;
  turnOnLamp: () => void;
  turnOffLamp: () => void;
  mood: LightingMood;
  setMood: (mood: LightingMood) => void;
  currentMoodConfig: MoodConfig;
  isPulling: boolean;
  setIsPulling: (val: boolean) => void;
  triggerPullSound: () => void;
}

const LampContext = createContext<LampContextType | undefined>(undefined);

export const LampProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLampOn, setIsLampOn] = useState(false);
  const [mood, setMood] = useState<LightingMood>('amber');
  const [isPulling, setIsPulling] = useState(false);

  // Play a soft mechanical brass click sound via Web Audio API synth
  const triggerPullSound = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      
      // Dual-click for realistic chain pull & release switch
      const now = ctx.currentTime;
      
      // Click 1 (chain tension)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(1400, now);
      osc1.frequency.exponentialRampToValueAtTime(320, now + 0.04);
      gain1.gain.setValueAtTime(0.18, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.05);

      // Click 2 (spring switch snap)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(800, now + 0.05);
      osc2.frequency.exponentialRampToValueAtTime(200, now + 0.09);
      gain2.gain.setValueAtTime(0.25, now + 0.05);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.05);
      osc2.stop(now + 0.11);
    } catch {
      // AudioContext unavailable or blocked by autoplay policy
    }
  };

  const toggleLamp = () => {
    triggerPullSound();
    setIsLampOn(prev => !prev);
  };

  const turnOnLamp = () => {
    if (!isLampOn) {
      triggerPullSound();
      setIsLampOn(true);
    }
  };

  const turnOffLamp = () => {
    if (isLampOn) {
      triggerPullSound();
      setIsLampOn(false);
    }
  };

  // Keyboard shortcut: Space or Enter to toggle lamp when outside text inputs
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'KeyL') {
        toggleLamp();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLampOn]);

  return (
    <LampContext.Provider
      value={{
        isLampOn,
        toggleLamp,
        turnOnLamp,
        turnOffLamp,
        mood,
        setMood,
        currentMoodConfig: MOODS[mood],
        isPulling,
        setIsPulling,
        triggerPullSound,
      }}
    >
      {children}
    </LampContext.Provider>
  );
};

export const useLamp = () => {
  const context = useContext(LampContext);
  if (!context) {
    throw new Error('useLamp must be used within a LampProvider');
  }
  return context;
};
