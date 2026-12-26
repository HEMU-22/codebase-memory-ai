export interface ShowcaseChapter {
  id: string;
  fileName: string;
  title: string;
  description: string;
  lines: string[];
}

/**
 * Virtual source-file chapters for the split-screen login showcase.
 * Every heading, description, and bullet is written as original TypeScript code.
 * Nothing is copied from third-party sites or user repositories.
 */
export const SHOWCASE_CHAPTERS: ShowcaseChapter[] = [
  {
    id: 'code-memory',
    fileName: '01-code-memory.ts',
    title: 'Code Memory',
    description: 'Indexes your repository into AST symbols, imports, and call relationships.',
    lines: [
      '// Chapter 1: Code Memory',
      'export const codeMemory = {',
      '  name: "Code Memory",',
      '  summary: "Indexes your repository into AST symbols and relationships.",',
      '  parser: "Tree-sitter (7 languages)",',
      '  graph: {',
      '    symbols: 128,',
      '    relationships: ["defines", "imports", "calls"],',
      '    storage: "persistent project memory",',
      '  },',
      '};',
    ],
  },
  {
    id: 'ask-codebase',
    fileName: '02-ask-codebase.ts',
    title: 'Ask Your Codebase',
    description: 'Answers questions using project-scoped RAG with exact file and line citations.',
    lines: [
      '// Chapter 2: Ask Your Codebase',
      'export const askCodebase = {',
      '  name: "Ask Your Codebase",',
      '  summary: "RAG answers grounded in your indexed files and line ranges.",',
      '  query: "Where is session verification handled?",',
      '  citations: [',
      '    { file: "src/auth/tokens.ts", lines: [18, 42] },',
      '    { file: "src/api/middleware.ts", lines: [9, 27] },',
      '  ],',
      '  pipeline: ["Gemini", "Groq", "Ollama", "Mock"],',
      '};',
    ],
  },
  {
    id: 'live-assist',
    fileName: '03-live-assist.ts',
    title: 'Live Assist',
    description: 'Suggests a focused fix after you pause, with explicit Apply and Undo.',
    lines: [
      '// Chapter 3: Live Assist',
      'export const liveAssist = {',
      '  name: "Live Assist",',
      '  summary: "Suggests a fix when you pause mid-function.",',
      '  idleSeconds: 7,',
      '  steps: [',
      '    "Detects an idle pause",',
      '    "Shows a unified diff",',
      '    "Applies only on your click",',
      '    "Supports one-click Undo",',
      '  ],',
      '};',
    ],
  },
  {
    id: 'inline-completions',
    fileName: '04-inline-editor.ts',
    title: 'Inline Completions',
    description: 'Fast ghost text with Tab-to-accept and live diagnostics as you type.',
    lines: [
      '// Chapter 4: Inline Completions',
      'export const inlineCompletions = {',
      '  name: "Inline Completions",',
      '  summary: "Ghost text completions with live AST and security squiggles.",',
      '  shortcut: "Tab to accept, Esc to dismiss",',
      '  budgets: { completionMs: 800, diagnosticsMs: 150 },',
      '  modes: ["In-app Monaco editor", "VS Code LSP client"],',
      '};',
    ],
  },
  {
    id: 'verified-changes',
    fileName: '05-verification.ts',
    title: 'Verified Changes',
    description: 'Every proposal carries an honest verification label and command evidence.',
    lines: [
      '// Chapter 5: Verified Changes',
      'export const verification = {',
      '  name: "Verified Changes",',
      '  summary: "Never claims AI code is correct without check evidence.",',
      '  labels: ["Verified", "Partially verified", "Unverified"],',
      '  evidence: {',
      '    command: "ast.parse + static rules + tests",',
      '    exitCode: 0,',
      '    sandbox: "isolated temporary copy",',
      '  },',
      '};',
    ],
  },
  {
    id: 'redesign-studio',
    fileName: '06-redesign-studio.ts',
    title: 'Redesign Studio',
    description: 'Preview theme and layout changes in isolation, then download a scanned zip.',
    lines: [
      '// Chapter 6: Redesign Studio',
      'export const redesignStudio = {',
      '  name: "Redesign Studio",',
      '  summary: "Before and after preview in a sandbox, with Download.",',
      '  modes: ["Theme", "Recreate", "Redesign"],',
      '  preview: ["Desktop", "Tablet", "Mobile"],',
      '  exportBundle: ["CHANGES.md", "changes.patch", "VERIFICATION.md"],',
      '  secretScan: "blocks download on detected credentials",',
      '};',
    ],
  },
];

/** Returns the exact raw source string of a chapter (used by both tokenizer & a11y transcript). */
export function getChapterSource(chapter: ShowcaseChapter): string {
  return chapter.lines.join('\n');
}
