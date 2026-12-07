import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {createClient} from '@supabase/supabase-js';
import {sourceBytes} from './featured-image-source.mjs';
import recovery from './featured-media-recovery.json' with {type:'json'};

const bucketName = 'featured-media';
let db, bucketReady;
function database() {
  db ??= createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY,{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
  });
  return db;
}
function files() { return database().storage.from(bucketName); }
async function ensureBucket() {
  bucketReady ??= (async()=>{
    const storage=database().storage;
    let {data}=await storage.getBucket(bucketName);
    if (!data) {
      await storage.createBucket(bucketName,{public:false});
      ({data}=await storage.getBucket(bucketName));
    }
    if (!data || data.public) throw Error('Private media bucket unavailable');
  })().catch(e=>{bucketReady=null;throw e;});
  await bucketReady;
}
function visible() {
  return database().from('featured_media')
    .select('name,version,ready,retry_at,articles!inner(image,published_at,deleted_at)')
    .is('articles.deleted_at',null).lte('articles.published_at',new Date().toISOString()).neq('articles.image','');
}
async function lookup(name) {
  const {data,error}=await visible().eq('name',name).maybeSingle();
  if(error) throw Error('Media lookup failed');
  return data;
}
function directory(row) {
  return createHash('sha256').update(row.version+'\n'+row.articles.image).digest('hex');
}
async function download(path) {
  const {data,error}=await files().download(path);
  if(error) {
    if (String(error.statusCode)==='404' || /not found|does not exist/i.test(error.message)) return null;
    throw Error('Media read failed');
  }
  return Buffer.from(await data.arrayBuffer());
}
async function put(path,bytes,contentType) {
  const {error}=await files().upload(path,bytes,{contentType,upsert:false});
  if (error && !/already exists|duplicate/i.test(error.message) && String(error.statusCode)!=='409')
    throw Error('Media upload failed');
}
export async function convert(input,width) {
  const image=sharp(input,{limitInputPixels:40_000_000,failOn:'error'});
  const info=await image.metadata();
  if (!['jpeg','png','webp','gif','avif','heif','tiff'].includes(info.format)) throw Error('Unsupported image content');
  if(!width && info.format==='webp') return input;
  image.rotate();
  if(width) image.resize({width,withoutEnlargement:true});
  return image.webp({quality:85,effort:3}).toBuffer();
}

const active = new Map();
async function persist(row) {
  const dir=directory(row);
  await ensureBucket();
  let webp=await download(dir+'/full.webp');
  if(!webp) {
    let source=await download(dir+'/original');
    if(!source) {
      // Use the audited original for initial migration when the host refuses Render.
      // A later editorial replacement, including one at the same URL, gets a new version.
      const archived=row.version==='00000000-0000-0000-0000-000000000000' && recovery[row.articles.image];
      source=typeof archived==='string' ? Buffer.from(archived,'base64') : await sourceBytes(row.articles.image);
      webp=await convert(source);
      await put(dir+'/original',source,'application/octet-stream');
    } else webp=await convert(source);
    await put(dir+'/full.webp',webp,'image/webp');
  }
  const {error}=await database().from('featured_media').update({ready:true,retry_at:'-infinity'})
    .eq('name',row.name).eq('version',row.version);
  if(error) throw Error('Media state update failed');
}
async function prepare(row) {
  const key=row.name+':'+row.version;
  if(active.has(key)) return active.get(key);
  if(active.size>=2) throw Error('Media preparation busy');
  const task=persist(row).catch(async error=>{
    await database().from('featured_media').update({retry_at:new Date(Date.now()+3600000).toISOString()})
      .eq('name',row.name).eq('version',row.version).eq('ready',false);
    throw error;
  }).finally(()=>active.delete(key));
  active.set(key,task);
  await task;
}
export async function warmPublishedImage() {
  const {data,error}=await visible().eq('ready',false).lte('retry_at',new Date().toISOString())
    .order('articles(published_at)',{ascending:false}).limit(1).maybeSingle();
  if(error) throw Error('Media queue unavailable');
  if(data) await prepare(data);
}
export function startMediaWorker() {
  if(globalThis.mshraqMediaWorker) return;
  let running=false;
  globalThis.mshraqMediaWorker=setInterval(async()=>{
    if(running) return;
    running=true;
    try {await warmPublishedImage();} catch { /* The next tick retries eligible images. */ }
    finally {running=false;}
  },15000);
  globalThis.mshraqMediaWorker.unref();
}
export async function imageResponse(request,name,width=0) {
  const headers={'Cache-Control':'private, no-cache, must-revalidate','Content-Type':'image/webp','X-Content-Type-Options':'nosniff'};
  const failure=status=>new Response(null,{status,headers:{'Cache-Control':'no-store',...(status===503?{'Retry-After':'5'}:{})}});
  if(!/^[a-z0-9-]{1,250}$/.test(name) || ![0,640].includes(width)) return failure(404);
  try {
    const row=await lookup(name);
    if(!row) return failure(404);
    const dir=directory(row);
    const etag='"'+dir+'-'+width+'"';
    headers.ETag=etag;
    if(row.ready && request.headers.get('if-none-match')===etag) return new Response(null,{status:304,headers});
    if(!row.ready) {
      if(Date.parse(row.retry_at)>Date.now()) return failure(503);
      await prepare(row);
    }
    let bytes=await download(dir+(width?'/640.webp':'/full.webp'));
    if(width && !bytes) {
      const full=await download(dir+'/full.webp');
      if(!full) return failure(503);
      bytes=await convert(full,width);
      await put(dir+'/640.webp',bytes,'image/webp');
    }
    if(!bytes) return failure(503);
    const current=await lookup(name);
    if(!current) return failure(404);
    if(directory(current)!==dir) return failure(503);
    headers['Content-Length']=String(bytes.length);
    return new Response(request.method==='HEAD'?null:new Uint8Array(bytes),{headers});
  } catch { return failure(503); }
}
