import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ContextPreviewItem, ContextPreviewPanel } from '../ContextPreviewPanel';

const FAKE_SECRET = 'ghp_' + 'Q'.repeat(32);

describe('ContextPreviewPanel (Gap 2 — Phase 4)', () => {
  it('redacts secrets, lets developer remove items, and does not send until confirmed', () => {
    const onConfirm = vi.fn();
    const items: ContextPreviewItem[] = [
      {
        id: '1',
        file: 'src/auth.py',
        lineRange: '1-20',
        symbol: 'verify_token',
        snippet: `TOKEN = "${FAKE_SECRET}"\ndef verify_token(): pass`,
      },
      {
        id: '2',
        file: 'src/utils.py',
        lineRange: '5-12',
        symbol: 'helper',
        snippet: 'def helper(): return 1',
      },
    ];

    render(<ContextPreviewPanel items={items} onConfirm={onConfirm} onCancel={vi.fn()} />);

    // No provider call before confirm
    expect(onConfirm).not.toHaveBeenCalled();

    // Known fake secret is redacted before preview renders
    expect(document.body.textContent).not.toContain(FAKE_SECRET);
    expect(document.body.textContent).toContain('[REDACTED]');

    // Remove second item
    fireEvent.click(screen.getByRole('button', { name: /remove helper/i }));

    // Confirm sends only remaining redacted item (verify serialized request body)
    fireEvent.click(screen.getByRole('button', { name: /\[send to ai\]/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    const sent: ContextPreviewItem[] = onConfirm.mock.calls[0][0];
    const requestBody = JSON.stringify({ context: sent });
    expect(sent).toHaveLength(1);
    expect(requestBody).toContain('verify_token');
    expect(requestBody).not.toContain('helper');
    expect(requestBody).not.toContain(FAKE_SECRET);
  });
});
