# KSeF Connector

Read-only MCP for Poland’s KSeF 2.0. Payment marks are the only data it writes, and they stay in the Worker's D1. Each user deploys the TypeScript Worker in their own Cloudflare account. The Sunpeak widgets handle token or certificate setup, invoice previews, and notification history.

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

## Install the plugin

The plugin is published in the [Keledones Accounting](https://github.com/rchehd/keledones-accounting) marketplace. Deploy a Worker first (see [Connect a Worker](#connect-a-worker)) and keep its MCP address.

In Claude Code, add the marketplace and install the plugin. Claude Code asks for the Worker MCP address (`worker_url`) and connects the `ksef` server to it. You can change the address later in `/config`.

```
/plugin marketplace add rchehd/keledones-accounting
/plugin install ksef-cloud@keledones-accounting
```

Both packages also connect `ksef-setup`, the setup widget at the fixed wizard address. Codex does not support a per-user address in plugin MCP config, so the plugin brings the `connect-worker` skill instead. Install the plugin from `/plugins`, then add the Worker and sign in:

```sh
codex plugin marketplace add rchehd/keledones-accounting
codex mcp add ksef --url https://your-worker.example/mcp
codex mcp login ksef
```

The published package lives in `plugins/ksef-cloud/`. Check it with `npm --prefix worker run lint:plugin-source` and `claude plugin validate --strict plugins/ksef-cloud`.

## Build a Codex plugin for one Worker

```sh
npm --prefix worker run build:plugin
npm --prefix worker run lint:plugin
```

The package is in `worker/plugin-dist/ksef-cloud/`, with the Worker address fixed in its `mcp.json`. The default endpoint is the loopback mock. For a deployed Worker, pass its HTTPS endpoint with `npm --prefix worker run build:plugin -- https://your-worker.example/mcp`. The linter checks the generated files against the [Agent Plugins schemas](https://agent-plugins.org/schemas) and enforces the KSeF endpoint rules.

## Release

The Worker and the plugin have separate versions and tags.

- **Worker:** bump the version in `worker/package.json`, then push a `worker-v<version>` tag. CI checks the Worker, publishes the bundle as a GitHub release, uploads it to the `ksef-releases` KV namespace in the publisher's Cloudflare account and redeploys the deployment wizard pinned to it.
- **Plugin:** bump the version in `plugins/ksef-cloud/plugin.json` and `plugins/ksef-cloud/.claude-plugin/plugin.json`, then push a `v<version>` tag. CI checks the plugin package, publishes release notes and opens a pull request in the marketplace that copies `plugins/ksef-cloud` into it and updates both catalogs. Merging that pull request publishes the marketplace release `ksef-cloud-v<version>`.

The marketplace pull request needs the `MARKETPLACE_TOKEN` repository secret: a fine-grained token for `rchehd/keledones-accounting` with read and write access to contents and pull requests.

## Connect a Worker

In Claude Code and Codex, the plugin's `connect-worker` skill can register the Worker for you once you give it the MCP address.

In Claude or ChatGPT with the plugin installed, connect **KSeF Connector setup** among the plugin's connectors and ask to connect KSeF. The setup widget opens in the chat and does what the wizard page below does: it links to Cloudflare sign-up and the token form, deploys with the pasted token, and shows the MCP address and owner access code with copy buttons. The widget sends the token straight to the wizard, never through the chat.

Without the plugin, open the deployment wizard and follow its link to create a Cloudflare API token with the permissions filled in. Limit the token to one account, paste it into the wizard, and delete it in Cloudflare after deployment. The wizard uses the token once and does not store it. It creates the Worker, D1 and KV in that account. Save the MCP address and owner access code shown after deployment. Add the address in Codex or Claude, approve access on the Worker’s sign-in page, then open the **KSeF Connector settings** widget in the chat to save a KSeF token or certificate. [Codex](https://developers.openai.com/plugins/deploy/connect-chatgpt) · [Claude](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)

In the **KSeF Connector settings** widget (plugin settings in the chat, not settings in the KSeF system), keep **Automatic** to follow the client language or choose English, Polish, Ukrainian or Russian. Save the selection with your owner access code. In automatic mode, scheduled notifications use the last saved client language when the scheduled call supplies none.

## Configure the deployment wizard

The wizard is a separate Worker defined in `worker/wrangler.provisioner.jsonc`, served on `workers.dev`. It needs no domain or OAuth client because each user pastes their own API token. The wizard reads the Worker release from its `RELEASES` KV binding (the `ksef-releases` namespace), not from GitHub. CI uploads each `worker-v<version>` release there and deploys the wizard pinned to its key and SHA-256. To redeploy it alone with the newest Worker release, run the **KSeF Worker** workflow manually on `main`.

CI needs two repository secrets: `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`, a token from the **Edit Cloudflare Workers** template limited to your account. To deploy by hand instead:

```bash
cd worker && npx wrangler kv key put worker-v<version>/ksef-worker.json --path ksef-worker.json --namespace-id <ksef-releases id> --remote
npx wrangler deploy --config wrangler.provisioner.jsonc \
  --var KSEF_RELEASE_KEY:worker-v<version>/ksef-worker.json \
  --var KSEF_RELEASE_SHA256:<sha256 from ksef-worker.json.sha256>
```

Set the `RELEASES` binding `id` in `wrangler.provisioner.jsonc` to the namespace id first. CI checks the bundle and publishes it on a matching `worker-v<version>` tag. Resource provisioning tests use mocks.


### Stored data

The Worker stores KSeF credentials and cached invoice XML in D1 encrypted with AES-256-GCM; the invoice key is derived from `CREDENTIAL_KEY`. It keeps up to 2000 recently used invoices per NIP and environment, and disconnecting the credential deletes them. NIP, KSeF numbers and dates stay readable because queries need them. Payment marks are stored per NIP and environment with an encrypted optional note and survive disconnecting the credential.

### Update a Worker

Every Worker deployed by the wizard knows the wizard address (`KSEF_WIZARD_URL`). When the wizard's `/api/release` reports a newer version, the settings widget shows "Version X is available" with an **Update** button. It opens the wizard's `/update?worker=<address>` page, where the user pastes a Cloudflare API token. The wizard applies pending D1 migrations and uploads the new release to the same Worker, keeping its address, D1 and KV data and the `OWNER_KEY` and `CREDENTIAL_KEY` secrets.

### License keys

The first deploy starts a 30-day trial for the Cloudflare account; the setup widget and wizard page have an optional **License key** field for a paid key. Each Worker checks its key once a day through the wizard (`/api/license`), which sends only the key and the Cloudflare account ID; a Worker without its own key is checked by account ID alone. Release builds pin the wizard address from the repository variable `KSEF_WIZARD_URL` (an https origin such as `https://ksef-deployment-wizard.<subdomain>.workers.dev`), so changing a Worker's `KSEF_WIZARD_URL` setting in Cloudflare does not redirect license checks; a new address reaches Workers with their next update. Without the wizard address or account ID, a Worker refuses KSeF calls. License results are signed by the license service with Ed25519 and verified with the public key pinned in release builds from the repository variable `KSEF_LICENSE_PUBLIC_KEY`; unsigned or altered answers are ignored, a Worker that cannot verify any answer for 3 days after its first attempt refuses KSeF calls, and replacing the key pair needs a new Worker release. After a license ends there are 7 days of grace with a warning, then KSeF calls stop while settings stay available. Enter a new key in the **License** section of the settings widget, or on the update page. The wizard needs the `keledones-license` Worker deployed in the same Cloudflare account (the `LICENSES` service binding); set the optional repository variable `KSEF_LICENSE_EMAIL` to show a **Request a license** button in the settings widget.

## License

Free for personal, noncommercial use. Use by or for a business or other organization needs a paid commercial license. See the [license terms](LICENSE.md).
