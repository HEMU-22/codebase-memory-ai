import React, { useState } from 'react';
import {
  Bot,
  ArrowRight,
  BookOpen,
  Bug,
  Brain,
  Wrench,
  Loader2,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { ChatResponse } from '../../types/api';

interface AIAssistantFeatureCardProps {
  onNavigateToChat?: (initialPrompt?: string) => void;
}

export const AIAssistantFeatureCard: React.FC<AIAssistantFeatureCardProps> = ({
  onNavigateToChat,
}) => {
  const { selectedProject, setActiveScreen } = useApp();
  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [lastResponse, setLastResponse] = useState<ChatResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const quickActions = [
    {
      id: 'explain',
      label: 'Explain Code',
      icon: BookOpen,
      query: 'Explain the core architecture and key modules of this project.',
      color: 'hover:border-cyan-500/50 hover:text-cyan-300 text-slate-300',
    },
    {
      id: 'issues',
      label: 'Find Issues',
      icon: Bug,
      query: 'Scan for potential security flaws, unhandled exceptions, and edge cases.',
      color: 'hover:border-amber-500/50 hover:text-amber-300 text-slate-300',
    },
    {
      id: 'memory',
      label: 'Add Memory',
      icon: Brain,
      query: 'What are the most critical architectural decisions that should be committed to project memory?',
      color: 'hover:border-purple-500/50 hover:text-purple-300 text-slate-300',
    },
    {
      id: 'refactor',
      label: 'Refactor',
      icon: Wrench,
      query: 'Identify high-complexity functions or code duplication that can be refactored.',
      color: 'hover:border-emerald-500/50 hover:text-emerald-300 text-slate-300',
    },
  ];

  const handleAsk = async (queryText?: string) => {
    const textToSend = (queryText || prompt).trim();
    if (!textToSend || !selectedProject) return;

    setIsLoading(true);
    setErrorMsg(null);
    setLastResponse(null);

    try {
      const res = await apiClient.chatWithCodebase(selectedProject.id, textToSend);
      if (res.success && res.data) {
        setLastResponse(res.data);
      } else {
        setErrorMsg('No response returned from the AI model.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to query codebase AI assistant.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickAction = (q: string) => {
    setPrompt(q);
    handleAsk(q);
  };

  return (
    <div className="relative overflow-hidden rounded-[4px] bg-gradient-to-br from-[#0F1115]/95 via-[#091424] to-[#0A0A0A] border border-[#1F2428] p-6 shadow-2xl ">
      {/* Background ambient lighting glow */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
      <div className="absolute bottom-0 left-1/3 w-60 h-60 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header with Cybernetic Assistant Visual */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-4">
          {/* Cybernetic Bot Avatar with pulsating ring */}
          <div className="relative flex-shrink-0">
            <div className="w-14 h-14 rounded-[4px] bg-gradient-to-tr from-cyan-600 via-blue-600 to-indigo-600 p-[1.5px] shadow-lg shadow-cyan-500/20">
              <div className="w-full h-full rounded-[4px] bg-[#081120] flex items-center justify-center relative overflow-hidden">
                <Bot className="w-7 h-7 text-cyan-400" />
                <div className="absolute inset-0 bg-gradient-to-t from-cyan-500/20 to-transparent pointer-events-none" />
              </div>
            </div>
            {/* Live Indicator Dot */}
            <span className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500 border-2 border-[#0F1115]" />
            </span>
          </div>

          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                Codebase Memory AI
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Neural RAG
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Your AI teammate that understands your entire codebase with zero hallucination.
            </p>
          </div>
        </div>

        {/* Selected Project indicator */}
        <div className="flex items-center gap-2 self-start md:self-auto bg-[#081220]/80 border border-[#1A2E4C] rounded-lg px-3 py-1.5 text-xs text-slate-300 font-mono">
          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="truncate max-w-[140px] text-cyan-200">
            {selectedProject ? selectedProject.name : 'No Project Selected'}
          </span>
        </div>
      </div>

      {/* 4 Quick Actions Chips */}
      <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.id}
              onClick={() => handleQuickAction(action.query)}
              disabled={isLoading || !selectedProject}
              className={`flex items-center gap-2 px-3 py-2.5 rounded-[4px] bg-[#091526]/70 border border-[#162742] ${action.color} text-xs font-medium transition-all hover:bg-[#0E2038] hover:shadow-md disabled:opacity-40 disabled:pointer-events-none group text-left`}
            >
              <Icon className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110" />
              <span className="truncate">{action.label}</span>
            </button>
          );
        })}
      </div>

      {/* Interactive Prompt Input */}
      <div className="relative z-10 mb-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="relative flex items-center"
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={isLoading || !selectedProject}
            placeholder={
              selectedProject
                ? `Ask anything about ${selectedProject.name}... (e.g. How does authentication work?)`
                : 'Please select a project to ask questions...'
            }
            className="w-full pl-4 pr-24 py-3.5 rounded-[4px] bg-[#060E1A]/90 border border-[#1F3556] text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all font-sans shadow-inner disabled:opacity-50"
          />
          <div className="absolute right-2 flex items-center gap-1.5">
            <button
              type="submit"
              disabled={isLoading || !prompt.trim() || !selectedProject}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-xs font-semibold text-slate-950 hover:brightness-110 transition-all shadow-md shadow-cyan-500/25 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Thinking...</span>
                </>
              ) : (
                <>
                  <span>Ask AI</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Live Response Panel (when query executed) */}
      {lastResponse && (
        <div className="relative z-10 mt-4 rounded-[4px] bg-[#07111E] border border-cyan-500/30 p-4 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center justify-between mb-2 pb-2 border-b border-[#172B47]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-semibold text-slate-200">Grounding Answer</span>
              <span className="text-[10px] text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded font-mono border border-cyan-800/40">
                {lastResponse.citations?.length || 0} AST Citations
              </span>
            </div>
            <button
              onClick={() => {
                if (onNavigateToChat) {
                  onNavigateToChat(prompt);
                } else {
                  setActiveScreen('chat');
                }
              }}
              className="flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 transition-colors"
            >
              <span>Open in Full Chat</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed max-h-96 overflow-y-auto whitespace-pre-wrap font-sans pr-1 scrollbar-thin">
            {lastResponse.response || (lastResponse as any).answer}
          </p>

          {lastResponse.citations && lastResponse.citations.length > 0 && (
            <div className="mt-3 pt-2 border-t border-[#1F2428] flex flex-wrap gap-2">
              {lastResponse.citations.slice(0, 3).map((cit, idx) => (
                <span
                  key={idx}
                  className="text-[10px] font-mono bg-[#0B1A2C] border border-[#1A3456] text-cyan-300 px-2 py-0.5 rounded truncate max-w-[200px]"
                >
                  {cit.file_path} {cit.start_line ? `:${cit.start_line}` : ''}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="relative z-10 mt-3 rounded-lg bg-red-950/40 border border-red-500/30 px-3 py-2 text-xs text-red-300 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button
            onClick={() => setErrorMsg(null)}
            className="text-red-400 hover:text-red-200 text-xs ml-2 font-mono"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
};
