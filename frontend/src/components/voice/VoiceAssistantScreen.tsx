import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  Volume2,
  VolumeX,
  Play,
  Sparkles,
  RefreshCw,
  Terminal,
  Cpu,
  Shield,
  Layers,
  ArrowRight,
  Code2,
  Copy,
  Check,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../services/api';

type OrbState = 'idle' | 'listening' | 'processing' | 'thinking' | 'speaking' | 'error';

interface TranscriptItem {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  codeSnippet?: string;
  modelUsed?: string;
  fallbackTriggered?: boolean;
  offlineMode?: boolean;
  fallbackReason?: string;
  isError?: boolean;
  duration?: number;
}

const PRESET_COMMANDS = [
  { icon: Shield, label: 'Audit security vulnerabilities', query: 'Scan the codebase for security risks and vulnerabilities' },
  { icon: Cpu, label: 'Explain architecture & entrypoints', query: 'Explain the high-level architecture and main entry points' },
  { icon: Layers, label: 'Identify complex dependencies', query: 'Which modules have the highest coupling and impact?' },
  { icon: Code2, label: 'Summarize core APIs', query: 'What are the main REST API endpoints and their purposes?' },
];

export const VoiceAssistantScreen: React.FC = () => {
  const { currentProject } = useApp();
  const { showToast } = useToast();
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [transcripts, setTranscripts] = useState<TranscriptItem[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: `Voice Neural Interface active. Grounded in project "${currentProject?.name || 'Codebase Memory'}". Tap the mic or speak a command to interact with your repository.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [currentSpeechText, setCurrentSpeechText] = useState('');
  const [isMuted, setIsMuted] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<string>('');
  const [selectedProvider, setSelectedProvider] = useState<string>('auto');
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [statusMessage, setStatusMessage] = useState('Voice core standby - click mic or type a command');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [typedQuery, setTypedQuery] = useState<string>('');

  // References
  const recognitionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const orbStateRef = useRef<OrbState>('idle');
  const transcriptsEndRef = useRef<HTMLDivElement | null>(null);
  const transcriptsRef = useRef<TranscriptItem[]>(transcripts);

  orbStateRef.current = orbState;
  transcriptsRef.current = transcripts;

  useEffect(() => {
    transcriptsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts, orbState]);

  // Initialize Speech Synthesis Voices
  useEffect(() => {
    const updateVoices = () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const voices = window.speechSynthesis.getVoices();
        setAvailableVoices(voices);
        const preferred = voices.find(v => v.lang.startsWith('en') && (v.name.includes('Google') || v.name.includes('Natural') || v.name.includes('Samantha')));
        if (preferred) {
          setSelectedVoice(preferred.name);
        } else if (voices.length > 0) {
          setSelectedVoice(voices[0].name);
        }
      }
    };

    updateVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = updateVoices;
    }

    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      stopAudioAnalysis();
    };
  }, []);

  // Web Audio Visualizer Animation Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let phase = 0;

    const render = () => {
      phase += 0.04;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const width = canvas.width;
      const height = canvas.height;
      const centerY = height / 2;

      // Simulated energy or audio buffer
      let energy = 0.15;

      if (analyserRef.current && orbState === 'listening') {
        const bufferLength = analyserRef.current.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        analyserRef.current.getByteFrequencyData(dataArray);
        const sum = dataArray.reduce((acc, v) => acc + v, 0);
        energy = Math.max(0.1, sum / (bufferLength * 255));
      } else if (orbState === 'speaking') {
        energy = 0.35 + Math.sin(phase * 4) * 0.2;
      } else if (orbState === 'thinking' || orbState === 'processing') {
        energy = 0.2 + Math.sin(phase * 2) * 0.1;
      }

      // Draw multi-wave cybernetic lines
      const waveCount = 4;
      const colors = [
        'rgba(0, 229, 255, 0.8)',
        'rgba(99, 102, 241, 0.6)',
        'rgba(168, 85, 247, 0.5)',
        'rgba(16, 185, 129, 0.4)',
      ];

      for (let w = 0; w < waveCount; w++) {
        ctx.beginPath();
        ctx.strokeStyle = colors[w % colors.length];
        ctx.lineWidth = 1.5;

        for (let x = 0; x < width; x += 4) {
          const freq = 0.02 + w * 0.008;
          const amplitude = (height * 0.35) * energy * (1 - Math.abs(x - width / 2) / (width / 2));
          const y = centerY + Math.sin(x * freq + phase * (1 + w * 0.4)) * amplitude;

          if (x === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      }

      animFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [orbState]);

  // Audio stream setup
  const startAudioAnalysis = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);
    } catch (err) {
      console.warn('Microphone stream access not granted or unavailable:', err);
    }
  };

  const stopAudioAnalysis = () => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach(track => track.stop());
      micStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
  };

  // Text To Speech Execution
  const speakText = (text: string) => {
    if (isMuted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setOrbState('idle');
      return;
    }

    window.speechSynthesis.cancel();
    // Clean text of markdown backticks for cleaner speech
    const cleanSpeech = text.replace(/```[\s\S]*?```/g, 'Code block referenced.')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/[*#_~]/g, '');

    const utterance = new SpeechSynthesisUtterance(cleanSpeech.slice(0, 600)); // Cap length for fluid playback
    utterance.rate = 1.05;
    utterance.pitch = 1.0;

    if (selectedVoice) {
      const voice = availableVoices.find(v => v.name === selectedVoice);
      if (voice) utterance.voice = voice;
    }

    utterance.onstart = () => {
      setOrbState('speaking');
      setStatusMessage('Synthesizing speech response...');
    };

    utterance.onend = () => {
      setOrbState('idle');
      setStatusMessage('Neural standby - ready for next input');
    };

    utterance.onerror = () => {
      setOrbState('idle');
      setStatusMessage('Audio synthesis finished');
    };

    window.speechSynthesis.speak(utterance);
  };

  // Dispatch Query to Backend RAG / AI Pipeline (Gemini -> Groq -> ... -> Mock)
  const processVoiceCommand = async (commandText: string) => {
    const trimmed = commandText.trim();
    if (!trimmed) return;

    const userEntry: TranscriptItem = {
      id: 'usr_' + Date.now(),
      sender: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setTranscripts(prev => [...prev, userEntry]);
    setCurrentSpeechText('');
    setOrbState('thinking');
    setStatusMessage(
      selectedProvider === 'auto'
        ? 'Reasoning via AI pipeline (Gemini → Groq → ...)...'
        : `Reasoning via ${selectedProvider.toUpperCase()}...`
    );

    const startMs = performance.now();
    try {
      const projectId = currentProject?.id || 'general-voice-session';
      const history = transcriptsRef.current
        .filter(item => item.id !== 'welcome' && !item.id.startsWith('init_') && !item.isError)
        .slice(-8)
        .map(item => ({ role: item.sender, content: item.text }));

      const response = await apiClient.chatWithCodebase(
        projectId,
        trimmed,
        history,
        selectedProvider,
        true
      );
      const elapsedMs = Math.round(performance.now() - startMs);

      const data = response.data;
      const responseText = data?.response || 'No response text returned by the AI provider.';
      const assistantEntry: TranscriptItem = {
        id: 'ast_' + Date.now(),
        sender: 'assistant',
        text: responseText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        codeSnippet: data?.citations?.[0]
          ? `File: ${data.citations[0].file_path} (Lines ${data.citations[0].start_line ?? 1}-${data.citations[0].end_line ?? 1})`
          : undefined,
        modelUsed: data?.model_used,
        fallbackTriggered: data?.fallback_triggered,
        offlineMode: data?.offline_mode,
        fallbackReason: data?.fallback_reason,
        duration: elapsedMs,
      };

      setTranscripts(prev => [...prev, assistantEntry]);
      if (data?.fallback_triggered) {
        setStatusMessage(`Answered via fallback: ${data.provider_used}`);
      } else if (data?.offline_mode) {
        setStatusMessage('Offline Mode active (mock response)');
      } else {
        setStatusMessage(`Answered by ${data?.model_used || 'AI pipeline'} (${elapsedMs}ms)`);
      }
      speakText(responseText);
    } catch (err: any) {
      const elapsedMs = Math.round(performance.now() - startMs);
      const errDetail = err?.message || 'Could not reach the backend AI service.';
      console.error('Voice processing error:', err);
      const errorEntry: TranscriptItem = {
        id: 'ast_err_' + Date.now(),
        sender: 'assistant',
        text: `AI request failed: ${errDetail}. Verify the backend server is running and check Settings → AI Provider Hub.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isError: true,
        duration: elapsedMs,
      };
      setTranscripts(prev => [...prev, errorEntry]);
      setOrbState('error');
      setStatusMessage(`Error: ${errDetail}`);
      showToast('Voice AI request failed. Check backend or API keys.', 'error', 3500);
    }
  };

  // Start Mic Listening
  const startListening = () => {
    if (typeof window === 'undefined') return;

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      showToast('Speech Recognition is not supported by your browser. Type a command below or use Chrome/Edge.', 'warning', 4000);
      return;
    }

    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch {}
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setOrbState('listening');
      setStatusMessage('Listening to microphone... Speak clearly.');
      startAudioAnalysis();
    };

    recognition.onresult = (event: any) => {
      let interim = '';
      let final = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          final += event.results[i][0].transcript;
        } else {
          interim += event.results[i][0].transcript;
        }
      }

      if (final) {
        setCurrentSpeechText(final);
        recognition.stop();
        stopAudioAnalysis();
        processVoiceCommand(final);
      } else {
        setCurrentSpeechText(interim);
      }
    };

    recognition.onerror = (event: any) => {
      console.warn('Speech recognition error:', event.error);
      stopAudioAnalysis();
      setOrbState('idle');
      setStatusMessage(`Microphone status: ${event.error}. Click mic to retry.`);
    };

    recognition.onend = () => {
      stopAudioAnalysis();
      if (orbStateRef.current === 'listening') {
        setOrbState('idle');
        setStatusMessage('Standby - click mic to speak');
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      recognitionRef.current = null;
    }
    stopAudioAnalysis();
    setOrbState('idle');
    setStatusMessage('Standby');
  };

  const toggleMic = () => {
    if (orbState === 'listening') {
      stopListening();
    } else {
      startListening();
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="min-h-full bg-[#030712] text-white flex flex-col p-6 max-w-7xl mx-auto">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-cyan-500/20 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[4px] bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Sparkles className="w-5 h-5 text-black" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                Neural Voice Assistant
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-cyan-950 text-cyan-400 border border-cyan-800/50">
                  Aegis Vocal Engine
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                Natural language voice interface grounded in project AST & repository graph
              </p>
            </div>
          </div>
        </div>

        {/* Audio & AI Brain controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedProvider}
            onChange={(e) => setSelectedProvider(e.target.value)}
            aria-label="Voice AI provider pipeline"
            className="bg-[#111315] border border-cyan-800/60 text-xs text-cyan-300 font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
          >
            <option value="auto">Auto (Gemini → Groq → ...)</option>
            <option value="gemini">Gemini 3 Flash</option>
            <option value="groq">Groq (GPT-OSS 120B)</option>
            <option value="openrouter">OpenRouter</option>
            <option value="mistral">Mistral</option>
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="ollama">Ollama (Local)</option>
            <option value="mock">Offline Mock</option>
          </select>

          {availableVoices.length > 0 && (
            <select
              value={selectedVoice}
              onChange={(e) => setSelectedVoice(e.target.value)}
              className="bg-[#111315] border border-slate-700 text-xs text-slate-300 rounded-lg px-3 py-1.5 focus:outline-none focus:border-cyan-500 max-w-[180px] truncate"
            >
              {availableVoices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => {
              setIsMuted(!isMuted);
              if (!isMuted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
              }
            }}
            className={`p-2 rounded-lg border transition-all ${
              isMuted
                ? 'bg-rose-950/40 border-rose-800/50 text-rose-400 hover:bg-rose-900/50'
                : 'bg-[#111315] border-slate-700 text-slate-300 hover:text-white hover:border-slate-600'
            }`}
            title={isMuted ? 'Unmute voice output' : 'Mute voice output'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Grid: Orb Center + Transcript Column */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6 items-start">
        {/* Left / Center 7 cols: Holographic Orb Stage */}
        <div className="lg:col-span-7 flex flex-col items-center justify-between bg-gradient-to-b from-slate-900/60 to-slate-950/80 border border-[#1F2428]/80 rounded-[4px] p-6  relative overflow-hidden shadow-2xl">
          {/* Subtle Cyber Grid Background */}
          <div className="absolute inset-0 bg-[radial-gradient(#00e5ff_1px,transparent_1px)] [background-size:24px_24px] opacity-10 pointer-events-none" />

          {/* Top Status Capsule */}
          <div className="z-10 flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#08090B]/85 border border-[#1F2428] text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                orbState === 'listening'
                  ? 'bg-emerald-400 animate-ping'
                  : orbState === 'speaking'
                  ? 'bg-cyan-400 animate-pulse'
                  : orbState === 'thinking'
                  ? 'bg-amber-400 animate-spin'
                  : 'bg-slate-500'
              }`}
            />
            <span className="text-slate-300 font-mono capitalize">{orbState}:</span>
            <span className="text-slate-400">{statusMessage}</span>
          </div>

          {/* Interactive Glowing Orb Container */}
          <div className="relative my-8 flex items-center justify-center">
            {/* Ambient Multi-Ring Glowing Aura */}
            <div
              className={`absolute w-72 h-72 rounded-full transition-all duration-700 blur-3xl pointer-events-none ${
                orbState === 'listening'
                  ? 'bg-emerald-500/25 scale-125'
                  : orbState === 'speaking'
                  ? 'bg-cyan-500/30 scale-125'
                  : orbState === 'thinking'
                  ? 'bg-purple-600/30 scale-110'
                  : 'bg-blue-600/15 scale-95'
              }`}
            />

            {/* Concentric Rotating Cybernetic Circles */}
            <div
              className={`absolute w-60 h-60 rounded-full border border-dashed transition-all duration-1000 ${
                orbState === 'thinking'
                  ? 'border-cyan-400/50 animate-spin'
                  : 'border-cyan-500/20'
              }`}
              style={{ animationDuration: '18s' }}
            />
            <div
              className={`absolute w-48 h-48 rounded-full border border-dotted transition-all duration-1000 ${
                orbState === 'speaking'
                  ? 'border-indigo-400/60 animate-spin'
                  : 'border-slate-700/40'
              }`}
              style={{ animationDuration: '28s', animationDirection: 'reverse' }}
            />

            {/* Core Neural Orb */}
            <button
              onClick={() => {
                if (orbState === 'speaking' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                  setOrbState('idle');
                  setStatusMessage('Speech stopped');
                  return;
                }
                toggleMic();
              }}
              className={`relative z-10 w-36 h-36 rounded-full flex flex-col items-center justify-center transition-all duration-500 transform hover:scale-105 shadow-2xl ${
                orbState === 'listening'
                  ? 'bg-gradient-to-tr from-emerald-600 via-teal-500 to-cyan-400 shadow-emerald-500/50 scale-110'
                  : orbState === 'speaking'
                  ? 'bg-gradient-to-tr from-cyan-600 via-blue-500 to-indigo-500 shadow-cyan-500/50 scale-105'
                  : orbState === 'thinking'
                  ? 'bg-gradient-to-tr from-amber-600 via-purple-600 to-indigo-600 shadow-purple-500/50'
                  : 'bg-gradient-to-tr from-slate-900 via-slate-800 to-cyan-950 border border-cyan-500/30 shadow-cyan-900/40'
              }`}
            >
              {orbState === 'listening' ? (
                <>
                  <Mic className="w-10 h-10 text-white animate-pulse" />
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-white/90 mt-1">Listening</span>
                </>
              ) : orbState === 'speaking' ? (
                <>
                  <Volume2 className="w-10 h-10 text-white animate-bounce" />
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-white/90 mt-1">Speaking</span>
                </>
              ) : orbState === 'thinking' ? (
                <>
                  <RefreshCw className="w-10 h-10 text-white animate-spin" />
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-white/90 mt-1">Reasoning</span>
                </>
              ) : (
                <>
                  <Mic className="w-10 h-10 text-cyan-400" />
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-cyan-300 mt-1">Tap to Talk</span>
                </>
              )}
            </button>
          </div>

          {/* Real-time Dynamic Waveform Canvas */}
          <div className="w-full max-w-md h-16 relative">
            <canvas
              ref={canvasRef}
              width={450}
              height={64}
              className="w-full h-full rounded-lg"
            />
          </div>

          {/* Current Speech Live Transcription Bubble */}
          <div className="w-full max-w-lg mt-4 z-10">
            {currentSpeechText ? (
              <div className="p-3 bg-[#08090B]/85 border border-cyan-500/30 rounded-[4px] text-center text-sm text-cyan-300 animate-pulse">
                "{currentSpeechText}"
              </div>
            ) : (
              <div className="text-center text-xs text-slate-500">
                Click the core or choose a prompt below to interact
              </div>
            )}
          </div>

          {/* Quick Vocal Suggestion Chips */}
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-6 z-10">
            {PRESET_COMMANDS.map((cmd, i) => {
              const Icon = cmd.icon;
              return (
                <button
                  key={i}
                  onClick={() => processVoiceCommand(cmd.query)}
                  className="flex items-center gap-2.5 p-2.5 rounded-[4px] bg-[#0A0C0E]/65 hover:bg-[#111315] border border-[#1F2428]/80 hover:border-cyan-500/40 text-left transition-all group"
                >
                  <div className="p-1.5 rounded-lg bg-cyan-950/60 border border-cyan-800/50 text-cyan-400 group-hover:bg-cyan-500 group-hover:text-black transition-colors">
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-slate-200 group-hover:text-white truncate">
                      {cmd.label}
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-cyan-400 transition-colors" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 5 cols: Live Dialogue & Code Artifacts Feed */}
        <div className="lg:col-span-5 flex flex-col min-h-[520px] lg:max-h-[calc(100vh-11rem)] bg-[#111315] border border-[#1F2428]/80 rounded-[4px] p-5  shadow-xl">
          <div className="flex items-center justify-between pb-3 border-b border-[#1F2428]">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-cyan-400" />
              <span className="text-sm font-semibold text-slate-200">Session Transcript</span>
            </div>
            <button
              onClick={() => {
                setTranscripts([
                  {
                    id: 'init_' + Date.now(),
                    sender: 'assistant',
                    text: 'Transcript cleared. Voice ready.',
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                  },
                ]);
              }}
              className="text-xs text-slate-500 hover:text-slate-300 transition-colors"
            >
              Clear
            </button>
          </div>

          {/* Transcript Scroll Area */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-3.5 py-4 pr-1 scrollbar-thin">
            {transcripts.map((item) => (
              <div
                key={item.id}
                className={`flex flex-col ${
                  item.sender === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mb-1 px-1">
                  <span>{item.sender === 'user' ? 'You' : 'Aegis Vocal'}</span>
                  <span>•</span>
                  <span>{item.timestamp}</span>
                  {item.duration && (
                    <>
                      <span>•</span>
                      <span className="text-cyan-500/80">{item.duration}ms</span>
                    </>
                  )}
                </div>

                  <div
                  className={`max-w-[90%] p-3.5 rounded-[4px] text-xs leading-relaxed ${
                    item.sender === 'user'
                      ? 'bg-cyan-600 text-white rounded-tr-none shadow-md shadow-cyan-600/20'
                      : item.isError
                      ? 'bg-rose-950/50 border border-rose-500/40 text-rose-200 rounded-tl-none'
                      : 'bg-[#08090B]/85 border border-[#1F2428] text-slate-200 rounded-tl-none'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{item.text}</p>

                  {item.sender === 'assistant' && !item.isError && (item.modelUsed || item.offlineMode || item.fallbackTriggered) && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {item.offlineMode ? (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-mono bg-amber-500/10 border border-amber-500/30 text-amber-300">
                          Offline Mode
                        </span>
                      ) : item.fallbackTriggered ? (
                        <span
                          className="px-2 py-0.5 rounded-full text-[9px] font-mono bg-emerald-500/10 border border-emerald-500/30 text-emerald-300"
                          title={item.fallbackReason || 'Fallback provider used'}
                        >
                          Fallback: {item.modelUsed}
                        </span>
                      ) : item.modelUsed ? (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-mono bg-cyan-500/10 border border-cyan-500/25 text-cyan-300">
                          {item.modelUsed}
                        </span>
                      ) : null}
                    </div>
                  )}

                  {item.codeSnippet && (
                    <div className="mt-2.5 rounded-lg bg-[#0A0A0A]/60 border border-[#1F2428] p-2 text-[11px] font-mono text-cyan-300 relative group">
                      <div className="flex justify-between items-center mb-1 text-[10px] text-slate-500">
                        <span>AST Reference</span>
                        <button
                          onClick={() => handleCopy(item.id, item.codeSnippet!)}
                          className="text-slate-400 hover:text-white"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                      <pre className="overflow-x-auto p-1">{item.codeSnippet}</pre>
                    </div>
                  )}

                  {item.sender === 'assistant' && (
                    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500 pt-1 border-t border-[#1F2428]/60">
                      <button
                        onClick={() => speakText(item.text)}
                        className="flex items-center gap-1 hover:text-cyan-400 transition-colors"
                      >
                        <Play className="w-3 h-3" /> Replay Voice
                      </button>
                      <button
                        onClick={() => handleCopy(item.id, item.text)}
                        className="hover:text-slate-300 transition-colors"
                      >
                        {copiedId === item.id ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={transcriptsEndRef} />
          </div>

          {/* Quick Text Input Fallback */}
          <div className="pt-3 border-t border-[#1F2428]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (typedQuery.trim()) {
                  const q = typedQuery;
                  setTypedQuery('');
                  processVoiceCommand(q);
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                name="vinput"
                type="text"
                value={typedQuery}
                onChange={(e) => setTypedQuery(e.target.value)}
                placeholder="Or type a query to process & speak..."
                className="flex-1 bg-[#0A0A0A] border border-[#1F2428] focus:border-cyan-500 rounded-[4px] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!typedQuery.trim() || orbState === 'thinking'}
                className="px-3.5 py-2 rounded-[4px] bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white font-medium text-xs transition-colors flex items-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
