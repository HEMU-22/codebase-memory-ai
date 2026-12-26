import React from 'react';
import { useLamp } from '../../context/LampContext';
import { FastForward, Power } from 'lucide-react';

export const SkipButton: React.FC = () => {
  const { isLampOn, turnOnLamp } = useLamp();

  if (isLampOn) return null;

  return (
    <button
      onClick={turnOnLamp}
      className="group flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-[#111315] hover:bg-slate-800/90 border border-white/10 hover:border-amber-400/30 text-slate-300 hover:text-amber-200 text-xs  shadow-lg transition-all duration-300"
      aria-label="Skip lamp pull animation and illuminate directly"
    >
      <FastForward className="w-3.5 h-3.5 text-amber-400/80 group-hover:translate-x-0.5 transition-transform" />
      <span>Skip Animation</span>
      <span className="w-1 h-1 rounded-full bg-slate-600 group-hover:bg-amber-400" />
      <span className="text-[10px] text-slate-400 flex items-center space-x-0.5">
        <Power className="w-2.5 h-2.5 mr-0.5" />
        Instant On
      </span>
    </button>
  );
};
