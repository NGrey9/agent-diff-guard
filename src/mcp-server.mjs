#!/usr/bin/env node
/**
 * Read-Only stdio MCP Server for agent-diff-guard (zero runtime dependencies, zero egress).
 *
 * Implements JSON-RPC 2.0 over stdio supporting BOTH:
 *  - Newline-delimited JSON-RPC (MCP stdio standard)
 *  - Content-Length framed JSON-RPC (LSP-compatible clients)
 *
 * Tools (strictly read-only):
 *  - analyze_diff: Analyze a unified diff string and return deterministic remediation contract
 *  - analyze_git_range: Inspect a local git revision range safely (no shell execution)
 *  - list_rules: Return full catalog of all 5 novel invariants and rule IDs
 */

import { analyzeDiff, RULE_CATALOG } from './engine.mjs';
import { formatChainguardOutput } from './formatter.mjs';
import { resolveGitDiff } from './git-diff.mjs';
import { loadConfig, normalizeConfig } from './config.mjs';

const SERVER_INFO = {
  name: 'agent-diff-guard',
  version: '1.0.0'
};

const PROTOCOL_VERSION = '2024-11-05';

const CONTRACT_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'AgentDiffGuardRemediationContract',
  type: 'object',
  required: ['schemaVersion', 'tool', 'status', 'summary', 'findings', 'remediationPlan'],
  properties: {
    schemaVersion: { type: 'string', const: '1.0.0' },
    tool: { type: 'string', const: 'agent-diff-guard' },
    status: { type: 'string', enum: ['pass', 'fail', 'skipped'] },
    summary: { type: 'object' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        required: ['ruleId', 'invariant', 'severity', 'file', 'line', 'why', 'minimalFixHint', 'evidenceHash']
      }
    },
    remediationPlan: {
      type: 'object',
      required: ['deterministicOrder', 'agentSelfHealPrompt', 'verifyCommand']
    }
  }
};

const TOOLS = [
  {
    name: 'analyze_diff',
    description:
      'Analyze a unified git diff string against all 5 AI-agent PR invariants (assertion erosion, supply-chain/slopsquatting, protected-zone/CI regression, hidden Unicode/prompt-injection, and deterministic remediation contract). Read-only and zero-egress.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    },
    inputSchema: {
      type: 'object',
      required: ['diff'],
      properties: {
        diff: { type: 'string', description: 'Unified git diff text to analyze.' },
        maxAnnotations: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          description: 'Maximum inline Chainguard annotations to emit (hard-capped at 50).'
        },
        failOn: {
          type: 'string',
          enum: ['error', 'warning'],
          description: 'Severity threshold for failing status.'
        }
      }
    }
  },
  {
    name: 'analyze_git_range',
    description:
      'Run a read-only local `git diff` between baseRef (default CHAINGUARD_BASE_REVISION or HEAD~1) and headRef (default HEAD) and return the deterministic JSON remediation contract.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    },
    inputSchema: {
      type: 'object',
      properties: {
        cwd: { type: 'string', description: 'Path to local git repository (default: server cwd).' },
        baseRef: { type: 'string', description: 'Base git commit/branch/tag.' },
        headRef: { type: 'string', description: 'Head git commit/branch/tag (default: HEAD).' },
        maxAnnotations: { type: 'integer', minimum: 1, maximum: 50 }
      }
    }
  },
  {
    name: 'list_rules',
    description:
      'List every built-in agent-diff-guard rule ID, invariant category, default severity, and description.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    },
    inputSchema: {
      type: 'object',
      properties: {}
    }
  }
];

const RESOURCES = [
  {
    uri: 'agent-diff-guard://rules',
    name: 'Agent Diff Guard Rule Catalog',
    description: 'Complete list of all 5 novel invariants and rule IDs.',
    mimeType: 'application/json'
  },
  {
    uri: 'agent-diff-guard://contract-schema',
    name: 'Deterministic Agent Auto-Remediation Contract Schema',
    description: 'JSON Schema for the structured machine-readable remediation contract.',
    mimeType: 'application/json'
  }
];

export function handleJsonRpcMessage(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
    return {
      jsonrpc: '2.0',
      id: msg?.id ?? null,
      error: { code: -32600, message: 'Invalid JSON-RPC 2.0 Request' }
    };
  }

  const { id, method, params } = msg;

  // Notifications have no `id` and expect no response
  if (id === undefined) {
    return null;
  }

  try {
    switch (method) {
      case 'initialize':
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            serverInfo: SERVER_INFO,
            capabilities: {
              tools: {},
              resources: {}
            }
          }
        };

      case 'ping':
        return { jsonrpc: '2.0', id, result: {} };

      case 'tools/list':
        return { jsonrpc: '2.0', id, result: { tools: TOOLS } };

      case 'tools/call': {
        const toolName = params?.name;
        const toolArgs = params?.arguments || {};

        if (toolName === 'list_rules') {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(RULE_CATALOG, null, 2) }],
              isError: false
            }
          };
        }

        if (toolName === 'analyze_diff') {
          if (typeof toolArgs.diff !== 'string') {
            return {
              jsonrpc: '2.0',
              id,
              result: {
                content: [{ type: 'text', text: 'Missing required string argument: diff' }],
                isError: true
              }
            };
          }
          const config = normalizeConfig({
            maxAnnotations: toolArgs.maxAnnotations,
            failOn: toolArgs.failOn
          });
          const contract = analyzeDiff(toolArgs.diff, { config });
          const formatted = formatChainguardOutput(contract);
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [
                { type: 'text', text: JSON.stringify(contract, null, 2) },
                { type: 'text', text: formatted.summaryMarkdown }
              ],
              structuredContent: contract,
              isError: false
            }
          };
        }

        if (toolName === 'analyze_git_range') {
          const cwd = typeof toolArgs.cwd === 'string' && toolArgs.cwd.trim() ? toolArgs.cwd : process.cwd();
          const config = loadConfig({
            cwd,
            overrides: toolArgs.maxAnnotations ? { maxAnnotations: toolArgs.maxAnnotations } : {}
          });
          const gitRes = resolveGitDiff({
            cwd,
            baseRef: toolArgs.baseRef || null,
            headRef: toolArgs.headRef || 'HEAD',
            env: process.env
          });
          const contract = analyzeDiff(gitRes.diffText, { config, baseRef: gitRes.baseRef });
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(contract, null, 2) }],
              structuredContent: contract,
              isError: false
            }
          };
        }

        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` }
        };
      }

      case 'resources/list':
        return { jsonrpc: '2.0', id, result: { resources: RESOURCES } };

      case 'resources/read': {
        const uri = params?.uri;
        if (uri === 'agent-diff-guard://rules') {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify(RULE_CATALOG, null, 2)
                }
              ]
            }
          };
        }
        if (uri === 'agent-diff-guard://contract-schema') {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify(CONTRACT_SCHEMA, null, 2)
                }
              ]
            }
          };
        }
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32002, message: `Resource not found: ${uri}` }
        };
      }

      default:
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${method}` }
        };
    }
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err instanceof Error ? err.message : String(err) }
    };
  }
}

function writeResponse(payload, framingMode) {
  const json = JSON.stringify(payload);
  if (framingMode === 'content-length') {
    const len = Buffer.byteLength(json, 'utf8');
    process.stdout.write(`Content-Length: ${len}\r\n\r\n${json}`);
  } else {
    process.stdout.write(`${json}\n`);
  }
}

export function startStdioServer() {
  let buffer = Buffer.alloc(0);

  const processBuffer = () => {
    while (buffer.length > 0) {
      const asStr = buffer.toString('utf8');
      if (/^Content-Length:\s*\d+/i.test(asStr)) {
        const headerEnd = buffer.indexOf('\r\n\r\n');
        if (headerEnd === -1) return;
        const headerText = buffer.slice(0, headerEnd).toString('utf8');
        const m = /Content-Length:\s*(\d+)/i.exec(headerText);
        if (!m) return;
        const contentLen = Number(m[1]);
        const bodyStart = headerEnd + 4;
        if (buffer.length < bodyStart + contentLen) return;
        const body = buffer.slice(bodyStart, bodyStart + contentLen).toString('utf8');
        buffer = buffer.slice(bodyStart + contentLen);
        try {
          const parsed = JSON.parse(body);
          const reply = handleJsonRpcMessage(parsed);
          if (reply) writeResponse(reply, 'content-length');
        } catch {
          writeResponse(
            { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } },
            'content-length'
          );
        }
        continue;
      }

      const newlineIdx = buffer.indexOf('\n');
      if (newlineIdx === -1) return;
      const line = buffer.slice(0, newlineIdx).toString('utf8').trim();
      buffer = buffer.slice(newlineIdx + 1);
      if (!line) continue;

      try {
        const parsed = JSON.parse(line);
        const reply = handleJsonRpcMessage(parsed);
        if (reply) writeResponse(reply, 'newline');
      } catch {
        writeResponse(
          { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } },
          'newline'
        );
      }
    }
  };

  process.stdin.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    processBuffer();
  });

  process.stdin.on('end', () => {
    processBuffer();
  });
}

import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const isDirectRun =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectRun) {
  startStdioServer();
}
