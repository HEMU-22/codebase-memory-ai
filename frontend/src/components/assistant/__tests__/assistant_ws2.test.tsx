import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ErrorBoundary } from '../../ui/ErrorBoundary';
import { detectFrontendLanguage } from '../languageMap';

function ExplodingPanel(): JSX.Element {
  throw new Error('panel boom');
}

describe('Phase WS-2 — Language map & ErrorBoundary', () => {
  it('classifies Tier 1, Tier 2, Tier 3, and unknown extensions accurately', () => {
    expect(detectFrontendLanguage('main.py')).toEqual({
      id: 'python',
      monacoId: 'python',
      tier: 1,
      canRun: true,
    });
    expect(detectFrontendLanguage('styles.css').tier).toBe(2);
    expect(detectFrontendLanguage('styles.css').canRun).toBe(false);
    expect(detectFrontendLanguage('README.md').tier).toBe(3);
    expect(detectFrontendLanguage('mystery.xyz')).toEqual({
      id: 'plaintext',
      monacoId: 'plaintext',
      tier: 3,
      canRun: false,
    });
  });

  it('catches panel render errors without blanking the page', () => {
    const original = console.error;
    console.error = () => {};
    try {
      render(
        <ErrorBoundary routeName="workspace">
          <ExplodingPanel />
        </ErrorBoundary>
      );
      expect(screen.getByRole('alert').textContent).toContain('panel failed to render');
      expect(screen.getByRole('alert').textContent).toContain('panel boom');
      expect(screen.getByRole('button', { name: '[retry]' })).toBeTruthy();
    } finally {
      console.error = original;
    }
  });
});
