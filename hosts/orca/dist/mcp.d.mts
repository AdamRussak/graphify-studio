export const SERVER_INFO: { readonly name: string; readonly version: string };
export interface McpJsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: unknown;
}
export interface McpJsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}
export function handleMcpRequest(req: McpJsonRpcRequest): Promise<McpJsonRpcResponse | null>;
