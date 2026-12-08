import {createCipheriv, createDecipheriv, randomBytes, randomUUID} from 'node:crypto';

export const origin = 'https://mshraq.com';
export const callback = origin + '/admin/search-console/callback';
export const scope = 'https://www.googleapis.com/auth/webmasters.readonly';
export const pacific = 'America/Los_Angeles';
export const properties = ['sc-domain:mshraq.com', origin + '/'];
export const dimensions = ['page','query','country','device','searchAppearance'];
const googleBase = 'https://www.googleapis.com/webmasters/v3/sites';
const singleton = '/rest/v1/search_analytics_settings?id=eq.true';

export function dayAt(timezone, date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
}
export function shift(day, offset) {
  const time = Date.parse(day + 'T00:00:00Z') + offset * 86400000;
  return new Date(time).toISOString().slice(0,10);
}
function encryptionKey() {
  const key = Buffer.from(process.env.SEARCH_ANALYTICS_ENCRYPTION_KEY || '', 'base64');
  if (key.length !== 32) throw new Error('Encryption key unavailable');
  return key;
}
export function seal(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),ciphertext]).toString('base64url');
}
export function unseal(value) {
  const data = Buffer.from(value, 'base64url');
  const cipher = createDecipheriv('aes-256-gcm', encryptionKey(), data.subarray(0,12));
  cipher.setAuthTag(data.subarray(12,28));
  return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString('utf8'));
}
async function db(suffix, options = {}) {
  const key = process.env.SUPABASE_SECRET_KEY;
  const headers = {apikey:key,'Content-Type':'application/json',Prefer:'return=representation'};
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;
  const response = await fetch(new URL(singleton + suffix, process.env.SUPABASE_URL), {
    ...options, headers, cache:'no-store', signal:AbortSignal.timeout(6000)
  });
  if (!response.ok) throw new Error('Analytics storage unavailable');
  return (await response.json())[0];
}
export async function settings(fields, revision) {
  const row = await db('&select=' + fields + (revision ? '&revision=eq.'+encodeURIComponent(revision) : ''));
  if (!row) throw new Error('Settings unavailable');
  return row;
}
export async function update(revision, patch) {
  const row = await db('&select=revision&revision=eq.' + encodeURIComponent(revision), {
    method:'PATCH',body:JSON.stringify({...patch,revision:randomUUID()})
  });
  if (!row) throw new Error('Settings changed');
  return row.revision;
}
async function google(url, options) {
  const response = await fetch(url, {...options,cache:'no-store',signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw new Error('Google request failed');
  return response.json();
}
export function token(params) {
  return google('https://oauth2.googleapis.com/token', {method:'POST',body:new URLSearchParams({
    client_id:process.env.GSC_CLIENT_ID,client_secret:process.env.GSC_CLIENT_SECRET,...params
  })});
}
export async function available(access) {
  const data = await google(googleBase, {headers:{Authorization:'Bearer ' + access}});
  return (data.siteEntry || []).filter(item => properties.includes(item.siteUrl) &&
    ['siteOwner','siteFullUser','siteRestrictedUser'].includes(item.permissionLevel)).map(item => item.siteUrl);
}
function metrics(row) {
  const {clicks,impressions,ctr,position} = row;
  if (![clicks,impressions].every(v=>Number.isSafeInteger(v) && v>=0) || !Number.isFinite(ctr) ||
      ctr<0 || ctr>1 || !Number.isFinite(position) || position<0) throw new Error('Invalid Google metrics');
  return {clicks,impressions,ctr,position};
}
export function allowedDetail(dim, value) {
  if (typeof value !== 'string' || !value || value.length>260) return false;
  if (dim==='query') return (process.env.GSC_PUBLIC_QUERY_ALLOWLIST || '').split('\n').some(q=>q.trim()===value);
  if (dim==='page') return /^https:\/\/mshraq\.com\/(?:news|local|politics|economy|sport|culture|entertainment|variety|travel)\/[a-zA-Z0-9-]+$/.test(value);
  return true;
}
export async function collect(access, property, selected, end = dayAt(pacific)) {
  if (!properties.includes(property)) throw new Error('Invalid property');
  const start = shift(end,-94);
  async function query(dims, dataState, aggregationType, rowLimit, filter) {
    const result = await google(googleBase + '/' + encodeURIComponent(property) + '/searchAnalytics/query', {
      method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},
      body:JSON.stringify({startDate:start,endDate:end,type:'web',dimensions:dims,dataState,aggregationType,rowLimit,
        ...(filter ? {dimensionFilterGroups:[{filters:[filter]}]} : {})})
    });
    if (aggregationType==='byProperty' && result.responseAggregationType && result.responseAggregationType!==aggregationType) throw new Error('Unexpected aggregation');
    return result.rows || [];
  }
  const final = await query(['date'],'final','byProperty',100);
  const all = await query(['date'],'all','byProperty',100);
  const daily = new Map();
  for (const [rows,is_final] of [[all,false],[final,true]]) {
    for (const row of rows) {
      const [date] = row.keys;
      if (date<start || date>end) throw new Error('Unexpected Google date');
      daily.set(date,{date,...metrics(row),is_final});
    }
  }
  const details = {};
  for (const dimension of dimensions.filter(d=>selected.includes(d))) {
    let rows;
    if (dimension==='searchAppearance') {
      rows = [];
      const appearances = await query([dimension],'final','auto',5);
      for (const item of appearances) {
        const value = item.keys[0];
        const dates = await query(['date'],'final','auto',100,{dimension,operator:'equals',expression:value});
        for (const r of dates) rows.push({...r,keys:[r.keys[0],value]});
      }
    } else {
      rows = await query(['date',dimension],'final',dimension==='page'?'auto':'byProperty',500);
    }
    const seen = new Map();
    details[dimension] = [];
    for (const row of rows) {
      const [date,value] = row.keys;
      if (!allowedDetail(dimension,value) || !daily.get(date)?.is_final || (seen.get(date)||0)>=5) continue;
      seen.set(date,(seen.get(date)||0)+1);
      details[dimension].push({date,value,...metrics(row)});
    }
  }
  return {property,generated_at:new Date().toISOString(),last_complete_date:final.map(row=>row.keys[0]).sort().at(-1) ?? null,
    daily:[...daily.values()].sort((a,b)=>a.date.localeCompare(b.date)),details};
}
export async function sync(force = false) {
  const row = await settings('revision,credential,property,details,search_enabled,lease_until,attempted_at,sync_failed');
  const now = Date.now();
  if (!row.credential || !row.property || (!force && !row.search_enabled) || Date.parse(row.lease_until)>now) return;
  const delay = row.sync_failed ? 3600000 : 21600000;
  if (!force && Date.parse(row.attempted_at)>now-delay) return;
  const revision = await update(row.revision,{attempted_at:new Date(now),lease_until:new Date(now+180000)});
  try {
    const auth = await token({grant_type:'refresh_token',refresh_token:unseal(row.credential)});
    const snapshot = await collect(auth.access_token,row.property,row.details);
    await update(revision,{snapshot,sync_failed:false,lease_until:null,...(auth.refresh_token?{credential:seal(auth.refresh_token)}:{})});
  } catch {
    await update(revision,{sync_failed:true,lease_until:null});
    throw new Error('Search sync unsuccessful');
  }
}
export function searchView(row, from, to) {
  if (!row.search_enabled || !row.property) return {status:'not_configured',daily:[]};
  const snap = row.snapshot;
  if (!snap || snap.property!==row.property) return {status:row.sync_failed?'error':'pending',daily:[]};
  const inRange = r => r.date>=from && r.date<=to;
  const byDate = new Map(snap.daily.filter(inRange).map(r=>[r.date,r]));
  const daily = [];
  for (let date=from; date<=to; date=shift(date,1)) {
    const r = byDate.get(date);
    daily.push(r ? {...r,availability:r.is_final?'final':'preliminary'} : {date,availability:'unavailable',is_final:null,clicks:null,impressions:null,ctr:null,position:null});
    if (date===to) break;
  }
  const details = {};
  for (const dim of row.details) {
    if (snap.details?.[dim]) details[dim] = snap.details[dim].filter(r=>inRange(r) && allowedDetail(dim,r.value));
  }
  return {status:row.sync_failed || Date.now()-Date.parse(snap.generated_at)>86400000?'stale':'available',
    property:row.property,search_type:'web',aggregation_type:'byProperty',timezone:pacific,source_origin:'independent_google_oauth',
    generated_at:snap.generated_at,last_complete_date:snap.last_complete_date,daily,...(Object.keys(details).length?{details}:{})};
}
