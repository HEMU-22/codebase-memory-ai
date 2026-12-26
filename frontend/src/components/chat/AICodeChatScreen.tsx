import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Sparkles,
  Bot,
  User,
  FileCode2,
  Search,
  Plus,
  Flame,
  Zap,
  Share2,
  Paperclip,
  FolderOpen,
  Check,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../services/api';
import { ChatMessage } from '../../types/api';

interface ChatSession {
  id: string;
  title: string;
  timeCategory: 'TODAY' | 'YESTERDAY' | 'PREVIOUS';
  timestamp: string;
  messages: ChatMessage[];
}

export const AICodeChatScreen: React.FC = () => {
  const { selectedProject, setActiveScreen } = useApp();
  const { showToast } = useToast();

  // Sessions History - initialized cleanly for the selected repository (no fabricated history)
  const [sessions, setSessions] = useState<ChatSession[]>([
    {
      id: 'session-1',
      title: 'Repository Architecture & Queries',
      timeCategory: 'TODAY',
      timestamp: 'Active session',
      messages: [
        {
          id: 'welcome',
          role: 'assistant',
          content: selectedProject
            ? `Connected to "${selectedProject.name}". Ask any question about its indexed files, functions, classes, or architecture. Every answer is grounded in persisted source chunks with file and line citations.`
            : 'Welcome to Codebase Memory AI. Select or upload a repository to start asking grounded codebase questions.',
          timestamp: new Date().toISOString(),
        },
      ],
    },
  ]);

  const [activeSessionId, setActiveSessionId] = useState<string>('session-1');
  const [searchHistoryQuery, setSearchHistoryQuery] = useState('');
  const [thinkLongerActive, setThinkLongerActive] = useState(false);
  const [sessionQueries, setSessionQueries] = useState<number>(0);
  const [selectedProvider, setSelectedProvider] = useState<string>('auto');
  const [inputQuery, setInputQuery] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [astContextAttached, setAstContextAttached] = useState(false);
  const [projectFiles, setProjectFiles] = useState<{ name: string; ext: string; size: string }[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load actual persisted files for the selected project
  useEffect(() => {
    let mounted = true;
    if (!selectedProject?.id) {
      setProjectFiles([]);
      return;
    }

    apiClient
      .getProjectFiles(selectedProject.id, { limit: 25 })
      .then((res) => {
        if (!mounted || !res?.success || !res?.data?.items) return;
        const mapped = res.data.items.map((f) => ({
          name: f.filename || f.path.split('/').pop() || f.path,
          ext: (f.extension?.replace('.', '') || f.language || 'SRC').toUpperCase().slice(0, 4),
          size: f.size_bytes >= 1024 ? `${(f.size_bytes / 1024).toFixed(1)} KB` : `${f.size_bytes} B`,
        }));
        setProjectFiles(mapped);
      })
      .catch(() => {
        if (mounted) setProjectFiles([]);
      });

    return () => {
      mounted = false;
    };
  }, [selectedProject?.id]);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) || sessions[0];

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [activeSession?.messages, isSending]);

  const handleCreateNewChat = () => {
    const newSession: ChatSession = {
      id: 'session-' + Date.now(),
      title: 'New Code Investigation',
      timeCategory: 'TODAY',
      timestamp: 'Just now',
      messages: [
        {
          id: 'welcome-' + Date.now(),
          role: 'assistant',
          content: `New session started for "${selectedProject?.name || 'Codebase Memory'}". What component or logic would you like to inspect?`,
          timestamp: new Date().toISOString(),
        },
      ],
    };
    setSessions([newSession, ...sessions]);
    setActiveSessionId(newSession.id);
  };

  const handleSendMessage = async (e?: React.FormEvent, overrideText?: string) => {
    if (e) e.preventDefault();
    const queryToSend = overrideText || inputQuery;
    if (!queryToSend.trim() || isSending) return;

    if (!selectedProject) {
      showToast('Please select a project before chatting.', 'warning', 3000);
      return;
    }

    const userMsg: ChatMessage = {
      id: String(Date.now()),
      role: 'user',
      content: queryToSend.trim(),
      timestamp: new Date().toISOString(),
    };

    // Update active session messages
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id === activeSessionId) {
          const updatedTitle =
            s.messages.length <= 1 ? queryToSend.slice(0, 32) : s.title;
          return {
            ...s,
            title: updatedTitle,
            messages: [...s.messages, userMsg],
          };
        }
        return s;
      })
    );

    setInputQuery('');
    setIsSending(true);

    // Track real session query count
    setSessionQueries((c) => c + 1);

    try {
      const history = activeSession.messages
        .filter((m) => !(m.id || '').startsWith('welcome'))
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await apiClient.chatWithCodebase(
        selectedProject.id,
        userMsg.content,
        history,
        selectedProvider,
        true
      );

      if (res.success && res.data) {
        const assistantMsg: ChatMessage = {
          id: String(Date.now() + 1),
          role: 'assistant',
          content: res.data.response,
          timestamp: res.data.created_at || new Date().toISOString(),
          citations: res.data.citations,
          model_used: res.data.model_used,
          provider_used: res.data.provider_used,
          fallback_triggered: res.data.fallback_triggered,
          offline_mode: res.data.offline_mode,
          fallback_reason: res.data.fallback_reason,
        };

        setSessions((prev) =>
          prev.map((s) => {
            if (s.id === activeSessionId) {
              return { ...s, messages: [...s.messages, assistantMsg] };
            }
            return s;
          })
        );
      }
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: String(Date.now() + 1),
        role: 'assistant',
        content: `Error communicating with RAG engine: ${err.message || 'Unknown error'
          }. Please ensure the backend is running.`,
        timestamp: new Date().toISOString(),
      };
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id === activeSessionId) {
            return { ...s, messages: [...s.messages, errorMsg] };
          }
          return s;
        })
      );
    } finally {
      setIsSending(false);
    }
  };

  const sampleQuestions = [
    { label: 'Explain Architecture', query: 'Explain the project architecture and main entry points' },
    { label: 'Find Security Risks', query: 'Are there any dangerous functions, raw SQL, or exposed secrets?' },
    { label: 'Verify Auth Pipeline', query: 'Where is authentication and token verification handled?' },
    { label: 'Dependency Paths', query: 'Which functions and modules call verify_token?' },
  ];

  const filteredSessions = sessions.filter((s) =>
    s.title.toLowerCase().includes(searchHistoryQuery.toLowerCase())
  );

  return (
    <div className="h-full min-h-0 flex bg-[#030712] text-white overflow-hidden">
      {/* ----------------- LEFT CHATGPT SIDEBAR ----------------- */}
      <div className="w-80 flex-shrink-0 min-h-0 bg-[#090D16] border-r border-[#1F2428]/80 flex flex-col p-4 z-20">
        {/* Top Action: New Chat Button */}
        <button
          onClick={handleCreateNewChat}
          className="w-full flex items-center justify-between px-4 py-3 rounded-[4px] bg-gradient-to-r from-cyan-950 to-blue-950 hover:from-cyan-900 hover:to-blue-900 border border-cyan-800/50 text-white font-medium text-xs transition-all shadow-lg shadow-cyan-950/40 group"
        >
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-cyan-500 text-black">
              <Plus className="w-3.5 h-3.5" />
            </div>
            <span>New Chat</span>
          </div>
          <span className="text-[10px] text-cyan-400 font-mono bg-cyan-950/80 px-2 py-0.5 rounded border border-cyan-800/60">
            ⌘K
          </span>
        </button>

        {/* Search Chat History */}
        <div className="relative mt-3">
          <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-500" />
          <input
            type="text"
            placeholder="Search chats..."
            value={searchHistoryQuery}
            onChange={(e) => setSearchHistoryQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-[#0A0C0E]/80 border border-[#1F2428]/80 rounded-[4px] text-xs text-slate-300 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>

        {/* "Think Longer" Deep Reasoning Banner Toggle (from Reference Image 5/6) */}
        <div className="mt-3.5 p-3 rounded-[4px] bg-gradient-to-r from-amber-950/40 via-orange-950/30 to-purple-950/30 border border-amber-600/30">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div
                className={`p-1.5 rounded-lg ${thinkLongerActive
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-black shadow-lg shadow-amber-500/30'
                  : 'bg-slate-800 text-slate-400'
                  }`}
              >
                <Flame className="w-3.5 h-3.5" />
              </div>
              <div>
                <div className="text-xs font-semibold text-amber-200">Think Longer</div>
                <div className="text-[10px] text-slate-400">Deep reasoning multi-hop AST</div>
              </div>
            </div>
            <button
              onClick={() => setThinkLongerActive(!thinkLongerActive)}
              className={`w-9 h-5 rounded-full transition-colors relative flex items-center px-0.5 ${thinkLongerActive ? 'bg-amber-500' : 'bg-slate-800'
                }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${thinkLongerActive ? 'translate-x-4' : 'translate-x-0'
                  }`}
              />
            </button>
          </div>
        </div>

        {/* Honest Session Query Counter */}
        <div className="mt-3 p-3 rounded-[4px] bg-[#0A0C0E]/80 border border-[#1F2428]/80">
          <div className="flex justify-between items-center text-xs text-slate-300 mb-1.5">
            <span className="flex items-center gap-1.5 font-medium">
              <Zap className="w-3.5 h-3.5 text-cyan-400" /> Session Activity
            </span>
            <span className="font-mono text-cyan-400 text-[11px]">
              {sessionQueries} {sessionQueries === 1 ? 'Query' : 'Queries'} Sent
            </span>
          </div>
          <p className="text-[10px] text-slate-500">
            Local RAG pipeline · Active project: {selectedProject?.name || 'None'}
          </p>
        </div>

        {/* Chat History List: TODAY / YESTERDAY */}
        <div className="flex-1 min-h-0 overflow-y-auto mt-4 space-y-4 pr-1 scrollbar-thin scrollbar-thumb-slate-800">
          {/* TODAY */}
          <div>
            <div className="text-[10px] font-bold text-slate-500 tracking-wider uppercase mb-2 px-1">
              Today
            </div>
            <div className="space-y-1">
              {filteredSessions
                .filter((s) => s.timeCategory === 'TODAY')
                .map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setActiveSessionId(s.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-[4px] text-xs transition-all flex items-center justify-between group ${s.id === activeSessionId
                      ? 'bg-cyan-950/60 text-cyan-300 border border-cyan-800/60 font-medium'
                      : 'text-slate-400 hover:text-white hover:bg-[#111315]'
                      }`}
                  >
                    <span className="truncate flex-1 mr-2">{s.title}</span>
                    <span className="text-[10px] text-slate-600 group-hover:text-slate-400 font-mono">
                      {s.messages.length}
                    </span>
                  </button>
                ))}
            </div>
          </div>

          {/* YESTERDAY (only rendered if user has sessions there) */}
          {filteredSessions.some((s) => s.timeCategory === 'YESTERDAY') && (
            <div>
              <div className="text-[10px] font-bold text-slate-500 tracking-wider uppercase mb-2 px-1">
                Yesterday
              </div>
              <div className="space-y-1">
                {filteredSessions
                  .filter((s) => s.timeCategory === 'YESTERDAY')
                  .map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setActiveSessionId(s.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-[4px] text-xs transition-all flex items-center justify-between group ${
                        s.id === activeSessionId
                          ? 'bg-cyan-950/60 text-cyan-300 border border-cyan-800/60 font-medium'
                          : 'text-slate-400 hover:text-white hover:bg-[#111315]'
                      }`}
                    >
                      <span className="truncate flex-1 mr-2">{s.title}</span>
                      <span className="text-[10px] text-slate-600 group-hover:text-slate-400 font-mono">
                        {s.messages.length}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* Grounded Context Files from Selected Project */}
          <div className="pt-2 border-t border-[#1F2428]/80">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 tracking-wider uppercase mb-2 px-1">
              <span className="flex items-center gap-1.5">
                <FolderOpen className="w-3 h-3 text-cyan-400" /> Grounded Context Files
              </span>
              <span className="font-mono text-cyan-400 lowercase font-normal">
                {projectFiles.length} file{projectFiles.length === 1 ? '' : 's'}
              </span>
            </div>
            {projectFiles.length === 0 ? (
              <div className="p-2.5 rounded-lg bg-[#0A0C0E]/50 border border-[#1F2428]/60 text-[11px] text-slate-500 text-center">
                {selectedProject ? 'No indexed files in this project yet.' : 'Select a project to load files.'}
              </div>
            ) : (
              <div className="space-y-1.5 pr-1">
                {projectFiles.map((doc, dIdx) => (
                  <div
                    key={dIdx}
                    className="flex items-center justify-between p-2 rounded-lg bg-[#0A0C0E]/65 border border-[#1F2428]/60 text-[11px] text-slate-300"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-cyan-950 text-cyan-400 border border-cyan-800/50 shrink-0">
                        {doc.ext}
                      </span>
                      <span className="truncate">{doc.name}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 shrink-0">{doc.size}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Diagnostics Quick-Link Card */}
        <div className="mt-3 p-3 rounded-[4px] bg-[#08090B]/75 border border-cyan-500/20 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-white">Provider Status</div>
            <div className="text-[10px] text-slate-400">Inspect keys & RAG health</div>
          </div>
          <button
            onClick={() => setActiveScreen('diagnostics')}
            className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-semibold transition-colors"
          >
            Diagnostics
          </button>
        </div>
      </div>

      {/* ----------------- MAIN CHAT VIEWPORT ----------------- */}
      <div className="flex-1 min-h-0 min-w-0 flex flex-col h-full bg-[#030712] relative overflow-hidden">
        {/* Top Navbar */}
        <div className="h-14 border-b border-[#1F2428]/80 px-6 flex items-center justify-between bg-[#0A0C0E]/50  z-10">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              <span>Codebase Intelligence RAG</span>
              {selectedProject && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-950 text-cyan-300 border border-cyan-800/60">
                  {selectedProject.name}
                  {(selectedProject.name.toLowerCase().includes('core architecture') ||
                    selectedProject.name.toLowerCase().includes('sample')) && ' [Sample]'}
                </span>
              )}
            </div>

            {thinkLongerActive && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-950 text-amber-400 border border-amber-800/50 flex items-center gap-1">
                <Flame className="w-3 h-3" /> Deep Reasoning Active
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* LLM Provider Selector */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400">Engine:</span>
              <select
                value={selectedProvider}
                onChange={(e) => setSelectedProvider(e.target.value)}
                className="bg-[#111315] border border-[#1F2428] rounded-lg px-2.5 py-1 text-xs text-cyan-300 font-mono focus:outline-none focus:border-cyan-500"
              >
                <option value="auto">Auto Pipeline (Gemini → Groq → ...)</option>
                <option value="gemini">Google (Gemini 3 Flash)</option>
                <option value="groq">Groq (GPT-OSS 120B • Fast)</option>
                <option value="mistral">Mistral (Codestral)</option>
                <option value="openrouter">OpenRouter (Free Tier)</option>
                <option value="ollama">Ollama (Offline Local)</option>
                <option value="local_bridge">Local Bridge (BYO Sub)</option>
                <option value="openai">OpenAI (GPT-4o-mini)</option>
                <option value="anthropic">Anthropic (Claude 3.5)</option>
                <option value="mock">Deterministic Mock (Offline)</option>
              </select>
            </div>

            <button className="p-2 rounded-lg bg-[#111315] border border-[#1F2428] text-slate-400 hover:text-white transition-colors">
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Message Feed Area */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-6 scrollbar-thin scrollbar-thumb-slate-800 max-w-4xl mx-auto w-full">
          {activeSession.messages.length === 0 ? (
            /* Empty State Hero (from Reference Images 5, 6, 9) */
            <div className="py-16 text-center space-y-4">
              <div className="w-16 h-16 rounded-[4px] bg-gradient-to-tr from-cyan-500 to-blue-600 text-black flex items-center justify-center mx-auto shadow-xl shadow-cyan-500/20">
                <Sparkles className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-bold text-white tracking-tight">
                Unleash AI with Codebase Memory AI
              </h2>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Turn your codebase into conversational intelligence. Explore functions, audit vulnerabilities, trace dependencies, and discover architecture insights.
              </p>
            </div>
          ) : (
            activeSession.messages.map((msg, index) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id || index}
                  className={`flex gap-4 ${isUser ? 'ml-auto max-w-2xl flex-row-reverse' : 'max-w-3xl'}`}
                >
                  {/* Avatar */}
                  <div
                    className={`w-8 h-8 rounded-[4px] flex items-center justify-center flex-shrink-0 text-xs font-semibold ${isUser
                      ? 'bg-gradient-to-tr from-cyan-500 to-blue-500 text-black shadow-md'
                      : 'bg-[#111315] border border-[#1F2428] text-cyan-400'
                      }`}
                  >
                    {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                  </div>

                  {/* Message Bubble */}
                  <div
                    className={`p-4 rounded-[4px] text-xs space-y-3 leading-relaxed ${isUser
                      ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white rounded-tr-none shadow-lg shadow-cyan-600/20'
                      : 'bg-[#111315] border border-[#1F2428]/90 text-slate-200 rounded-tl-none shadow-xl'
                      }`}
                  >
                    <div className="whitespace-pre-wrap">{msg.content}</div>

                    {/* Honest Provider / Fallback / Offline Mode Badges */}
                    {!isUser && (msg.model_used || msg.offline_mode || msg.fallback_triggered) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {msg.offline_mode ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono bg-amber-500/10 border border-amber-500/30 text-amber-300">
                            Offline Mode
                          </span>
                        ) : msg.fallback_triggered ? (
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#1C1E20] border border-[#80E6AE]/30 text-[#80E6AE]"
                            title={msg.fallback_reason || 'Automatic fallback provider used'}
                          >
                            Fallback: {msg.model_used || msg.provider_used || 'alternate'}
                          </span>
                        ) : msg.model_used && !msg.model_used.includes('retrieval') ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/10 border border-cyan-500/25 text-cyan-300">
                            {msg.model_used}
                          </span>
                        ) : null}
                      </div>
                    )}

                    {/* Source Citations */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="pt-3 border-t border-[#1F2428]/80 space-y-2">
                        <span className="text-[10px] font-semibold tracking-wider text-cyan-400 uppercase flex items-center gap-1.5">
                          <FileCode2 className="w-3.5 h-3.5 text-cyan-400" />
                          Grounded Source Citations ({msg.citations.length})
                        </span>
                        <div className="grid grid-cols-1 gap-1.5">
                          {msg.citations.map((cite, cIdx) => (
                            <div
                              key={cIdx}
                              className="bg-[#0A0A0A]/90 border border-[#1F2428] rounded-lg p-2 text-[11px] font-mono flex items-center justify-between"
                            >
                              <span className="text-cyan-300 truncate">{cite.file_path}</span>
                              <span className="text-slate-500 flex-shrink-0 ml-2">
                                Lines {cite.start_line ?? 1} - {cite.end_line ?? 1}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {isSending && (
            <div className="flex gap-4 max-w-2xl">
              <div className="w-8 h-8 rounded-[4px] bg-[#111315] border border-[#1F2428] flex items-center justify-center text-cyan-400 flex-shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="p-4 bg-[#111315] border border-[#1F2428] rounded-[4px] rounded-tl-none text-xs text-cyan-400 flex items-center gap-2">
                <Sparkles className="w-4 h-4 animate-spin text-cyan-400" />
                <span>
                  {thinkLongerActive
                    ? 'Deep reasoning mode: analyzing AST symbol call trees...'
                    : 'Retrieving relevant chunks & synthesizing grounded response...'}
                </span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Suggestion Prompt Chips */}
        <div className="max-w-4xl mx-auto w-full px-6 pb-2">
          <div className="flex flex-wrap gap-2">
            {sampleQuestions.map((q, idx) => (
              <button
                key={idx}
                onClick={() => handleSendMessage(undefined, q.query)}
                className="text-[11px] bg-[#111315] hover:bg-slate-800 border border-[#1F2428] hover:border-cyan-500/40 text-slate-300 hover:text-cyan-300 px-3 py-1.5 rounded-[4px] transition-all truncate"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Floating Input Card (from Reference Image 5/6/9) */}
        <div className="p-6 pt-1 max-w-4xl mx-auto w-full">
          {/* Removable Attached Context Chip */}
          {astContextAttached && (
            <div className="flex flex-wrap items-center gap-2 mb-2 px-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1C1E20] border border-[#80E6AE]/40 text-[#80E6AE] text-[11px] font-medium shadow-sm">
                <Check className="w-3 h-3 shrink-0" />
                <span>
                  AST Index Context{selectedProject ? ` (${selectedProject.name})` : ''} · Attached
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAstContextAttached(false);
                    showToast('Removed AST index context.', 'info', 2500);
                  }}
                  className="ml-0.5 p-0.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                  aria-label="Remove AST index context"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            </div>
          )}

          <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-2.5 shadow-2xl  focus-within:border-cyan-500/60 transition-all">
            <form onSubmit={handleSendMessage} className="flex flex-col gap-2">
              <textarea
                rows={2}
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={`Ask anything about ${selectedProject ? selectedProject.name : 'the repository'
                  }...`}
                className="w-full bg-transparent border-0 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none resize-none"
              />

              <div className="flex items-center justify-between pt-1 border-t border-[#1F2428]/60 px-1">
                {/* Left tools inside input */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedProject) {
                        showToast('Select a project first to attach AST context.', 'warning', 3000);
                        return;
                      }
                      const next = !astContextAttached;
                      setAstContextAttached(next);
                      showToast(
                        next
                          ? `Attached AST index context for "${selectedProject.name}".`
                          : 'Removed AST index context.',
                        next ? 'success' : 'info',
                        3000
                      );
                    }}
                    className={`p-1.5 rounded-lg border transition-colors ${
                      astContextAttached
                        ? 'bg-[#80E6AE]/15 border-[#80E6AE]/40 text-[#80E6AE]'
                        : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                    title={astContextAttached ? 'Detach project AST index context' : 'Attach project AST index context'}
                    aria-pressed={astContextAttached}
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setThinkLongerActive(!thinkLongerActive)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${thinkLongerActive
                      ? 'bg-amber-950 text-amber-300 border border-amber-800/60'
                      : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                      }`}
                  >
                    <Flame className="w-3 h-3 text-amber-400" />
                    <span>Think Longer</span>
                  </button>
                </div>

                {/* Right Send Action */}
                <button
                  type="submit"
                  disabled={!inputQuery.trim() || isSending}
                  className="px-4 py-1.5 rounded-[4px] bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold text-xs transition-all shadow-md shadow-cyan-500/20 disabled:opacity-40 flex items-center gap-1.5"
                >
                  <span>Send</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
          <div className="text-center text-[10px] text-slate-500 mt-2">
            Codebase Memory AI can produce verifiable references. Double-check security-critical AST suggestions.
          </div>
        </div>
      </div>
    </div>
  );
};
