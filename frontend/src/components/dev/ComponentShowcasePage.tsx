import React, { useState } from 'react';
import { FolderGit2, ShieldCheck } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CodeBlock,
  EmptyState,
  Input,
  Modal,
  Skeleton,
  Tabs,
  Textarea,
  Tooltip,
} from '../ui';
import { TerminalWindow } from '../assist/TerminalWindow';
import { TerminalTyper } from '../assist/TerminalTyper';

const SAMPLE_SNIPPET = `export const verifyPatch = async (patchId: string) => {
  // Runs whitelisted checks in an isolated temp copy
  return { status: "verified", patchId };
};`;

/**
 * Dev-only component catalog rendered at /__components (never bundled into prod routes).
 */
export const ComponentShowcasePage: React.FC = () => {
  const [tab, setTab] = useState('tokens');
  const [modalOpen, setModalOpen] = useState(false);
  const [inputVal, setInputVal] = useState('');

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[var(--cmai-text)] px-6 py-12">
      <div className="max-w-5xl mx-auto space-y-10">
        <header className="space-y-2 pb-6 border-b border-[var(--cmai-border)]">
          <div className="flex items-center gap-2 cmai-eyebrow">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--cmai-accent)]" />
            <span>00 · DESIGN SYSTEM (DEV ONLY)</span>
          </div>
          <h1
            className="font-display font-semibold tracking-tight"
            style={{ fontSize: 'var(--cmai-text-display)', lineHeight: 1.05 }}
          >
            Codebase Memory UI Kit
          </h1>
          <p className="text-sm text-[var(--cmai-text-muted)] max-w-2xl">
            Pure-black editorial surfaces, single mint accent (#80E6AE), hairline borders,
            and WCAG AA contrast tokens.
          </p>
        </header>

        <Tabs
          activeId={tab}
          onChange={setTab}
          ariaLabel="Component categories"
          items={[
            { id: 'tokens', label: 'Controls & Badges' },
            { id: 'surfaces', label: 'Surfaces & Code' },
            { id: 'feedback', label: 'Overlays & Empty States' },
          ]}
        />

        {tab === 'tokens' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card variant="solid" className="space-y-4">
              <p className="cmai-eyebrow">Buttons</p>
              <div className="flex flex-wrap gap-2.5">
                <Button variant="primary">Primary Action</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">Danger</Button>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Button size="sm" isLoading>Loading</Button>
                <Button size="sm" disabled>Disabled</Button>
                <Tooltip content="Keyboard focusable tooltip">
                  <Button size="sm" variant="secondary">Hover / Focus</Button>
                </Tooltip>
              </div>
            </Card>

            <Card variant="glass" className="space-y-4">
              <p className="cmai-eyebrow">Status Badges</p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="verified" dot>Verified</Badge>
                <Badge variant="partial" dot>Partially verified</Badge>
                <Badge variant="unverified" dot>Unverified</Badge>
                <Badge variant="info" dot>Local Ollama</Badge>
                <Badge variant="default">Offline Mock</Badge>
              </div>
              <div className="pt-2 space-y-3">
                <Input
                  label="Repository Name"
                  hint="Optional"
                  placeholder="my-service-api"
                  value={inputVal}
                  onChange={(e) => setInputVal(e.target.value)}
                />
                <Input
                  label="API Endpoint"
                  placeholder="https://..."
                  error="Must start with https:// or http://127.0.0.1"
                />
              </div>
            </Card>
          </div>
        )}

        {tab === 'surfaces' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card variant="solid" interactive>
                <p className="cmai-eyebrow mb-2">Solid Surface (Interactive)</p>
                <p className="text-sm text-[var(--cmai-text-muted)]">
                  Subtle -2px lift and hairline border brightening on hover.
                </p>
              </Card>
              <Card variant="glass" interactive>
                <p className="cmai-eyebrow mb-2">Glass Surface</p>
                <p className="text-sm text-[var(--cmai-text-muted)]">
                  Translucent blurred surface for overlays, command bars, and hero panels.
                </p>
              </Card>
            </div>
            <CodeBlock code={SAMPLE_SNIPPET} fileName="verifyPatch.ts" />
            <TerminalWindow title="live-assist — preview.ts">
              <div className="p-4 space-y-2">
                <div className="text-[11px] text-[var(--term-muted)]">
                  <span className="text-[var(--term-accent)]">$</span> classify: incomplete_function
                </div>
                <TerminalTyper
                  seed="dev-preview-terminal"
                  prompt="❯"
                  text="Detected an unfinished guard clause. Press Esc or click to skip typing."
                />
              </div>
            </TerminalWindow>
            <Textarea label="Notes" placeholder="Add context about this patch..." rows={3} />
          </div>
        )}

        {tab === 'feedback' && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <Button onClick={() => setModalOpen(true)}>Open Tier 3 Modal</Button>
              <Skeleton className="h-9 w-48" />
            </div>

            <EmptyState
              icon={<FolderGit2 className="w-5 h-5" />}
              title="No projects indexed yet"
              description="Upload a repository ZIP or source files to generate AST symbols, semantic embeddings, and grounded AI answers."
              action={
                <Button variant="primary">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Upload First Project</span>
                </Button>
              }
            />
          </div>
        )}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Confirm Multi-File Apply"
        description="Tier 3 modal: traps keyboard focus and closes on Escape."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => setModalOpen(false)}>Apply Patch</Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-[var(--cmai-text-muted)]">
          This preview demonstrates focus trapping between the close icon, Cancel, and Apply Patch
          buttons. Press <kbd className="font-mono px-1 py-0.5 rounded bg-white/10">Escape</kbd> to
          dismiss and restore focus.
        </p>
      </Modal>
    </div>
  );
};
