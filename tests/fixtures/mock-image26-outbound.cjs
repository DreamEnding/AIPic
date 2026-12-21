const assert = require('node:assert/strict');
const outbound = require('../../backend/security/outbound-url');
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><path fill="red" d="M0 0h32v32H0z"/></svg>');
const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/7sAAAAASUVORK5CYII=', 'base64');

outbound.safeFetch = async (url, init) => {
  assert.equal(new URL(url).hostname, 'www.chream.me');
  let format;
  if (typeof init.body === 'string') {
    const body = JSON.parse(init.body);
    format = body.output_format;
    assert.equal(body.complexity, 'medium');
    assert.equal(body.quality, 'max');
    assert.equal(body.stream, undefined);
    assert.equal(body.partial_images, undefined);
    assert.equal(body.output_compression, undefined);
    if (format === 'svg') assert.deepEqual(body.svg, { model: 'svg-writer' });
    if (format === 'gif') {
      assert.equal(body.frame_count, 12);
      assert.equal(body.frame_duration_ms, 150);
      assert.equal(body.size, '512x512');
    }
  } else {
    assert.ok(new URL(url).pathname.endsWith('/images/edits'));
    assert.equal(init.body.get('mask'), null);
    assert.equal(init.body.get('markup').type, 'image/png');
    assert.equal(init.body.get('complexity'), init.body.get('model').startsWith('gpt-image-2.5-') ? null : 'medium');
    assert.equal(init.body.getAll('image[]').length, 1);
    format = 'png';
  }
  return Response.json({ data: [{ b64_json: (format === 'svg' ? svg : format === 'gif' ? gif : png).toString('base64') }] });
};
module.exports = { svg, gif, png };
