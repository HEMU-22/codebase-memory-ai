import React, { useState, useEffect } from 'react';
import {
  Bookmark,
  Search,
  Trash2,
  BookOpen,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SavedProjectMemoryItem } from '../../types/api';

export const SmartProjectMemoryScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const [items, setItems] = useState<SavedProjectMemoryItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');

  const storageKey = selectedProject ? `codebase_memory_bookmarks_${selectedProject.id}` : '';

  useEffect(() => {
    if (!storageKey) return;
    loadSavedItems();
  }, [storageKey]);

  const loadSavedItems = () => {
    if (!storageKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
      setItems(saved);
    } catch {
      setItems([]);
    }
  };

  const handleDeleteItem = (id: string) => {
    if (!storageKey) return;
    const updated = items.filter((item) => item.id !== id);
    localStorage.setItem(storageKey, JSON.stringify(updated));
    setItems(updated);
  };

  const handleCreateMockNote = () => {
    if (!storageKey || !selectedProject) return;
    const newItem: SavedProjectMemoryItem = {
      id: String(Date.now()),
      project_id: selectedProject.id,
      type: 'reference',
      title: 'Authentication & Session Token Lifecycle',
      content: 'Important reference: verify_token() in auth/jwt.py must be called before database operations.',
      created_at: new Date().toISOString(),
    };
    const updated = [newItem, ...items];
    localStorage.setItem(storageKey, JSON.stringify(updated));
    setItems(updated);
  };

  const filteredItems = items.filter((item) => {
    const matchesQuery =
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.content.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'all' || item.type === filterType;
    return matchesQuery && matchesType;
  });

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1F2428]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Bookmark className="w-6 h-6 text-teal-400" />
            Smart Project Memory & Bookmarks
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Persist and organize essential AI conversations, key code explanations, and source references scoped to{' '}
            <span className="font-mono text-teal-300">{selectedProject?.name || 'the project'}</span>.
          </p>
        </div>

        <button
          onClick={handleCreateMockNote}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111315] border border-[#1F2428] hover:bg-slate-800 text-xs text-slate-300 font-medium transition-colors"
        >
          <BookOpen className="w-4 h-4 text-teal-400" />
          Save New Reference
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved explanations & notes..."
            className="w-full bg-[#0A0A0A] border border-[#1F2428] rounded-[4px] pl-10 pr-4 py-2 text-xs text-white focus:outline-none focus:border-teal-500 transition-colors"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filterType === 'all'
                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            All ({items.length})
          </button>
          <button
            onClick={() => setFilterType('explanation')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filterType === 'explanation'
                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            Explanations
          </button>
          <button
            onClick={() => setFilterType('reference')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filterType === 'reference'
                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            References
          </button>
        </div>
      </div>

      {/* Saved Items Grid */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <div className="p-12 text-center bg-[#111315] border border-[#1F2428] rounded-[4px] text-xs text-slate-500 space-y-2">
            <Bookmark className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="font-semibold text-slate-300">No saved items for this project yet</p>
            <p>Bookmark AI chat responses, multilingual walkthroughs, or save architectural references above.</p>
          </div>
        ) : (
          filteredItems.map((item) => (
            <div
              key={item.id}
              className="p-5 bg-[#111315] border border-[#1F2428] rounded-[4px] space-y-2 hover:border-slate-700 transition-colors"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded bg-teal-500/10 text-teal-300 border border-teal-500/20">
                    {item.type}
                  </span>
                  <h3 className="font-semibold text-sm text-white">{item.title}</h3>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-mono text-slate-500">
                    {new Date(item.created_at).toLocaleDateString()}
                  </span>
                  <button
                    onClick={() => handleDeleteItem(item.id)}
                    className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap bg-[#0A0C0E]/80 p-3.5 rounded-[4px] border border-slate-850">
                {item.content}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
