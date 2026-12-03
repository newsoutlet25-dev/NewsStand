import assert from 'node:assert/strict';
import {publicationStats} from '../lib/siteops.mjs';

process.env.SUPABASE_URL = 'https://example.invalid';
process.env.SUPABASE_SECRET_KEY = 'sb_secret_test';
const request = (query, ip = '192.0.2.1') => publicationStats(new Request('https://example.invalid/?' + query, {
  headers: {'cf-connecting-ip':ip}
}));
let calls = 0;
globalThis.fetch = async (_, options) => {
  if (!options.body) return Response.json([{publication_enabled:true}]);
  calls++;
  const args = JSON.parse(options.body);
  assert.equal(args.zone, 'Asia/Riyadh');
  return Response.json({total_published: 12, daily: []});
};
for (const bad of ['', 'from=2026-02-30&to=2026-03-01', 'from=2026-12-02&to=2026-12-01',
  'from=2026-01-01&to=2026-02-01', ...['timezone=bad','content_types=news','from=2026-01-01']
    .map(param => 'from=2026-01-01&to=2026-01-01&' + param)]) {
  assert.equal((await request(bad)).status, 400);
}
const month = 'from=2026-01-01&to=2026-01-31';
assert.equal((await request(month)).status, 200);
assert.equal((await request(month + '&content_types=posts,posts')).headers.get('X-Robots-Tag'), 'noindex');
assert.equal(calls, 1);
globalThis.fetch = async (_, options) => options.body ? Response.json({}, {status: 500}) : Response.json([{publication_enabled:true}]);
assert.equal((await request('from=2026-03-01&to=2026-03-01')).status, 503);
for (let n = 0; n < 60; n++) assert.equal((await request(month, '192.0.2.2')).status, 200);
assert.equal((await request(month, '192.0.2.2')).status, 429);
console.log('SiteOps validation, cache, database failure and rate limit passed.');
