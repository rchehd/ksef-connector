import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { escapeHTML } from './types';

export const mimeType = 'text/html;profile=mcp-app';

export function widget(uri: string) {
  return { ui: { resourceUri: uri } };
}

export function screen(server: McpServer, name: string, uri: string, html: string, origin: string) {
  server.registerResource(name, uri, { mimeType }, async () => ({
    contents: [{
      uri, mimeType, text: html.replaceAll('__KSEF_WORKER_ORIGIN__', () => escapeHTML(origin)),
      _meta: { ui: { csp: { connectDomains: [origin] }, permissions: { clipboardWrite: {} } } },
    }],
  }));
}

// Widgets run in Claude or ChatGPT sandboxes; loopback is allowed only for a local http Worker.
export function widgetOrigin(request: Request, origin: string) {
  if (origin === 'null' || origin === new URL(request.url).origin) return true;
  try {
    const url = new URL(origin);
    const sandbox = url.hostname.endsWith('.oaiusercontent.com') || /^[0-9a-f]{32}\.claudemcpcontent\.com$/.test(url.hostname);
    return url.origin === origin && ((url.protocol === 'https:' && sandbox) ||
      (new URL(request.url).protocol === 'http:' && url.protocol === 'http:' &&
        ['127.0.0.1', 'localhost'].includes(url.hostname)));
  } catch { return false; }
}
