import React, { useState, useEffect } from 'react';
import {
  Languages,
  Sparkles,
  CheckCircle2,
  Bookmark,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { MultilingualExplanationResponse } from '../../types/api';

export const MultilingualExplanationScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const [filePath, setFilePath] = useState('');
  const [symbolName, setSymbolName] = useState('');
  const [language, setLanguage] = useState<'english' | 'telugu'>('english');
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'expert'>('intermediate');
  const [availableFiles, setAvailableFiles] = useState<string[]>([]);
  const [explanationData, setExplanationData] = useState<MultilingualExplanationResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [savedNotification, setSavedNotification] = useState(false);

  useEffect(() => {
    if (!selectedProject) return;
    loadFiles();
  }, [selectedProject?.id]);

  const loadFiles = async () => {
    if (!selectedProject) return;
    try {
      const res = await apiClient.getProjectFiles(selectedProject.id, { limit: 40 });
      if (res.success && res.data) {
        const paths = res.data.items.map((f) => f.path);
        setAvailableFiles(paths);
        if (paths.length > 0 && !filePath) {
          setFilePath(paths[0]);
        }
      }
    } catch (err) {
      console.error('Failed to load files for multilingual:', err);
    }
  };

  const handleGenerateExplanation = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!filePath.trim() || !selectedProject) return;

    setIsLoading(true);
    try {
      const res = await apiClient.explainMultilingual({
        project_id: selectedProject.id,
        file_path: filePath.trim(),
        symbol_name: symbolName.trim() || undefined,
        language,
        level,
      });

      if (res.success && res.data) {
        setExplanationData(res.data);
      }
    } catch (err) {
      console.error('Failed to generate multilingual explanation:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleBookmarkExplanation = () => {
    if (!explanationData || !selectedProject) return;
    const key = `codebase_memory_bookmarks_${selectedProject.id}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    existing.push({
      id: String(Date.now()),
      project_id: selectedProject.id,
      type: 'explanation',
      title: `${explanationData.file_path} (${explanationData.language.toUpperCase()})`,
      content: explanationData.explanation,
      created_at: new Date().toISOString(),
    });
    localStorage.setItem(key, JSON.stringify(existing));
    setSavedNotification(true);
    setTimeout(() => setSavedNotification(false), 2000);
  };

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-[#1F2428]">
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <Languages className="w-6 h-6 text-teal-400" />
          Multilingual Code Walkthrough & Explanations
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Explains logic and architectural roles in English and Telugu across Beginner, Intermediate, and Expert depth levels. Programming identifiers and syntax are preserved unchanged.
        </p>
      </div>

      {savedNotification && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-[4px] text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>Explanation saved to Project Memory bookmarks!</span>
        </div>
      )}

      {/* Control Form */}
      <form onSubmit={handleGenerateExplanation} className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">Target File</label>
            <select
              value={filePath}
              onChange={(e) => setFilePath(e.target.value)}
              className="w-full bg-[#0A0A0A] border border-[#1F2428] rounded-[4px] px-3.5 py-2 text-xs text-white focus:outline-none focus:border-teal-500 font-mono"
            >
              {availableFiles.map((p, idx) => (
                <option key={idx} value={p}>{p}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">Specific Symbol / Function (Optional)</label>
            <input
              type="text"
              value={symbolName}
              onChange={(e) => setSymbolName(e.target.value)}
              placeholder="e.g. verify_token"
              className="w-full bg-[#0A0A0A] border border-[#1F2428] rounded-[4px] px-3.5 py-2 text-xs text-white focus:outline-none focus:border-teal-500 font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">Explanation Language</label>
            <div className="flex bg-[#0A0A0A] border border-[#1F2428] rounded-[4px] p-1">
              <button
                type="button"
                onClick={() => setLanguage('english')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  language === 'english' ? 'bg-teal-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('telugu')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  language === 'telugu' ? 'bg-teal-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
                }`}
              >
                తెలుగు (Telugu)
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">Depth Level</label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as any)}
              className="w-full bg-[#0A0A0A] border border-[#1F2428] rounded-[4px] px-3.5 py-2 text-xs text-white focus:outline-none focus:border-teal-500 capitalize"
            >
              <option value="beginner">Beginner Walkthrough</option>
              <option value="intermediate">Intermediate Architecture</option>
              <option value="expert">Expert Deep-Dive</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading || !filePath.trim() || !selectedProject}
          className="w-full py-2.5 rounded-[4px] bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 font-semibold text-xs hover:brightness-110 transition-all shadow-lg shadow-teal-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <Sparkles className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          {isLoading ? 'Generating Explanation...' : 'Generate Multilingual Explanation'}
        </button>
      </form>

      {/* Output Display */}
      {explanationData && (
        <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#1F2428]">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded bg-teal-500/10 text-teal-300 border border-teal-500/20">
                {explanationData.language} • {explanationData.level}
              </span>
              <span className="font-mono text-xs text-slate-300">{explanationData.file_path}</span>
            </div>

            <button
              onClick={handleBookmarkExplanation}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors"
            >
              <Bookmark className="w-3.5 h-3.5 text-teal-400" />
              Bookmark
            </button>
          </div>

          <div className="p-4 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428] text-xs text-slate-200 leading-relaxed font-sans">
            {explanationData.explanation}
          </div>

          <div>
            <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block mb-1">
              Preserved Source Code (Unmodified Syntax):
            </span>
            <pre className="bg-[#0A0A0A] p-4 rounded-[4px] text-xs font-mono text-teal-300 border border-slate-850 overflow-x-auto">
              <code>{explanationData.preserved_code_snippet}</code>
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
