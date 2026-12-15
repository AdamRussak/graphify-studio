import type { OrcaWorkerApi } from 'orca/worker';
export default function activate(orca: OrcaWorkerApi): Promise<void>;
export function deactivate(): void;
