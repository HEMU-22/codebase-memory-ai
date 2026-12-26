import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { buildTextTimeline } from '../../auth/showcase/timeline';
import { TerminalTyper, resetTerminalTyperCache } from '../TerminalTyper';
import { TerminalWindow } from '../TerminalWindow';

describe('Terminal UI — shared human-paced timeline & TerminalTyper', () => {
  beforeEach(() => {
    resetTerminalTyperCache();
  });

  it('produces identical weights for the same seed', () => {
    const text = 'Check guard clause: return early, then log.';
    const a = buildTextTimeline(text, 'suggestion-42');
    const b = buildTextTimeline(text, 'suggestion-42');
    expect(a.weights).toEqual(b.weights);
    expect(a.totalWeight).toBeCloseTo(b.totalWeight, 10);
  });

  it('skips immediately to full text on click', () => {
    const text = 'Detected an unfinished function body.';
    render(<TerminalTyper text={text} seed="click-skip-test" prompt="❯" />);

    const target = screen.getByTitle(/click or press esc/i);
    fireEvent.click(target);

    expect(target.textContent).toContain(text);
    expect(target.getAttribute('aria-live')).toBe('polite');
  });

  it('skips immediately to full text on Escape key', () => {
    const text = 'Add null check before dereferencing response.';
    render(<TerminalTyper text={text} seed="esc-skip-test" prompt="❯" />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('shows full text immediately when skipAnimation (Focus Mode / reduced motion) is true', () => {
    const text = 'Focus mode suppresses typing animation.';
    const onTypingChange = vi.fn();
    render(
      <TerminalTyper
        text={text}
        seed="skip-flag-test"
        skipAnimation={true}
        onTypingChange={onTypingChange}
      />
    );

    expect(screen.getByText(text)).toBeTruthy();
    expect(onTypingChange).toHaveBeenCalledWith(false);
  });

  it('renders TerminalWindow with light title bar, title text, and close action', () => {
    const onClose = vi.fn();
    render(
      <TerminalWindow title="live-assist — auth.ts" onClose={onClose} closeLabel="Close terminal">
        <div>body content</div>
      </TerminalWindow>
    );

    expect(screen.getByText('live-assist — auth.ts')).toBeTruthy();
    expect(screen.getByText('body content')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close terminal' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
