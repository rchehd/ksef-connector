# KSeF Connector

Read-only MCP for Poland’s KSeF 2.0. Each user deploys the TypeScript Worker in their own Cloudflare account. The Sunpeak widgets handle token or certificate setup, invoice previews, and notification history.

## Test locally

Requires Node.js 24+ and OpenSSL. Run from the repository root.

```sh
npm ci --prefix worker
npm ci --prefix widgets/sunpeak
npm --prefix widgets/sunpeak exec -- playwright install --only-shell chromium

npm --prefix worker run lint:ts
npm --prefix worker run check
npm --prefix worker test
npm --prefix worker run test:widgets
npm --prefix worker run verify:bundle
npm --prefix worker run package:worker
```

The tests use local D1 and a fictional KSeF server. `verify:bundle` builds the widgets and writes the bundled JavaScript Worker to `worker/dist/` without deploying it.

Run `npm --prefix worker run preview:widgets` to open a local Sunpeak preview with fictional invoices and language settings. The command prints the preview URLs and the mock owner access code. The [simulation fixtures](widgets/sunpeak/tests/simulations) are source files for development and are excluded from the Worker release bundle.

## Build the Codex plugin

```sh
npm --prefix worker run build:plugin
npm --prefix worker run lint:plugin
```

The package is in `worker/plugin-dist/ksef-cloud/`. The default endpoint is the loopback mock. For a deployed Worker, pass its HTTPS endpoint with `npm --prefix worker run build:plugin -- https://your-worker.example/mcp`. The linter checks the generated files against the [Agent Plugins schemas](https://agent-plugins.org/schemas) and enforces the KSeF endpoint rules.

## Connect a Worker

The deployment wizard creates the Worker, D1 and KV in the selected Cloudflare account. Save the MCP address and owner access code shown after deployment. Add the address in Codex or Claude, approve access on the Worker’s sign-in page, then open **KSeF settings** to save a token or certificate. [Codex](https://developers.openai.com/plugins/deploy/connect-chatgpt) · [Claude](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)

In **KSeF settings**, keep **Automatic** to follow the client language or choose English, Polish, Ukrainian or Russian. Save the selection with your owner access code. In automatic mode, scheduled notifications use the last saved client language when the scheduled call supplies none.

## Configure the deployment wizard

The wizard is a separate Worker defined in `worker/wrangler.provisioner.jsonc`. The project maintainer needs a verified domain and a [public Cloudflare OAuth client](https://developers.cloudflare.com/fundamentals/oauth/create-an-oauth-client/) using authorization code with S256 PKCE. Register the wizard’s HTTPS `/callback` URL with Cloudflare.

Set the following Worker variables on the wizard:

| Variable | Value |
|---|---|
| `PROVISIONER_ORIGIN` | Wizard HTTPS origin, without a trailing slash |
| `CF_OAUTH_CLIENT_ID` | Public OAuth client identifier |
| `CF_OAUTH_SCOPES` | `account:read workers_scripts:write d1:write workers_kv:write` |
| `KSEF_RELEASE_URL` | Versioned GitHub release URL for `ksef-worker.json` |
| `KSEF_RELEASE_SHA256` | SHA-256 from the release checksum file |

CI checks the bundle and publishes it on a matching `v<version>` tag. The wizard and public OAuth client are pending deployment. OAuth and resource provisioning tests use mocks.

## License

Free for personal use and internal business use. See [license terms](LICENSE.md) for distribution and hosted service restrictions.
