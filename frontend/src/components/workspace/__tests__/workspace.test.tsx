import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SaveManifest, SaveToLocalModal } from '../SaveToLocalModal';

const CLEAN_STATIC_MANIFEST: SaveManifest = {
  project_id: 'proj-1',
  project_kind: 'static',
  start_page: 'index.html',
  run_command: 'open index.html',
  file_count: 2,
  secret_findings: [],
  blocked: false,
  files: [
    { path: 'index.html', content: '<h1>Hi</h1>', sha256: 'abc', size_bytes: 11 },
    { path: 'styles.css', content: 'body{}', sha256: 'def', size_bytes: 6 },
  ],
};

describe('SaveToLocalModal (Phase WS-e)', () => {
  it('lists every file and shows zip fallback notice when showDirectoryPicker is unavailable', () => {
    render(
      <SaveToLocalModal
        isOpen={true}
        onClose={vi.fn()}
        manifest={CLEAN_STATIC_MANIFEST}
        zipUrl="http://127.0.0.1:8000/api/v1/workspace/proj-1/download-zip"
      />
    );

    expect(screen.getByText('index.html')).toBeTruthy();
    expect(screen.getByText('styles.css')).toBeTruthy();
    expect(screen.getByText('[download zip]')).toBeTruthy();
    expect(screen.getByText(/does not support file system access api/i)).toBeTruthy();
  });

  it('blocks save and names offending file when secret scan fails', () => {
    const blocked: SaveManifest = {
      ...CLEAN_STATIC_MANIFEST,
      blocked: true,
      secret_findings: [{ file: 'config.js', rule: 'github_token' }],
      files: [],
    };
    render(
      <SaveToLocalModal
        isOpen={true}
        onClose={vi.fn()}
        manifest={blocked}
        zipUrl="http://127.0.0.1:8000/api/v1/workspace/proj-1/download-zip"
      />
    );

    expect(screen.getByRole('alert').textContent).toContain('config.js');
    expect(screen.queryByText('[download zip]')).toBeNull();
  });
});
