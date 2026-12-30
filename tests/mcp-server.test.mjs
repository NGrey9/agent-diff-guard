import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const MCP_SERVER = resolve(ROOT, 'src', 'mcp-server.mjs');

function runMcpSession(messages, framing = 'newline') {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [MCP_SERVER], {
      cwd: ROOT,
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stdoutBuf = Buffer.alloc(0);
    let stderrText = '';

    child.stdout.on('data', (chunk) => {
      stdoutBuf = Buffer.concat([stdoutBuf, chunk]);
    });
    child.stderr.on('data', (chunk) => {
      stderrText += chunk.toString('utf8');
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) {
        return reject(new Error(`MCP server exited ${code}: ${stderrText}`));
      }
      const replies = [];
      if (framing === 'content-length') {
        let buf = stdoutBuf;
        while (buf.length > 0) {
          const sep = buf.indexOf('\r\n\r\n');
          if (sep === -1) break;
          const header = buf.slice(0, sep).toString('utf8');
          const m = /Content-Length:\s*(\d+)/i.exec(header);
          if (!m) break;
          const len = Number(m[1]);
          const body = buf.slice(sep + 4, sep + 4 + len).toString('utf8');
          replies.push(JSON.parse(body));
          buf = buf.slice(sep + 4 + len);
        }
      } else {
        for (const line of stdoutBuf.toString('utf8').split('\n')) {
          if (line.trim()) replies.push(JSON.parse(line));
        }
      }
      resolvePromise({ replies, stderrText });
    });

    for (const msg of messages) {
      const json = JSON.stringify(msg);
      if (framing === 'content-length') {
        const bytes = Buffer.byteLength(json, 'utf8');
        child.stdin.write(`Content-Length: ${bytes}\r\n\r\n${json}`);
      } else {
        child.stdin.write(`${json}\n`);
      }
    }
    child.stdin.end();
  });
}

test('MCP stdio server: newline-delimited JSON-RPC handshake, tools/list, analyze_diff, and resources', async () => {
  const trojanDiff = readFileSync(resolve(ROOT, 'fixtures', '04-trojan-source-prompt-inject.diff'), 'utf8');

  const { replies, stderrText } = await runMcpSession([
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2024-11-05', clientInfo: { name: 'test-client', version: '1.0' }, capabilities: {} }
    },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'ping' },
    { jsonrpc: '2.0', id: 3, method: 'tools/list' },
    {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'analyze_diff', arguments: { diff: trojanDiff } }
    },
    { jsonrpc: '2.0', id: 5, method: 'resources/list' },
    {
      jsonrpc: '2.0',
      id: 6,
      method: 'resources/read',
      params: { uri: 'agent-diff-guard://contract-schema' }
    }
  ]);

  assert.strictEqual(stderrText, '');
  assert.strictEqual(replies.length, 6);

  // 1. initialize
  assert.strictEqual(replies[0].result.serverInfo.name, 'agent-diff-guard');
  assert.strictEqual(replies[0].result.protocolVersion, '2024-11-05');

  // 3. tools/list — strictly read-only
  const tools = replies[2].result.tools;
  assert.strictEqual(tools.length, 3);
  assert.ok(tools.every((t) => t.annotations.readOnlyHint === true && t.annotations.destructiveHint === false));

  // 4. analyze_diff structured contract
  const callRes = replies[3].result;
  assert.strictEqual(callRes.isError, false);
  const contract = callRes.structuredContent;
  assert.strictEqual(contract.status, 'fail');
  assert.ok(contract.findings.some((f) => f.ruleId === 'AG004-BIDI-TROJAN'));
  assert.ok(contract.findings.some((f) => f.ruleId === 'AG004-UNICODE-TAG'));

  // 5-6. resources
  assert.strictEqual(replies[4].result.resources.length, 2);
  const schemaText = replies[5].result.contents[0].text;
  assert.strictEqual(JSON.parse(schemaText).title, 'AgentDiffGuardRemediationContract');
});

test('MCP stdio server: Content-Length framing compatibility and list_rules tool call', async () => {
  const { replies } = await runMcpSession(
    [
      { jsonrpc: '2.0', id: 10, method: 'initialize', params: {} },
      { jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'list_rules', arguments: {} } }
    ],
    'content-length'
  );

  assert.strictEqual(replies.length, 2);
  assert.strictEqual(replies[0].id, 10);
  const rules = JSON.parse(replies[1].result.content[0].text);
  assert.ok(Array.isArray(rules) && rules.length >= 18);
});
