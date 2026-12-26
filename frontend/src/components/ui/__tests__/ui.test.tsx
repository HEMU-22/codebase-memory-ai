import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Badge, Button, Input, Modal } from '../index';

describe('UI Kit — Button', () => {
  it('renders variants and disables interaction when loading', () => {
    const onClick = vi.fn();
    render(
      <Button variant="primary" isLoading onClick={onClick}>
        Save
      </Button>
    );
    const btn = screen.getByRole('button', { name: /save/i });
    expect(btn).toHaveProperty('disabled', true);
    expect(btn.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('supports danger and ghost variants', () => {
    render(
      <>
        <Button variant="danger">Delete</Button>
        <Button variant="ghost">Cancel</Button>
      </>
    );
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });
});

describe('UI Kit — Input', () => {
  it('links label and error message accessibly', () => {
    render(<Input label="Project Name" error="Required field" />);
    const input = screen.getByLabelText('Project Name');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe('Required field');
  });
});

describe('UI Kit — Badge', () => {
  it('renders semantic verification labels', () => {
    render(
      <>
        <Badge variant="verified" dot>Verified</Badge>
        <Badge variant="partial" dot>Partially verified</Badge>
        <Badge variant="unverified" dot>Unverified</Badge>
      </>
    );
    expect(screen.getByText('[Verified]')).toBeTruthy();
    expect(screen.getByText('[Partially verified]')).toBeTruthy();
    expect(screen.getByText('[Unverified]')).toBeTruthy();
  });
});

describe('UI Kit — Modal focus trap & Escape', () => {
  it('traps Tab focus inside modal and closes on Escape', () => {
    const onClose = vi.fn();
    render(
      <Modal
        isOpen={true}
        onClose={onClose}
        title="Confirm Action"
        footer={
          <>
            <Button variant="ghost">Cancel</Button>
            <Button variant="primary">Confirm</Button>
          </>
        }
      >
        <p>Body text</p>
      </Modal>
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeTruthy();

    const buttons = dialog.querySelectorAll('button');
    expect(buttons.length).toBeGreaterThanOrEqual(3); // close, cancel, confirm
    const first = buttons[0];
    const last = buttons[buttons.length - 1];

    // Focus wraps from last to first on Tab
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    // Focus wraps from first to last on Shift+Tab
    first.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Escape closes modal
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
