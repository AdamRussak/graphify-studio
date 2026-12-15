import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type {
  ChatTarget,
  ContextPacketRequest,
  HostBridge,
  PromptTemplateId
} from '@graphify-studio/protocol';
import { Copy, MessageSquarePlus, Play, Send, Sparkles } from 'lucide-react';

export interface ChatTransferMenuProps {
  bridge: HostBridge;
  workspaceId: string;
  packetRequest: Omit<ContextPacketRequest, 'promptTemplate'>;
  defaultTemplate?: PromptTemplateId;
  compact?: boolean;
  label?: string;
  placement?: 'down' | 'up';
  onToast: (msg: string) => void;
}

const TEMPLATE_OPTIONS: Array<{ id: PromptTemplateId; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'explain', label: 'Explain' },
  { id: 'refactor', label: 'Refactor' },
  { id: 'break-cycle', label: 'Break Cycle' },
  { id: 'tests', label: 'Write Tests' },
  { id: 'trace', label: 'Trace Flow' }
];

const AGENT_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'claude', label: 'Claude' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'antigravity', label: 'Antigravity' },
  { id: 'codex', label: 'Codex' }
];

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to textarea fallback
    }
  }
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.insetInlineStart = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    document.body.removeChild(textarea);
  }
  return ok;
}

export function ChatTransferMenu({
  bridge,
  workspaceId,
  packetRequest,
  defaultTemplate = 'none',
  compact = false,
  label,
  placement = 'down',
  onToast
}: ChatTransferMenuProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const tplId = useId();
  const targetId = useId();
  const [open, setOpen] = useState(false);
  const [template, setTemplate] = useState<PromptTemplateId>(defaultTemplate);
  const [targets, setTargets] = useState<ChatTarget[]>([]);
  const [selectedTargetId, setSelectedTargetId] = useState<string>('');
  const [selectedAgent, setSelectedAgent] = useState<string>('claude');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTemplate(defaultTemplate);
  }, [defaultTemplate]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    if (bridge.capabilities.chatSend) {
      void bridge
        .request('chat.targets', { workspaceId: workspaceId || undefined })
        .then((list) => {
          if (cancelled) return;
          setTargets(list);
          setSelectedTargetId((prev) =>
            prev && list.some((t) => t.id === prev) ? prev : (list[0]?.id ?? '')
          );
        })
        .catch(() => {
          if (!cancelled) setTargets([]);
        });
    }

    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        setOpen(false);
      }
    };

    const onPointerDown = (ev: MouseEvent): void => {
      if (wrapRef.current && !wrapRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      cancelled = true;
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, bridge, workspaceId]);

  const buildPacket = useCallback(async () => {
    return bridge.request('context.build', {
      ...packetRequest,
      workspaceId: packetRequest.workspaceId ?? (workspaceId || undefined),
      promptTemplate: template
    });
  }, [bridge, packetRequest, workspaceId, template]);

  const handleCopy = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      const packet = await buildPacket();
      const copied = await copyTextWithFallback(packet.markdown);
      if (copied) {
        onToast(`Copied ~${packet.tokenEstimate} tokens`);
        setOpen(false);
      } else {
        onToast('Clipboard unavailable — unable to copy context');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to build context packet');
    } finally {
      setBusy(false);
    }
  };

  const handleSend = async (enter: boolean): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      const packet = await buildPacket();
      const res = await bridge.request('chat.send', {
        workspaceId: workspaceId || undefined,
        targetId: selectedTargetId || undefined,
        text: packet.markdown,
        enter
      });
      if (res.ok) {
        const dest = res.targetLabel ?? res.delivery;
        onToast(enter ? `Sent to ${dest}` : `Drafted in ${dest}`);
        setOpen(false);
      } else {
        onToast(res.error ?? 'Failed to send context to chat');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to send context to chat');
    } finally {
      setBusy(false);
    }
  };

  const handleLaunchAgent = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      const packet = await buildPacket();
      const res = await bridge.request('agent.launch', {
        workspaceId: workspaceId || undefined,
        agent: selectedAgent,
        prompt: packet.markdown
      });
      if (res.ok) {
        onToast(`Launched ${selectedAgent} agent`);
        setOpen(false);
      } else {
        onToast(res.error ?? `Failed to launch ${selectedAgent}`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : `Failed to launch ${selectedAgent}`);
    } finally {
      setBusy(false);
    }
  };

  const triggerText = label ?? (compact ? 'Ask' : 'Ask / Send');

  return (
    <div
      ref={wrapRef}
      className="gs-chat-menu-wrap nodrag nopan"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={compact ? 'gs-mini-btn gs-chat-trigger' : 'gs-btn gs-btn--primary gs-chat-trigger'}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <MessageSquarePlus size={compact ? 11 : 13} aria-hidden="true" />
        <span>{triggerText}</span>
      </button>

      {open && (
        <div
          className={`gs-chat-popover${placement === 'up' ? ' gs-chat-popover--up' : ''}`}
          role="dialog"
          aria-label="Send graph context to chat"
        >
          <div className="gs-chat-field">
            <label className="gs-chat-label" htmlFor={tplId}>
              Prompt template
            </label>
            <select
              id={tplId}
              className="gs-select gs-chat-select"
              value={template}
              onChange={(e) => setTemplate(e.target.value as PromptTemplateId)}
              disabled={busy}
            >
              {TEMPLATE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {targets.length > 0 && (
            <div className="gs-chat-field">
              <label className="gs-chat-label" htmlFor={targetId}>
                Chat target
              </label>
              <select
                id={targetId}
                className="gs-select gs-chat-select"
                value={selectedTargetId}
                onChange={(e) => setSelectedTargetId(e.target.value)}
                disabled={busy}
              >
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="gs-chat-actions">
            <button
              type="button"
              className="gs-btn gs-chat-action-btn"
              disabled={busy}
              onClick={() => void handleCopy()}
            >
              <Copy size={12} aria-hidden="true" />
              <span>Copy Context</span>
            </button>

            {bridge.capabilities.chatSend && (
              <>
                <button
                  type="button"
                  className="gs-btn gs-chat-action-btn"
                  disabled={busy}
                  onClick={() => void handleSend(false)}
                >
                  <Sparkles size={12} aria-hidden="true" />
                  <span>Draft in Chat</span>
                </button>
                <button
                  type="button"
                  className="gs-btn gs-btn--primary gs-chat-action-btn"
                  disabled={busy}
                  onClick={() => void handleSend(true)}
                >
                  <Send size={12} aria-hidden="true" />
                  <span>Send Now</span>
                </button>
              </>
            )}
          </div>

          {bridge.capabilities.agentLaunch && (
            <div className="gs-chat-agent-row">
              <select
                aria-label="Agent type"
                className="gs-select gs-chat-agent-select"
                value={selectedAgent}
                onChange={(e) => setSelectedAgent(e.target.value)}
                disabled={busy}
              >
                {AGENT_OPTIONS.map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="gs-btn"
                disabled={busy}
                onClick={() => void handleLaunchAgent()}
              >
                <Play size={12} aria-hidden="true" />
                <span>Ask New Agent</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
