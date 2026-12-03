import {isIP} from 'node:net';
import {settings, dayAt, shift, pacific, searchView} from './search-analytics.mjs';

const allowedKeys = new Set(['from', 'to', 'timezone', 'content_types']);
const cache = new Map();
const requests = new Map();
let windowEnd = 0;

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parse(url, unified) {
  const {searchParams: params, search} = new URL(url);
  if (search.length > 512) return null;
  for (const key of params.keys()) {
    if (!allowedKeys.has(key) || params.getAll(key).length !== 1) return null;
  }
  let from = params.get('from'), to = params.get('to');
  if (!(params.get('content_types') ?? 'posts').split(',').every(type => type.trim() === 'posts')) return null;
  const timezone = params.get('timezone') ?? 'Asia/Riyadh';
  if (!/^[A-Za-z][A-Za-z0-9_+/\-]{0,79}$/.test(timezone)) return null;
  try {
    const zone = new Intl.DateTimeFormat('en', {timeZone: timezone}).resolvedOptions().timeZone;
    const implicit = unified && from === null && to === null;
    if (implicit) {
      to = dayAt(zone);
      from = shift(to,-6);
    }
    if (!validDate(from) || !validDate(to) || from > to || Date.parse(to) - Date.parse(from) > 30 * 86400000) return null;
    return {args:{first_day: from, last_day: to, zone}, implicit};
  } catch {
    return null;
  }
}

function reply(data, status = 200, headers = {}) {
  return Response.json(data, {status, headers: {'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store', ...headers}});
}

export function publicationStats(request) { return serve(request, false); }
export function unifiedStats(request) { return serve(request, true); }

async function serve(request, unified) {
  const now = Date.now();
  if (now >= windowEnd) {
    requests.clear();
    windowEnd = now + 60000;
  }
  const ip = request.headers.get('cf-connecting-ip') ?? '';
  const client = isIP(ip) ? ip : 'unknown';
  const count = requests.get(client) ?? 0;
  if (count >= 60 || (!count && requests.size >= 10000)) {
    return reply({error: 'Too many requests'}, 429, {'Retry-After': String(Math.ceil((windowEnd - now) / 1000))});
  }
  requests.set(client, count + 1);
  const parsed = parse(request.url, unified);
  if (!parsed) return reply({error: 'Invalid query parameters'}, 400);
  const {args, implicit} = parsed;
  let config;
  try {
    config = await settings('publication_enabled' + (unified ? ',revision,search_enabled' : ''));
  } catch {
    return reply({error:'Analytics settings unavailable'},503);
  }
  let search = {};
  if (unified) {
    const end = implicit ? dayAt(pacific) : args.last_day;
    try {
      const google = config.search_enabled
        ? await settings('search_enabled,property,details,sync_failed,snapshot',config.revision)
        : config;
      search = {search_console:searchView(google,implicit ? shift(end,-6) : args.first_day,end)};
    } catch {
      search = {search_console:{status:'error',daily:[]}};
    }
  }
  if (!config.publication_enabled) {
    return unified ? reply({publication_status:'disabled',...search}) : reply({error:'Publication statistics disabled'},403);
  }
  const key = JSON.stringify(args);
  const cached = cache.get(key);
  if (cached && cached.until > now) return reply({...cached.data,...search});
  try {
    const secret = process.env.SUPABASE_SECRET_KEY;
    const headers = {apikey: secret, 'Content-Type': 'application/json'};
    if (secret && !secret.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + secret;
    const res = await fetch(new URL('/rest/v1/rpc/siteops_publication_stats', process.env.SUPABASE_URL), {
      method: 'POST', headers, body: key, cache: 'no-store', signal: AbortSignal.timeout(9000)
    });
    if (!res.ok) throw new Error('RPC unavailable');
    const data = await res.json();
    if (cache.size >= 256) cache.delete(cache.keys().next().value);
    cache.set(key, {data, until: now + 300000});
    return reply({...data,...search});
  } catch {
    return reply({error: 'Publication statistics temporarily unavailable',...search}, 503);
  }
}
