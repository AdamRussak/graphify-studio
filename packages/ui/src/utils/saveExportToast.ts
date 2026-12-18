import type { SaveExportResult } from '@graphify-studio/protocol';

function failureText(err: unknown): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  const text = String(err).trim();
  return text && text !== 'undefined' ? text : 'Export failed';
}

/** Toast "Exported …" only after a real save. Cancel is silent; every other failure shows why. */
export async function saveExportWithToast(
  save: () => Promise<SaveExportResult>,
  filename: string,
  onToast: (message: string) => void
): Promise<void> {
  try {
    const result = await save();
    if (result.saved) {
      onToast(`Exported ${filename}`);
      return;
    }
    if (result.cancelled) return;
    const reason = result.error?.trim();
    onToast(reason ? reason : 'Export failed');
  } catch (err) {
    onToast(failureText(err));
  }
}
