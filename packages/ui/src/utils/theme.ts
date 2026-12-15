export type ThemeMode = 'dark' | 'light';

export function applyThemeMode(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.classList.toggle('light', mode === 'light');
  root.classList.toggle('dark', mode === 'dark');
  if (document.body) {
    document.body.classList.toggle('vscode-light', mode === 'light');
    document.body.classList.toggle('vscode-dark', mode === 'dark');
  }
}

export function detectInitialTheme(): ThemeMode {
  if (typeof document !== 'undefined') {
    const body = document.body;
    if (body?.classList.contains('vscode-light') || document.documentElement.classList.contains('light')) {
      return 'light';
    }
    if (body?.classList.contains('vscode-dark') || document.documentElement.classList.contains('dark')) {
      return 'dark';
    }
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}
