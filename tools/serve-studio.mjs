// Local MCP development server. Use the installed Wrangler CLI, a disposable
// config with no production routes and isolated simulator state. No deploy.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const port = Number(process.argv[2] || 18397);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw Error('Choose a local port from 1024 to 65535.');
const local = join(root, 'node_modules/.bin/wrangler');
const bin = process.env.LUKIS_WRANGLER || (existsSync(local) ? local : 'wrangler');
const config = JSON.parse(readFileSync(join(root, 'wrangler.jsonc'), 'utf8'));
delete config.routes;
config.assets.directory = join(root, 'dist/public');
config.main = join(root, config.main);
if (!existsSync(join(config.assets.directory, 'editor.html')))
  throw Error('Build the editor and run python3 site/publish.py first.');
const check = createServer();
await new Promise((resolve, reject) =>
  check.once('error', reject).listen(port, '127.0.0.1', () => check.close(resolve)),
);
const scratch = mkdtempSync(join(tmpdir(), 'lukis-local-'));
const file = join(scratch, 'wrangler.jsonc');
writeFileSync(file, JSON.stringify(config));
try {
  const child = spawn(
    bin,
    [
      'dev',
      '--config',
      file,
      '--local',
      '--ip',
      '127.0.0.1',
      '--port',
      String(port),
      '--inspector-port',
      '0',
      '--persist-to',
      join(scratch, 'cache'),
      '--show-interactive-dev-session',
      'false',
    ],
    {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false' },
    },
  );
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.once(signal, () => child.kill('SIGTERM'));
  console.log('Open http://127.0.0.1:' + port + '/editor#connect when ready.');
  console.log('MCP endpoint http://127.0.0.1:' + port + '/mcp');
  process.exitCode = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 0));
  });
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
