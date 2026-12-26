export interface FrontendLanguageMeta {
  id: string;
  monacoId: string;
  tier: 1 | 2 | 3;
  canRun: boolean;
}

const EXT_MAP: Record<string, FrontendLanguageMeta> = {
  '.py': { id: 'python', monacoId: 'python', tier: 1, canRun: true },
  '.js': { id: 'javascript', monacoId: 'javascript', tier: 1, canRun: true },
  '.mjs': { id: 'javascript', monacoId: 'javascript', tier: 1, canRun: true },
  '.jsx': { id: 'javascript', monacoId: 'javascript', tier: 1, canRun: true },
  '.ts': { id: 'typescript', monacoId: 'typescript', tier: 1, canRun: true },
  '.tsx': { id: 'typescript', monacoId: 'typescript', tier: 1, canRun: true },
  '.java': { id: 'java', monacoId: 'java', tier: 1, canRun: true },
  '.c': { id: 'c', monacoId: 'c', tier: 1, canRun: true },
  '.h': { id: 'c', monacoId: 'c', tier: 1, canRun: true },
  '.cpp': { id: 'cpp', monacoId: 'cpp', tier: 1, canRun: true },
  '.hpp': { id: 'cpp', monacoId: 'cpp', tier: 1, canRun: true },
  '.go': { id: 'go', monacoId: 'go', tier: 1, canRun: true },
  '.rs': { id: 'rust', monacoId: 'rust', tier: 1, canRun: true },
  '.sql': { id: 'sql', monacoId: 'sql', tier: 1, canRun: true },
  '.html': { id: 'html', monacoId: 'html', tier: 2, canRun: false },
  '.css': { id: 'css', monacoId: 'css', tier: 2, canRun: false },
  '.json': { id: 'json', monacoId: 'json', tier: 2, canRun: false },
  '.yml': { id: 'yaml', monacoId: 'yaml', tier: 2, canRun: false },
  '.yaml': { id: 'yaml', monacoId: 'yaml', tier: 2, canRun: false },
  '.sh': { id: 'shell', monacoId: 'shell', tier: 2, canRun: false },
  '.php': { id: 'php', monacoId: 'php', tier: 2, canRun: false },
  '.rb': { id: 'ruby', monacoId: 'ruby', tier: 2, canRun: false },
  '.cs': { id: 'csharp', monacoId: 'csharp', tier: 2, canRun: false },
  '.md': { id: 'markdown', monacoId: 'markdown', tier: 3, canRun: false },
  '.xml': { id: 'xml', monacoId: 'xml', tier: 3, canRun: false },
};

export function detectFrontendLanguage(filePath: string): FrontendLanguageMeta {
  const lower = (filePath || '').toLowerCase();
  const dot = lower.lastIndexOf('.');
  const ext = dot >= 0 ? lower.slice(dot) : '';
  return EXT_MAP[ext] || { id: 'plaintext', monacoId: 'plaintext', tier: 3, canRun: false };
}
