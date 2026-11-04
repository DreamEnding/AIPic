const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { fetch: undiciFetch } = require('../backend/node_modules/undici');
const { createOpenaiAdapter } = require('../backend/providers/openai');
const { createProviderService } = require('../backend/services/provider-service');

test('OpenAI-compatible adapter preserves request and parses image results after extraction', async () => {
  let sent;
  const noop = () => {};
  const adapter = createOpenaiAdapter({
    validateEnumValue: value => value,
    GPT_IMAGE_QUALITIES: new Set(), GPT_IMAGE_STYLES: new Set(), GPT_IMAGE_BACKGROUNDS: new Set(), GPT_IMAGE_OUTPUT_FORMATS: new Set(),
    DEFAULT_GPT_IMAGE_ADVANCED_PARAMS: { quality: 'auto', style: 'auto', background: 'auto', outputFormat: 'png' },
    resolveFlyreqApiBaseUrl: () => 'https://api.openai.com/v1',
    appendProtocolApiPath: (_, base, endpoint) => base.replace(/\/v1$/, '') + endpoint,
    getImageUpstreamLogOptions: () => ({ enabled: false }),
    logImageRequestUrl: noop, logImageUpstreamRequest: noop, logImageUpstreamResponse: noop,
    fetchWithTimeout: async (url, init) => { sent = { url, init }; return Response.json({ data: [{ b64_json: 'AA==' }] }); },
  });
  const request = { mode: 'text-to-image', model: 'gpt-image-2', prompt: 'fixture', images: [], aspectRatio: '1:1' };
  const result = await adapter.requestGptImage('test-key', request, '1024x1024');
  assert.equal(result.image, 'AA==');
  assert.equal(sent.url, 'https://api.openai.com/v1/images/generations');
  assert.equal(sent.init.headers.Authorization, 'Bearer test-key');
  assert.equal(JSON.parse(sent.init.body).n, 1);
  const edit = adapter.createGptImageRequestInit('test-key', { ...request, mode: 'image-to-image', images: [{ data: 'AA==', mimeType: 'image/png' }] }, '1024x1024');
  assert.equal(edit.body.get('image[]').size, 1);
});

test('OpenAI adapter sends multipart image edits and JSON generations through undici.fetch', { timeout: 10000 }, async t => {
  let sent;
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    sent = { url: request.url, headers: request.headers, body: Buffer.concat(chunks) };
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ data: [{ b64_json: 'AA==' }] }));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const noop = () => {};
  const adapter = createOpenaiAdapter({
    validateEnumValue: value => value,
    GPT_IMAGE_QUALITIES: new Set(), GPT_IMAGE_STYLES: new Set(), GPT_IMAGE_BACKGROUNDS: new Set(), GPT_IMAGE_OUTPUT_FORMATS: new Set(),
    DEFAULT_GPT_IMAGE_ADVANCED_PARAMS: { quality: 'auto', style: 'auto', background: 'auto', outputFormat: 'png' },
    resolveFlyreqApiBaseUrl: () => `http://127.0.0.1:${server.address().port}`,
    appendProtocolApiPath: (_, base, endpoint) => base + endpoint,
    getImageUpstreamLogOptions: () => ({ enabled: false }),
    logImageRequestUrl: noop, logImageUpstreamRequest: noop, logImageUpstreamResponse: noop,
    fetchWithTimeout: undiciFetch,
  });
  const imageBytes = [Buffer.from([0, 255, 128, 13, 10]), Buffer.from([137, 80, 78, 71, 0])];
  const maskBytes = Buffer.from([0, 128, 255]);
  const request = {
    mode: 'image-to-image', model: 'gpt-image-2', prompt: '编辑图片', aspectRatio: '1:1',
    images: imageBytes.map((bytes, index) => ({ data: bytes.toString('base64'), mimeType: index === 0 ? 'image/png' : 'image/jpeg' })),
    mask: { data: maskBytes.toString('base64'), mimeType: 'image/png' },
    gptImageQuality: 'high', gptImageStyle: 'natural', gptImageBackground: 'transparent', gptImageOutputFormat: 'webp',
    gptImageOutputCompression: 75, gptImageModeration: 'low', responseFormat: 'b64_json', streamPartialImages: 2,
  };
  for (const stream of [false, true]) {
    assert.equal((await adapter.requestGptImage('test-key', request, '1024x1024', { stream })).image, 'AA==');
    assert.equal(sent.url, '/v1/images/edits');
    assert.equal(sent.headers.authorization, 'Bearer test-key');
    assert.match(sent.headers['content-type'], /^multipart\/form-data; boundary=.+/);
    const form = await new Response(sent.body, { headers: { 'content-type': sent.headers['content-type'] } }).formData();
    assert.deepEqual(Object.fromEntries([...form].filter(([, value]) => typeof value === 'string')), {
      model: 'gpt-image-2', prompt: '编辑图片', n: '1', quality: 'high', style: 'natural', background: 'transparent',
      output_format: 'webp', size: '1024x1024', aspect_ratio: '1:1', output_compression: '75', moderation: 'low', response_format: 'b64_json',
      ...(stream ? { stream: 'true', partial_images: '2' } : {}),
    });
    const images = form.getAll('image[]');
    assert.equal(images.length, 2);
    for (const [index, image] of images.entries()) {
      assert.equal(image.name, `input-${index + 1}.${index === 0 ? 'png' : 'jpeg'}`);
      assert.equal(image.type, request.images[index].mimeType);
      assert.deepEqual(Buffer.from(await image.arrayBuffer()), imageBytes[index]);
    }
    const mask = form.get('mask');
    assert.equal(mask.name, 'mask.png');
    assert.equal(mask.type, 'image/png');
    assert.deepEqual(Buffer.from(await mask.arrayBuffer()), maskBytes);
    assert.equal(sent.headers.accept, stream ? 'text/event-stream' : '*/*');
    assert.equal(sent.headers['cache-control'], stream ? 'no-cache' : undefined);
  }
  assert.equal((await adapter.requestGptImage('test-key', { ...request, mode: 'text-to-image', images: [] }, '1024x1024', { stream: true })).image, 'AA==');
  assert.equal(sent.url, '/v1/images/generations');
  assert.equal(sent.headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(sent.body.toString()), {
    model: 'gpt-image-2', prompt: '编辑图片', n: 1, quality: 'high', style: 'natural', background: 'transparent',
    output_format: 'webp', size: '1024x1024', aspect_ratio: '1:1', output_compression: 75, moderation: 'low', response_format: 'b64_json',
    stream: true, partial_images: 2,
  });
});

test('provider service dispatches OpenAI, Grok/custom compatibility, xAI and Gemini through adapters', async () => {
  const generate = createProviderService({
    requestGptImage: async () => ({ provider: 'openai' }),
    requestXaiImagineImage: async () => ({ provider: 'xai' }),
    generateFlyreqGeminiImage: async () => 'google-image',
    resolveGptImageRequestSize: () => '1024x1024',
    resolveAndLogOutboundBaseUrl: () => ({ baseUrl: 'https://api.openai.com/v1' }),
    resolveFlyreqApiBaseUrl: () => 'https://api.openai.com/v1',
  });
  assert.equal((await generate('key', { protocol: 'openai', images: [] })).provider, 'openai');
  assert.equal((await generate('key', { protocol: 'openai', model: 'grok-imagine-image', images: [] })).provider, 'openai');
  assert.equal((await generate('key', { protocol: 'openai', imageApiFlavor: 'xai-imagine', images: [] })).provider, 'xai');
  assert.equal((await generate('key', { protocol: 'google', images: [] })).image, 'google-image');
  await assert.rejects(() => generate('key', { imageApiFlavor: 'xai-imagine', images: [{}, {}] }), /参考图/);
});
