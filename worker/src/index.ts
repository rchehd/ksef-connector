import { OAuthProvider, getOAuthApi, insufficientScope } from '@cloudflare/workers-oauth-provider';
import type { OAuthProviderOptions, OAuthResourceAuth } from '@cloudflare/workers-oauth-provider';
import { bearer, matchesKey, oauthAuthorize, serveWebsite } from './http';
import { serveMcp } from './mcp';
import { publicError } from './types';
import type { Env } from './types';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/mcp' && matchesKey(env.MCP_API_KEY, bearer(request)) &&
          !matchesKey(env.OWNER_KEY, bearer(request))) return serveMcp(request, env);
      if (url.pathname === '/mcp' || url.pathname === '/authorize' || url.pathname.startsWith('/oauth/') ||
          url.pathname.startsWith('/.well-known/')) {
        if (!env.OAUTH_KV) return new Response('MCP authorization is unavailable.', { status: 503 });
        const options: OAuthProviderOptions<Env> = {
          apiRoute: '/mcp',
          apiHandler: {
            fetch: (req, bindings, context) => {
              const { auth } = context as ExecutionContext & { auth?: OAuthResourceAuth };
              if (!auth) return new Response('MCP authorization is required.', { status: 401 });
              if (!auth.scope.includes('ksef:read')) return insufficientScope(auth, ['ksef:read']);
              return serveMcp(req, bindings);
            },
          },
          defaultHandler: { fetch: req => oauthAuthorize(req, env, getOAuthApi(options, env)) },
          authorizeEndpoint: '/authorize', tokenEndpoint: '/oauth/token', clientRegistrationEndpoint: '/oauth/register',
          scopesSupported: ['ksef:read', 'offline_access'], requiredScopes: ['ksef:read'],
          resourceMetadata: { resource: url.origin + '/mcp', authorization_servers: [url.origin] },
        };
        return await new OAuthProvider(options).fetch(request, env, ctx);
      }
      return await serveWebsite(request, env);
    } catch (reason) {
      const error = publicError(reason);
      return new Response(error.message, {
        status: error.status, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  },
} satisfies ExportedHandler<Env>;
