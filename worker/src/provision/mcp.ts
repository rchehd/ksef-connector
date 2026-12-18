import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { version } from '../../package.json';
import connectHTML from '../generated/connect-setup.html';
import { screen, widget } from '../widget';

const connectURI = 'ui://ksef-setup/connect.html';

export interface SetupLinks {
  signupURL: string;
  tokenURL: string;
  tokensURL: string;
}

export async function serveSetupMcp(request: Request, links: SetupLinks) {
  const server = new McpServer({ name: 'KSeF Connector setup', version }, {
    instructions: 'Use ksef_connect only to deploy a new KSeF Connector Worker to the user’s own Cloudflare account, when the user has none yet. Never use it to open or change settings of a connected Worker; for that use ksef_open_setup on the user’s own KSeF Connector. Never ask for Cloudflare tokens, KSeF credentials or the owner access code in chat.',
  });
  screen(server, 'KSeF Connector setup', connectURI, connectHTML, new URL(request.url).origin);
  server.registerTool('ksef_connect', {
    description: 'Deploy a NEW KSeF Connector Worker to the user’s own Cloudflare account. Use only when the user has no KSeF Connector Worker yet. Never use it to open or change settings of a connected Worker; for that use ksef_open_setup on the user’s own KSeF Connector.',
    annotations: { readOnlyHint: true }, _meta: widget(connectURI),
  }, async () => ({
    structuredContent: { ...links },
    content: [{
      type: 'text' as const,
      text: 'The KSeF Connector setup widget is open. The user creates a Cloudflare token and deploys there. Do not ask for tokens or codes in chat.',
    }],
  }));

  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}
