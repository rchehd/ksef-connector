import { copyFileSync, cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';

const source = new URL('../../plugins/ksef-cloud/plugin.json', import.meta.url);
const target = fileURLToPath(new URL('../plugin-dist/ksef-cloud', import.meta.url));
const mcpSchema = 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json';
const mockEndpoint = 'http://127.0.0.1:42178/mcp';

function endpoint(value) {
  const url = new URL(value);
  const tlsOrLoopback = url.protocol === 'https:' ||
    (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  if (!tlsOrLoopback || url.username || url.password || url.search || url.hash || url.pathname !== '/mcp') {
    throw new Error('Use an HTTPS Worker /mcp URL or a loopback mock /mcp URL, without credentials or URL parameters.');
  }
  return url.href;
}

function json(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function lint(directory) {
  const entries = readdirSync(directory, { withFileTypes: true });
  const files = entries.filter(entry => entry.isFile()).map(entry => entry.name).sort().join();
  const others = entries.filter(entry => !entry.isFile());
  if (files !== 'mcp.json,plugin.json' || others.some(entry => !entry.isDirectory() || entry.name !== 'assets')) {
    throw new Error('The KSeF plugin bundle must have regular plugin.json and mcp.json files and an optional assets folder.');
  }
  const ajv = new Ajv2020({ allErrors: true });
  const manifest = json(resolve(directory, 'plugin.json'));
  const config = json(resolve(directory, 'mcp.json'));
  for (const [file, value] of [['plugin', manifest], ['mcp', config]]) {
    const schema = json(new URL(`./schemas/${file}.schema.json`, import.meta.url));
    if (!ajv.validate(schema, value)) {
      throw new Error(`${file}.json violates Agent Plugins 1.0.0: ${ajv.errorsText(ajv.errors)}`);
    }
  }
  if (manifest.name !== 'ksef-cloud' || manifest.version !== json(new URL('../package.json', import.meta.url)).version ||
      !manifest.description?.trim() || !manifest.extensions?.['com.openai']?.interface?.displayName?.trim()) {
    throw new Error('The manifest must identify KSeF Cloud and use the same version as the Worker.');
  }
  if (Object.keys(config.mcpServers).length !== 1 || config.mcpServers.ksef?.type !== 'streamable-http') {
    throw new Error('The package must contain exactly one KSeF Streamable HTTP server.');
  }
  if (config.mcpServers.ksef.headers !== undefined) {
    throw new Error('The portable package uses MCP OAuth discovery. Keep credentials and headers out of mcp.json.');
  }
  endpoint(config.mcpServers.ksef.url);
  console.log(`KSeF plugin package passed Agent Plugins 1.0.0 and endpoint checks in ${directory}`);
}

function exists(path) {
  try { return statSync(path).isFile(); } catch { return false; }
}

// The published package: Agent Plugins manifest for Codex, .claude-plugin and .mcp.json for Claude.
function lintSource() {
  const root = fileURLToPath(new URL('../../plugins/ksef-cloud', import.meta.url));
  const agent = json(resolve(root, 'plugin.json'));
  const claude = json(resolve(root, '.claude-plugin/plugin.json'));
  const servers = json(resolve(root, '.mcp.json')).mcpServers ?? {};
  const version = json(new URL('../package.json', import.meta.url)).version;
  if (agent.name !== claude.name || agent.description !== claude.description ||
      agent.version !== version || claude.version !== version) {
    throw new Error('Both plugin manifests must share the name, description and Worker version.');
  }
  const { ksef, 'ksef-setup': setup, ...others } = servers;
  if (claude.userConfig?.worker_url?.required !== true || Object.keys(others).length ||
      ksef?.type !== 'http' || ksef.url !== '${user_config.worker_url}' || ksef.headers !== undefined) {
    throw new Error('.mcp.json must define the ksef HTTP server at the required worker_url option and the ksef-setup server.');
  }
  const codex = json(resolve(root, 'mcp.json'));
  const ajv = new Ajv2020({ allErrors: true });
  if (!ajv.validate(json(new URL('./schemas/mcp.schema.json', import.meta.url)), codex)) {
    throw new Error(`mcp.json violates Agent Plugins 1.0.0: ${ajv.errorsText(ajv.errors)}`);
  }
  const { 'ksef-setup': codexSetup, ...codexOthers } = codex.mcpServers ?? {};
  if (setup?.type !== 'http' || setup.headers !== undefined || codexSetup?.type !== 'streamable-http' ||
      codexSetup.headers !== undefined || Object.keys(codexOthers).length || endpoint(setup.url) !== endpoint(codexSetup.url)) {
    throw new Error('Both MCP configs must point ksef-setup at the same deployment wizard /mcp URL, without headers.');
  }
  if (!exists(resolve(root, 'skills/connect-worker/SKILL.md'))) {
    throw new Error('The package needs the connect-worker skill that adds each user\'s own Worker.');
  }
  const { logo, logoDark, composerIcon } = agent.extensions?.['com.openai']?.interface ?? {};
  const icons = [claude.icon, logo, logoDark, composerIcon];
  if (icons.some(icon => typeof icon !== 'string' || !icon.startsWith('./assets/') || !exists(resolve(root, icon)))) {
    throw new Error('Set the Claude icon and the Codex logo, logoDark and composerIcon to files in ./assets/.');
  }
  console.log(`KSeF plugin source ${version} passed the Claude and Codex package checks in ${root}`);
}

try {
  const [action, input, ...unexpected] = process.argv.slice(2);
  if (unexpected.length) throw new Error('Supply only a Worker URL for build, or a bundle path for lint.');
  if (action === 'build') {
    const url = endpoint(input ?? mockEndpoint);
    mkdirSync(target, { recursive: true });
    copyFileSync(source, resolve(target, 'plugin.json'));
    cpSync(new URL('assets', source), resolve(target, 'assets'), { recursive: true });
    writeFileSync(resolve(target, 'mcp.json'), JSON.stringify({
      $schema: mcpSchema,
      mcpServers: { ksef: { type: 'streamable-http', url } },
    }, null, 2) + '\n');
    lint(target);
  } else if (action === 'lint') {
    lint(input ? resolve(input) : target);
  } else if (action === 'source' && !input) {
    lintSource();
  } else {
    throw new Error('Use build [MCP URL], lint [package directory] or source.');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
