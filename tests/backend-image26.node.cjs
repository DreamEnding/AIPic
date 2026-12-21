const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtemp, rm } = require('node:fs/promises');
const { once } = require('node:events');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const Database = require('../backend/node_modules/better-sqlite3');
const { svg, gif, png } = require('./fixtures/mock-image26-outbound.cjs');

test('GPT Image 2.6 task queue validates features and preserves SVG/GIF and markup through HTTP', { timeout: 30000 }, async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'aipic-image26-'));
  const listener = net.createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const child = spawn(process.execPath, ['--require', path.join(__dirname, 'fixtures/mock-image26-outbound.cjs'), 'backend/server.js'], {
    env: { ...process.env, PORT: String(port), AIPIC_HOST: '127.0.0.1', AIPIC_ACCESS_TOKEN: 'image26-test', FLYREQ_TASK_DB: path.join(directory, 'tasks.sqlite'), FLYREQ_IMAGE_DIR: path.join(directory, 'images'), FLYREQ_VIDEO_DIR: path.join(directory, 'videos'), FLYREQ_FILE_LOG_ENABLED: 'false', FLYREQ_IMAGE_UPSTREAM_LOG_ENABLED: 'false', AIPIC_ENFORCE_IMAGE_LAYOUT: 'true' },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let logs = '';
  child.stdout.on('data', chunk => { logs += chunk; });
  child.stderr.on('data', chunk => { logs += chunk; });
  const headers = { 'x-aipic-access-token': 'image26-test', 'content-type': 'application/json' };
  const request = (route, init = {}) => fetch(`http://127.0.0.1:${port}${route}`, { ...init, headers });
  const base = { apiKey: 'fixture-secret', baseUrl: 'https://www.chream.me', protocol: 'openai', model: 'gpt-image-2.6-flare', mode: 'text-to-image', prompt: 'fixture', parallelCount: 1, outputSize: 'auto', aspectRatio: 'auto', images: [], gptImageQuality: 'max', gptImageComplexity: 'medium' };
  try {
    let ready = false;
    for (let i = 0; i < 150; i++) {
      if (child.exitCode !== null) throw new Error(logs);
      try { if ((await request('/ready')).ok) { ready = true; break; } } catch { /* starting */ }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.ok(ready, logs);
    for (const [format, model] of [['svg', base.model], ['gif', base.model], ['png', base.model], ['svg', 'gpt-image-2.6'], ['gif', 'gpt-image-2.6'], ['png', 'gpt-image-2.6'], ['png', 'gpt-image-2.5-sunburst'], ['png', 'gpt-image-2.5-flare-2026-09-08']]) {
      const payload = { ...base, model, ...(model.startsWith('gpt-image-2.5-') ? { gptImageComplexity: undefined } : {}), gptImageOutputFormat: format, ...(format === 'svg' ? { gptImageSvg: { model: 'svg-writer' } } : {}), streamImages: format !== 'png', streamPartialImages: 3, ...(format !== 'png' ? { gptImageOutputCompression: 75 } : {}), ...(format === 'gif' ? { customSize: '512x512', gptImageFrameCount: 12, gptImageFrameDurationMs: 150 } : {}), ...(format === 'png' ? { mode: 'image-to-image', images: [{ data: png.toString('base64'), mimeType: 'image/png' }], markup: { data: png.toString('base64'), mimeType: 'image/png' } } : {}) };
      const submitted = await request('/api/flyreq/tasks', { method: 'POST', body: JSON.stringify(payload) });
      assert.equal(submitted.status, 202, await submitted.clone().text());
      const { taskId } = await submitted.json();
      let task;
      for (let i = 0; i < 100; i++) {
        task = await (await request(`/api/flyreq/tasks/${taskId}`)).json();
        if (task.status === 'completed' || task.status === 'failed') break;
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      assert.equal(task.status, 'completed', JSON.stringify(task));
      const image = await request(task.result.images[0].replace(/^URL:/, ''));
      assert.equal(image.status, 200);
      assert.equal(image.headers.get('content-type'), format === 'svg' ? 'image/svg+xml' : `image/${format}`);
      if (format === 'svg') assert.match(image.headers.get('content-security-policy'), /sandbox/);
      if (format !== 'png') assert.deepEqual(Buffer.from(await image.arrayBuffer()), format === 'svg' ? svg : gif);
    }
    for (const patch of [
      { gptImageComplexity: 'auto' },
      { gptImageOutputFormat: 'svg', parallelCount: 2 },
      { gptImageOutputFormat: 'svg', gptImageSvg: { model: ' ' } },
      { gptImageOutputFormat: 'gif', gptImageFrameCount: 65 },
      { gptImageOutputFormat: 'gif', gptImageFrameDurationMs: 2001 },
      { gptImageOutputFormat: 'gif', customSize: '513x512' },
      { gptImageFrameCount: 9 },
      { model: 'gpt-image-2', gptImageOutputFormat: 'gif' },
      { model: 'gpt-image-2.5-flare', gptImageOutputFormat: 'gif' },
      { model: 'gpt-image-1.5', gptImageComplexity: undefined, mode: 'image-to-image', images: [{ data: png.toString('base64'), mimeType: 'image/png' }], markup: { data: png.toString('base64'), mimeType: 'image/png' } },
      { gptImageOutputFormat: 'svg', mode: 'image-to-image', images: [{ data: png.toString('base64'), mimeType: 'image/png' }] },
      { markup: { data: 'AA==', mimeType: 'image/png' }, mask: { data: 'AA==', mimeType: 'image/png' } },
    ]) {
      const response = await request('/api/flyreq/tasks', { method: 'POST', body: JSON.stringify({ ...base, ...patch }) });
      assert.equal(response.status, 400, JSON.stringify(patch));
    }
    const db = new Database(path.join(directory, 'tasks.sqlite'));
    try {
      const snapshots = db.prepare('SELECT request_json FROM tasks').all().map(row => row.request_json);
      assert.equal(snapshots.length, 8);
      assert.ok(snapshots.every(snapshot => !snapshot.includes('fixture-secret') && !snapshot.includes(png.toString('base64'))));
    } finally { db.close(); }
  } finally {
    if (child.exitCode === null) { const exited = once(child, 'exit'); child.kill(); await exited; }
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith('aipic-image26-'));
    await rm(directory, { recursive: true, force: true });
  }
});
