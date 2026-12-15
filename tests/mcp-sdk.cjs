// Optional smoke test using @modelcontextprotocol/sdk 1.32.2.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');

(async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'lukis-sdk-'));
  const client = new Client({ name: 'lukis-smoke', version: '1.0.0' });
  const run = async (name, args) => {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(result.isError, false, result.content[0].text);
    return result;
  };
  try {
    const command = path.resolve('target/release/lukis' + (process.platform === 'win32' ? '.exe' : ''));
    await client.connect(new StdioClientTransport({ command, args: ['mcp', '--workspace', workspace] }));
    const list = await client.listTools();
    assert.equal(list.tools.length, 4);
    const design = 'K17-ms-story';
    const source = 'sample';
    const changes = { price_myr: '10.90', layer: 'title', y: 234 };
    const before = await run('lukis_inspect', { source, design });
    assert.equal(before.structuredContent.linked.price_myr, '12.90');
    const preview = await run('lukis_preview', { source, design, changes });
    assert.equal(preview.structuredContent.changed.length, 6);
    assert.equal(preview.content[1].type, 'image');
    assert.deepEqual(fs.readdirSync(workspace), []);
    const output = 'K17-review.lukis';
    const saved = await run('lukis_save_copy', { source, design, changes, output });
    assert.deepEqual(saved.structuredContent.changed, preview.structuredContent.changed);
    const opened = await run('lukis_inspect', { source: output });
    assert.equal(opened.structuredContent.layers.find((l) => l.id === 'title').y, 234);
    await run('lukis_export', { source: output, output: 'story.png' });
    const png = fs.readFileSync(path.join(workspace, 'story.png'));
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1920);
    console.log(JSON.stringify({
      server: client.getServerVersion(),
      tools: list.tools.map((x) => x.name),
      changed: saved.structuredContent.changed.length,
      unchanged: saved.structuredContent.unchanged,
      previewBytes: Buffer.from(preview.content[1].data, 'base64').length,
      reopened: opened.structuredContent.design,
      export: [png.readUInt32BE(16), png.readUInt32BE(20)]
    }));
  } finally {
    await client.close();
    fs.rmSync(workspace, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
