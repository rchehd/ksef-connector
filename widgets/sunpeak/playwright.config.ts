import { defineConfig } from 'sunpeak/test/config';

const endpoint = new URL(process.env.KSEF_WIDGET_MOCK_MCP ?? 'http://127.0.0.1:42178/mcp');
if (endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1' || endpoint.pathname !== '/mcp' ||
    endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
  throw new Error('The Worker widget smoke test requires a loopback MCP mock.');
}

const simulations = process.env.KSEF_WIDGET_SIMULATIONS === '1';

export default defineConfig({
  hosts: ['chatgpt'],
  testDir: simulations ? 'tests/e2e' : 'tests/worker',
  simulationsDir: simulations ? 'tests/simulations' : undefined,
  server: {
    url: endpoint.href,
    headers: { Authorization: 'Bearer ksef-worker-local-preview-mcp-code-only' },
  },
});
