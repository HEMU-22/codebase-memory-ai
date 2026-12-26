import React, { useState, useEffect } from 'react';
import {
  Compass,
  GraduationCap,
  FileCode2,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { OnboardingGuideResponse } from '../../types/api';

export const AIDeveloperOnboardingScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const [guide, setGuide] = useState<OnboardingGuideResponse | null>(null);
  const [level, setLevel] = useState<'Beginner' | 'Advanced'>('Beginner');
  const [, setIsLoading] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);

  const fetchGuide = async () => {
    if (!selectedProject) return;
    setIsLoading(true);
    try {
      const res = await apiClient.getOnboardingGuide(selectedProject.id, level);
      if (res.success && res.data) {
        setGuide(res.data);
      }
    } catch (err) {
      console.error('Failed to load onboarding guide:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchGuide();
  }, [selectedProject?.id, level]);

  const toggleStepCompleted = (step: number) => {
    setCompletedSteps((prev) =>
      prev.includes(step) ? prev.filter((s) => s !== step) : [...prev, step]
    );
  };

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1F2428]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Compass className="w-6 h-6 text-teal-400" />
            AI Developer Onboarding Companion
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Accelerate developer ramp-up with architecture introductions, entry points, and step-by-step codebase walkthroughs.
          </p>
        </div>

        {/* Level Switcher */}
        <div className="flex bg-[#111315] border border-[#1F2428] rounded-[4px] p-1">
          <button
            onClick={() => setLevel('Beginner')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              level === 'Beginner'
                ? 'bg-teal-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Beginner Mode
          </button>
          <button
            onClick={() => setLevel('Advanced')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              level === 'Advanced'
                ? 'bg-teal-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Senior Architect
          </button>
        </div>
      </div>

      {/* High-Level Overview Card */}
      <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-6 space-y-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-teal-400 flex items-center gap-1.5">
          <GraduationCap className="w-4 h-4" />
          Project Architecture Introduction
        </span>
        <h2 className="text-base font-bold text-white">
          {guide?.project_name || selectedProject?.name || 'Codebase Overview'}
        </h2>
        <p className="text-xs text-slate-300 leading-relaxed bg-[#0A0A0A] p-4 rounded-[4px] border border-slate-850">
          {guide?.high_level_intro || 'Scanning project documentation and directory structures...'}
        </p>

        {/* Entry Points List */}
        <div className="pt-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block mb-2">
            Identified Entry Points & Bootstrappers:
          </span>
          <div className="flex flex-wrap gap-2">
            {guide?.entry_points.map((entry, idx) => (
              <span
                key={idx}
                className="font-mono text-xs bg-[#0A0A0A] text-teal-300 border border-[#1F2428] px-3 py-1 rounded-lg flex items-center gap-2"
              >
                <FileCode2 className="w-3.5 h-3.5 text-teal-400" />
                {entry}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Guided Sequential Learning Path */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-400" />
            Guided Progressive Learning Path ({level})
          </h3>
          <span className="text-xs font-mono text-slate-400">
            {completedSteps.length} of {guide?.guided_path.length || 0} completed
          </span>
        </div>

        <div className="space-y-3">
          {guide?.guided_path.map((item) => {
            const isDone = completedSteps.includes(item.step);
            return (
              <div
                key={item.step}
                className={`p-5 rounded-[4px] border transition-all ${
                  isDone
                    ? 'bg-[#0A0C0E]/50 border-[#1F2428]/60 opacity-75'
                    : 'bg-[#111315] border-[#1F2428] hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => toggleStepCompleted(item.step)}
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-colors mt-0.5 ${
                        isDone
                          ? 'bg-emerald-500 text-slate-950'
                          : 'border border-slate-700 text-slate-400 hover:border-teal-500'
                      }`}
                    >
                      {isDone ? <CheckCircle2 className="w-4 h-4" /> : item.step}
                    </button>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-semibold uppercase text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded border border-teal-500/20">
                          {item.category}
                        </span>
                        <h4 className="font-semibold text-xs text-white">{item.title}</h4>
                      </div>
                      <p className="text-xs text-slate-300 mt-2 leading-relaxed">{item.explanation}</p>
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <span className="font-mono text-xs text-teal-300 block bg-[#0A0A0A] px-2.5 py-1 rounded border border-[#1F2428]">
                      {item.file_path}
                    </span>
                    {item.line_range && (
                      <span className="text-[10px] font-mono text-slate-500 block mt-1">
                        {item.line_range}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
