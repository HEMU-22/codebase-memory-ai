import { ShowcaseChapter, getChapterSource } from './content';

export type TokenKind =
  | 'keyword'
  | 'identifier'
  | 'string'
  | 'number'
  | 'comment'
  | 'punctuation'
  | 'whitespace';

export interface CodeToken {
  kind: TokenKind;
  value: string;
}

const KEYWORDS = new Set([
  'export',
  'const',
  'let',
  'var',
  'function',
  'return',
  'import',
  'from',
  'type',
  'interface',
  'true',
  'false',
  'null',
  'undefined',
  'async',
  'await',
  'new',
]);

// Combined regex capturing comments, strings, numbers, identifiers, whitespace, and punctuation
const TOKEN_REGEX =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][A-Za-z0-9_$]*)|([ \t\r\n]+)|([^\sA-Za-z0-9_$]+)/g;

/** Lightweight local tokenizer for virtual TypeScript showcase modules. */
export function tokenizeCode(source: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  TOKEN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_REGEX.exec(source)) !== null) {
    const [raw, comment, str, num, ident, ws, punct] = match;
    if (comment !== undefined) {
      tokens.push({ kind: 'comment', value: raw });
    } else if (str !== undefined) {
      tokens.push({ kind: 'string', value: raw });
    } else if (num !== undefined) {
      tokens.push({ kind: 'number', value: raw });
    } else if (ident !== undefined) {
      tokens.push({
        kind: KEYWORDS.has(ident) ? 'keyword' : 'identifier',
        value: raw,
      });
    } else if (ws !== undefined) {
      tokens.push({ kind: 'whitespace', value: raw });
    } else if (punct !== undefined) {
      tokens.push({ kind: 'punctuation', value: raw });
    }
  }

  return tokens;
}

/** Splits a chapter's pre-tokenized array into lines while preserving exact characters. */
export function tokenizeChapterLines(chapter: ShowcaseChapter): CodeToken[][] {
  const rawTokens = tokenizeCode(getChapterSource(chapter));
  const lines: CodeToken[][] = [[]];

  for (const tok of rawTokens) {
    if (tok.kind === 'whitespace' && tok.value.includes('\n')) {
      const parts = tok.value.split('\n');
      for (let i = 0; i < parts.length; i++) {
        if (parts[i].length > 0) {
          lines[lines.length - 1].push({ kind: 'whitespace', value: parts[i] });
        }
        if (i < parts.length - 1) {
          lines.push([]);
        }
      }
    } else {
      lines[lines.length - 1].push(tok);
    }
  }

  return lines;
}

/** Pre-tokenized map keyed by chapter id (computed once at module load). */
export function buildTokenCache(chapters: ShowcaseChapter[]): Record<string, CodeToken[][]> {
  const cache: Record<string, CodeToken[][]> = {};
  for (const ch of chapters) {
    cache[ch.id] = tokenizeChapterLines(ch);
  }
  return cache;
}

/**
 * WCAG AA (>= 4.5:1) verified token color palette on #1C1E20 background.
 * - #1C1E20 luminance ≈ 0.0119
 * - keyword  #80E6AE (mint)     ≈ 10.7:1
 * - ident    #F1F5F9 (off-white)≈ 14.9:1
 * - string   #FDE68A (soft gold)≈ 12.9:1
 * - number   #7DD3FC (sky)      ≈ 10.1:1
 * - comment  #9CA3AF (slate)    ≈ 6.3:1
 * - punct    #CBD5E1 (cool gray)≈ 11.4:1
 */
export const TOKEN_COLORS: Record<TokenKind, string> = {
  keyword: '#80E6AE',
  identifier: '#F1F5F9',
  string: '#FDE68A',
  number: '#7DD3FC',
  comment: '#9CA3AF',
  punctuation: '#CBD5E1',
  whitespace: 'inherit',
};
