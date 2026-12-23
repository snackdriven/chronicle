import { it, expect } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

it('negotiates MCP, lists schemas and round-trips synthetic memory over stdio', async () => {
  const client = new Client({ name: 'chronicle-regression-test', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['node_modules/tsx/dist/cli.mjs', 'src/mcp-server.ts'],
    env: { ...process.env, CHRONICLE_DB_PATH: ':memory:' } as Record<string, string>,
    stderr: 'pipe',
  });
  try {
    await client.connect(transport);
    const tools = await client.listTools();
    expect(tools.tools.some(tool => tool.name === 'store_memory')).toBe(true);
    const value = { nested: ['synthetic', 1, true] };
    await client.callTool({ name: 'store_memory', arguments: { key: 'security-test', value } });
    const result = await client.callTool({ name: 'retrieve_memory', arguments: { key: 'security-test' } });
    const text = result.content as Array<{ type: string; text: string }>;
    expect(JSON.parse(text[0].text).data.value).toEqual(value);
  } finally {
    await client.close();
  }
}, 15_000);
