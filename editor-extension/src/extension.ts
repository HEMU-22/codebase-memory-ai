import * as path from 'path';
import * as vscode from 'vscode';
import {
  LanguageClient,
  LanguageClientOptions,
  ServerOptions,
} from 'vscode-languageclient/node';

let client: LanguageClient | undefined;
let completionSeq = 0;

/**
 * Thin VS Code LSP client forwarding requests to `backend.app.editor.lsp.stdio`.
 * Contains zero intelligence logic; never writes files on its own.
 */
export function activate(context: vscode.ExtensionContext): void {
  const cfg = vscode.workspace.getConfiguration('codebaseMemory');
  const pythonCmd = cfg.get<string>('pythonPath', 'python');
  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || '';
  const backendRoot = cfg.get<string>('backendRoot', '') || workspaceRoot;

  const serverOptions: ServerOptions = {
    command: pythonCmd,
    args: ['-m', 'backend.app.editor.lsp.stdio'],
    options: {
      cwd: backendRoot || undefined,
      env: {
        ...process.env,
        PYTHONPATH: backendRoot ? backendRoot : path.resolve(context.extensionPath, '..'),
      },
    },
  };

  const clientOptions: LanguageClientOptions = {
    documentSelector: [
      { scheme: 'file', language: 'python' },
      { scheme: 'file', language: 'typescript' },
      { scheme: 'file', language: 'typescriptreact' },
      { scheme: 'file', language: 'javascript' },
      { scheme: 'file', language: 'javascriptreact' },
    ],
    synchronize: {
      configurationSection: 'codebaseMemory',
    },
  };

  client = new LanguageClient(
    'codebaseMemoryLsp',
    'Codebase Memory AI LSP',
    serverOptions,
    clientOptions
  );

  context.subscriptions.push(client.start());

  // Inline ghost-text completions (Tab to accept, Esc to dismiss)
  const provider: vscode.InlineCompletionItemProvider = {
    async provideInlineCompletionItems(document, position, _ctx, token) {
      if (!cfg.get<boolean>('enableInlineCompletions', true) || !client) {
        return [];
      }
      const delayMs = cfg.get<number>('completionDelayMs', 300);
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
      if (token.isCancellationRequested) return [];

      const seq = ++completionSeq;
      try {
        const res = await client.sendRequest<any>('textDocument/completion', {
          textDocument: { uri: document.uri.fsPath },
          position: { line: position.line, character: position.character },
          text: document.getText(),
          seq,
          provider: 'mock',
        });
        if (!res || res.cancelled || !Array.isArray(res.items) || res.items.length === 0) {
          return [];
        }
        return res.items.map(
          (item: { insertText: string }) =>
            new vscode.InlineCompletionItem(item.insertText, new vscode.Range(position, position))
        );
      } catch {
        return [];
      }
    },
  };

  context.subscriptions.push(
    vscode.languages.registerInlineCompletionItemProvider(
      ['python', 'typescript', 'typescriptreact', 'javascript', 'javascriptreact'],
      provider
    )
  );
}

export function deactivate(): Thenable<void> | undefined {
  return client ? client.stop() : undefined;
}
