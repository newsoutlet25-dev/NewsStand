import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {collect,searchView,seal,unseal,sync,dayAt,pacific,shift} from '../lib/search-analytics.mjs';
import {adminPage,adminAction,oauthCallback} from '../lib/search-admin.mjs';
import {unifiedStats,publicationStats} from '../lib/siteops.mjs';

process.env.SUPABASE_URL = 'https://database.invalid';
process.env.SUPABASE_SECRET_KEY = 'sb_secret_test';
process.env.SEARCH_ANALYTICS_ADMIN_PASSWORD = randomBytes(32).toString('base64');
process.env.SEARCH_ANALYTICS_ENCRYPTION_KEY = randomBytes(32).toString('base64');
const secret = 'fake-test-refresh-token';
const encrypted = seal(secret);
assert.equal(unseal(encrypted),secret);
assert.ok(!encrypted.includes(secret));
const property = 'sc-domain:mshraq.com';
const end = '2026-11-30';
const fixture = {keys:[end],clicks:1,impressions:8,ctr:0.125,position:3.75};
globalThis.fetch = async (url,options) => {
  assert.ok(String(url).startsWith('https://www.googleapis.com/'));
  const q = JSON.parse(options.body);
  assert.equal(q.type,'web');
  assert.equal(q.aggregationType,'byProperty');
  if (q.dimensions.includes('query')) return Response.json({rows:[{...fixture,keys:[end,'private search']}]});
  return Response.json({rows:q.dataState==='all'?[fixture,{...fixture,keys:['2026-11-29']}]:[fixture]});
};
await assert.rejects(collect('test','sc-domain:other.invalid',[]));
const snapshot = await collect('test',property,['query'],end);
let row = {publication_enabled:true,search_enabled:true,property,snapshot,details:['query'],revision:'r',credential:encrypted,sync_failed:false};
let view = searchView(row,'2026-11-28',end);
assert.deepEqual(view.daily.map(d=>d.availability),['unavailable','preliminary','final']);
assert.equal(view.daily[0].clicks,null);
assert.equal(view.daily[2].ctr,0.125);
assert.equal(view.daily[2].position,3.75);
assert.equal(view.last_complete_date,end);
assert.deepEqual(view.details.query,[]);
assert.equal(searchView({...row,sync_failed:true},end,end).status,'stale');
assert.equal(searchView({...row,snapshot:null,sync_failed:true},end,end).status,'error');
const instant = new Date('2026-12-03T00:00:00Z');
assert.equal(dayAt('Asia/Riyadh',instant),'2026-12-03');
assert.equal(dayAt(pacific,instant),'2026-12-02');

let publicationDown = false;
let tokenFails = true;
let googleCalls = 0;
globalThis.fetch = async (url,options) => {
  url=String(url);
  if (url.startsWith(process.env.SUPABASE_URL)) {
    if (url.includes('/rpc/')) {
      if (publicationDown) return Response.json({}, {status:503});
      const {first_day,last_day,zone} = JSON.parse(options.body);
      const daily=[];
      for(let d=first_day;d<=last_day;d=shift(d,1)) daily.push({date:d,published:2,content_type:'posts'});
      return Response.json({daily,timezone:zone,total_published:20,schema_version:'1.0',generated_at:new Date().toISOString()});
    }
    if (options.method==='PATCH') Object.assign(row,JSON.parse(options.body));
    return Response.json([row]);
  }
  googleCalls++;
  if (url.includes('oauth2.googleapis.com') && !tokenFails) return Response.json({access_token:'fake-test-token'});
  return Response.json({}, {status:tokenFails?401:503});
};
const req = (suffix='')=>new Request('https://mshraq.com/publication-stats.json'+suffix);
let res = await unifiedStats(req());
let data = await res.json();
assert.equal(data.daily.length,7);
assert.equal(data.search_console.daily.length,7);
assert.equal(data.search_console.timezone,pacific);
assert.ok(!JSON.stringify(data).includes(encrypted));
assert.equal((await unifiedStats(req('?from=2026-11-30'))).status,400);
assert.equal((await publicationStats(req())).status,400);
assert.equal(googleCalls,0);
row.search_enabled=false;
assert.deepEqual((await (await unifiedStats(req())).json()).search_console,{status:'not_configured',daily:[]});
row.search_enabled=true;
publicationDown=true;
res = await unifiedStats(req('?from=2026-11-30&to=2026-11-30'));
assert.equal(res.status,503);
assert.equal((await res.json()).search_console.status,'available');
for (tokenFails of [true,false]) {
  await assert.rejects(sync(true));
  assert.equal(row.snapshot,snapshot);
  assert.equal(row.sync_failed,true);
}
assert.equal((await adminPage(req())).status,401);
const auth = 'Basic '+Buffer.from('admin:'+process.env.SEARCH_ANALYTICS_ADMIN_PASSWORD).toString('base64');
assert.equal((await adminAction(new Request(req().url,{method:'POST',headers:{authorization:auth,origin:'https://other.invalid'}}))).status,403);
assert.equal((await oauthCallback(new Request(req().url,{headers:{authorization:auth}}))).status,400);
console.log('Unified and legacy contracts, OAuth failures, privacy controls, Pacific dates, snapshots and metrics passed.');
