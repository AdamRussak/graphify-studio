import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { GraphNavigatePayload, SubgraphMode } from '@graphify-studio/protocol';

export const NAV_BRIDGE_FILE = path.join(os.tmpdir(), 'graphify-studio-nav.json');

export interface NavSignalEnvelope {
  ts: number;
  payload: GraphNavigatePayload;
}

const ALLOWED_LENSES = new Set(['map', 'dag', 'radar']);
const ALLOWED_DAG_MODES = new Set<SubgraphMode>(['community', 'ego', 'blast', 'path']);

export function sanitizeNavPayload(raw: unknown): GraphNavigatePayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const clean: GraphNavigatePayload = {};

  if (typeof obj.workspaceId === 'string' && obj.workspaceId.length > 0) {
    clean.workspaceId = obj.workspaceId;
  }
  if (typeof obj.lens === 'string' && ALLOWED_LENSES.has(obj.lens)) {
    clean.lens = obj.lens as GraphNavigatePayload['lens'];
  }
  if (typeof obj.dagMode === 'string' && ALLOWED_DAG_MODES.has(obj.dagMode as SubgraphMode)) {
    clean.dagMode = obj.dagMode as SubgraphMode;
  }
  if (typeof obj.nodeId === 'string' && obj.nodeId.length > 0) clean.nodeId = obj.nodeId;
  if (typeof obj.targetNodeId === 'string' && obj.targetNodeId.length > 0) {
    clean.targetNodeId = obj.targetNodeId;
  }
  if (typeof obj.communityId === 'string' && obj.communityId.length > 0) {
    clean.communityId = obj.communityId;
  }
  if (obj.language === null || (typeof obj.language === 'string' && obj.language.length > 0)) {
    clean.language = obj.language;
  }
  if (obj.folder === null || (typeof obj.folder === 'string' && obj.folder.length > 0)) {
    clean.folder = obj.folder;
  }
  if (Array.isArray(obj.highlightIds)) {
    clean.highlightIds = obj.highlightIds
      .filter((id): id is string => typeof id === 'string' && id.length > 0)
      .slice(0, 50);
  }
  if (typeof obj.note === 'string' && obj.note.length > 0) {
    clean.note = obj.note.slice(0, 240);
  }

  return clean;
}

export function writeNavSignal(
  payload: GraphNavigatePayload,
  filePath = NAV_BRIDGE_FILE
): NavSignalEnvelope {
  const clean = sanitizeNavPayload(payload) ?? {};
  const prev = readNavSignal(filePath);
  const ts = Math.max(Date.now(), (prev?.ts ?? 0) + 1);
  const envelope: NavSignalEnvelope = {
    ts,
    payload: clean
  };
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(envelope), 'utf8');
  return envelope;
}

export function readNavSignal(filePath = NAV_BRIDGE_FILE): NavSignalEnvelope | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
      ts?: unknown;
      payload?: unknown;
    };
    if (typeof raw?.ts !== 'number' || !Number.isFinite(raw.ts)) return null;
    const payload = sanitizeNavPayload(raw.payload);
    if (!payload) return null;
    return { ts: raw.ts, payload };
  } catch {
    return null;
  }
}
