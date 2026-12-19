import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { RawAnalysisJson, RawGraphJson } from '@graphify-studio/protocol';

export interface LoadedGraphFiles {
  rawGraph: RawGraphJson | null;
  rawAnalysis: RawAnalysisJson | null;
  graphPath: string | null;
  headCommit: string | null;
  error?: string;
}

export function parseSourceLine(location?: string): number | undefined {
  if (!location) return undefined;
  const match = location.match(/(\d+)/);
  if (!match) return undefined;
  const num = Number.parseInt(match[1], 10);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

export function parseGraphifyJson(
  rawGraphText: string,
  rawAnalysisText?: string | null
): { rawGraph: RawGraphJson | null; rawAnalysis: RawAnalysisJson | null; error?: string } {
  let rawGraph: RawGraphJson | null = null;
  let rawAnalysis: RawAnalysisJson | null = null;

  try {
    const parsed = JSON.parse(rawGraphText) as RawGraphJson;
    if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.links)) {
      return {
        rawGraph: null,
        rawAnalysis: null,
        error: 'Invalid graph.json structure: expected "nodes" and "links" arrays.'
      };
    }
    rawGraph = parsed;
  } catch (err) {
    return {
      rawGraph: null,
      rawAnalysis: null,
      error: `Failed to parse graph.json: ${err instanceof Error ? err.message : String(err)}`
    };
  }

  if (rawAnalysisText) {
    try {
      rawAnalysis = JSON.parse(rawAnalysisText) as RawAnalysisJson;
    } catch {
      rawAnalysis = null;
    }
  }

  return { rawGraph, rawAnalysis };
}

export function resolveGitHead(repoDir: string): string | null {
  try {
    const out = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: repoDir,
      encoding: 'utf8',
      timeout: 1500,
      stdio: ['ignore', 'pipe', 'ignore']
    });
    const trimmed = out.trim();
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

export function resolveGraphFilePath(repoDir: string, relativeGraphPath = 'graphify-out/graph.json'): string {
  const resolvedRoot = path.resolve(repoDir);
  const candidate = path.resolve(resolvedRoot, relativeGraphPath);
  if (candidate !== resolvedRoot && !candidate.startsWith(resolvedRoot + path.sep)) {
    return path.join(resolvedRoot, 'graphify-out', 'graph.json');
  }
  return candidate;
}

export function missingGraphError(relativeGraphPath: string): string {
  return `No graph found at ${relativeGraphPath}. Run: graphify extract . --code-only`;
}

export function loadGraphifyFromDir(
  repoDir: string,
  relativeGraphPath = 'graphify-out/graph.json'
): LoadedGraphFiles {
  const graphPath = resolveGraphFilePath(repoDir, relativeGraphPath);
  const headCommit = resolveGitHead(repoDir);

  if (!fs.existsSync(graphPath)) {
    return {
      rawGraph: null,
      rawAnalysis: null,
      graphPath,
      headCommit,
      error: missingGraphError(relativeGraphPath)
    };
  }

  let rawGraphText = '';
  try {
    rawGraphText = fs.readFileSync(graphPath, 'utf8');
  } catch (err) {
    return {
      rawGraph: null,
      rawAnalysis: null,
      graphPath,
      headCommit,
      error: `Unable to read ${relativeGraphPath}: ${err instanceof Error ? err.message : String(err)}`
    };
  }

  const analysisPath = path.join(path.dirname(graphPath), '.graphify_analysis.json');
  let rawAnalysisText: string | null = null;
  if (fs.existsSync(analysisPath)) {
    try {
      rawAnalysisText = fs.readFileSync(analysisPath, 'utf8');
    } catch {
      rawAnalysisText = null;
    }
  }

  const parsed = parseGraphifyJson(rawGraphText, rawAnalysisText);
  return {
    rawGraph: parsed.rawGraph,
    rawAnalysis: parsed.rawAnalysis,
    graphPath,
    headCommit,
    error: parsed.error
  };
}

/** Ensures a relative file path resolves strictly inside workspaceRoot. */
export function resolveSafeWorkspaceFile(workspaceRoot: string, sourceFile: string): string | null {
  if (!sourceFile || path.isAbsolute(sourceFile)) {
    // Allow normalizing absolute paths only if they already reside inside workspaceRoot
    if (!sourceFile) return null;
  }
  const root = path.resolve(workspaceRoot);
  const candidate = path.isAbsolute(sourceFile)
    ? path.resolve(sourceFile)
    : path.resolve(root, sourceFile);
  if (candidate === root || !candidate.startsWith(root + path.sep)) {
    return null;
  }
  return candidate;
}
