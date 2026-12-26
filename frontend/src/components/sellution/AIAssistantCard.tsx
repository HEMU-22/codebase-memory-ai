import React, { useState } from 'react';
import { Sparkles, ArrowRight, X } from 'lucide-react';

export const AIAssistantCard: React.FC = () => {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <div className="relative rounded-[20px] overflow-hidden p-6 sm:p-7 shadow-[0_20px_50px_rgba(59,31,92,0.4)] flex flex-col items-center justify-between text-center font-['Outfit'] border border-white/[0.12] transition-all duration-300 group"
        style={{
          background: 'linear-gradient(135deg, #3B1F5C 0%, #6B3FA0 100%)',
        }}
      >
        {/* Glowing Concentric Rings Background */}
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden opacity-35">
          <div className="w-96 h-96 rounded-full border border-[#D4C8FF]/20 animate-pulse" />
          <div className="absolute w-72 h-72 rounded-full border border-[#D4C8FF]/30" />
          <div className="absolute w-48 h-48 rounded-full border border-[#D4C8FF]/40" />
          <div className="absolute w-28 h-28 rounded-full bg-[#C584FE]/20 blur-xl" />
        </div>

        {/* Centered Glossy Orb with "AI" in Lavender */}
        <div className="relative my-2 z-10">
          {/* Outer glow ring */}
          <div className="w-20 h-20 rounded-full bg-gradient-to-b from-[#C584FE] via-[#8545D6] to-[#481E7F] p-0.5 shadow-[0_0_35px_rgba(197,132,254,0.55)] group-hover:scale-105 transition-transform duration-300">
            {/* Inner glossy glass sphere */}
            <div className="w-full h-full rounded-full bg-gradient-to-tr from-[#25103F] via-[#481D7D] to-[#8C4EE0] flex items-center justify-center relative overflow-hidden">
              {/* Specular gloss reflection highlight on top-left */}
              <div className="absolute top-1.5 left-2.5 w-6 h-3 rounded-full bg-white/40 blur-[1px] transform -rotate-25" />
              <div className="absolute bottom-1 right-2 w-4 h-2 rounded-full bg-[#D4C8FF]/30 blur-[2px]" />

              {/* Lavender AI Text */}
              <span className="text-xl font-bold tracking-wider text-[#D4C8FF] drop-shadow-[0_0_10px_#D4C8FF]">
                AI
              </span>
            </div>
          </div>
        </div>

        {/* Heading: "Your Personal" (line 1), "Sales Assistant" (line 2 in lighter lavender) */}
        <div className="my-3 z-10">
          <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight leading-snug">
            Your Personal
            <span className="block text-[#D4C8FF] font-medium text-base sm:text-lg">
              Sales Assistant
            </span>
          </h3>
        </div>

        {/* White Pill Button "Get Started" with Dark Text */}
        <button
          onClick={() => setModalOpen(true)}
          className="relative z-10 w-full max-w-[200px] py-2.5 px-6 rounded-full font-semibold text-sm text-[#0E0717] bg-white hover:bg-slate-100 shadow-[0_4px_20px_rgba(255,255,255,0.25)] hover:shadow-[0_6px_30px_rgba(212,200,255,0.5)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer flex items-center justify-center space-x-1.5"
        >
          <span>Get Started</span>
          <ArrowRight className="w-3.5 h-3.5 text-[#0E0717]" />
        </button>
      </div>

      {/* Interactive AI Assistant Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md font-['Outfit']">
          <div className="relative w-full max-w-md rounded-3xl bg-[#1A0E2E] border border-white/[0.12] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-full bg-[#6B3FA0] flex items-center justify-center text-xs font-bold text-[#D4C8FF]">
                  AI
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white">Sellution AI Assistant</h4>
                  <p className="text-[10px] text-[#A198BA]">Real-time sales optimization engine</p>
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-[#A198BA] hover:text-white hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-[#D4C8FF]">
              <p className="text-white font-medium">Recommended Insights for February 2025:</p>
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-start space-x-2">
                <Sparkles className="w-4 h-4 text-[#00E890] shrink-0 mt-0.5" />
                <span>Peak conversion hours are <strong>Wednesdays at 2:00 PM</strong> with an average ticket value of $1,480.</span>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-start space-x-2">
                <Sparkles className="w-4 h-4 text-[#C584FE] shrink-0 mt-0.5" />
                <span>Olivia Carter is trending <strong>+6.21% above quota</strong>. Recommend assigning enterprise leads.</span>
              </div>
            </div>

            <button
              onClick={() => setModalOpen(false)}
              className="w-full py-2.5 rounded-xl font-medium text-xs text-[#0E0717] bg-[#00E890] hover:bg-[#00d482] transition-colors"
            >
              Apply Strategy Suggestions
            </button>
          </div>
        </div>
      )}
    </>
  );
};
