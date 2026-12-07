import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {convert,imageResponse} from '../lib/featured-media.mjs';

// Supply a local PGlite module path to run against a disposable PostgreSQL instance.
const {PGlite} = await import(process.argv[2]?pathToFileURL(resolve(process.argv[2])).href:'@electric-sql/pglite');
const sql = new PGlite();
await sql.exec(`create role anon;create role authenticated;create role service_role;
create schema newsrss_private;
create table public.articles(slug text primary key,image text not null,published_at timestamptz,deleted_at timestamptz);
grant select on public.articles to anon;
insert into public.articles values('existing','old.jpg',now(),null);`);
await sql.exec(await readFile(new URL('../supabase/013_featured_media.sql',import.meta.url),'utf8'));
const picture=async color=>sharp({create:{width:800,height:500,channels:3,background:color}}).jpeg().toBuffer();
const sources=new Map([['old.jpg',await picture('red')],['new.jpg',await picture('blue')]]);
const store=new Map();
async function row(name) {
  return (await sql.query(`select f.*,json_build_object('image',a.image) articles from featured_media f join articles a on a.slug=f.article_slug
    where f.name=$1 and a.published_at<=now() and a.deleted_at is null and a.image<>''`,[name])).rows[0];
}
async function seedOriginal(name){
  const r=await row(name);
  const dir=createHash('sha256').update(r.version+'\n'+r.articles.image).digest('hex');
  store.set(dir+'/original',sources.get(r.articles.image));
}
process.env.SUPABASE_URL='https://example.invalid';
process.env.SUPABASE_SECRET_KEY='sb_secret_fixture';
globalThis.fetch=async (input,options={})=>{
  const u=new URL(input.url||input);
  const method=options.method||'GET';
  if(u.pathname.includes('/rest/v1/')) {
    const name=u.searchParams.get('name').slice(3);
    if(method==='PATCH') {
      const changes=JSON.parse(options.body);
      if(changes.ready) await sql.query('update featured_media set ready=true where name=$1',[name]);
      return new Response(null,{status:204});
    }
    const r=await row(name);
    return Response.json(r?[r]:[]);
  }
  if(u.pathname.includes('/bucket/')) return Response.json({public:false});
  const key=u.pathname.split('/featured-media/').at(-1);
  if(method==='POST'){store.set(key,Buffer.from(options.body));return Response.json({Key:key});}
  return store.has(key)?new Response(store.get(key)):Response.json({statusCode:'404',error:'not found',message:'Object not found'},{status:404});
};
const get=(name,etag,width=0)=>imageResponse(new Request('https://mshraq.com/images/'+name+'.webp',{headers:etag?{'if-none-match':etag}:{}}),name,width);
await sql.exec("insert into articles values('draft','old.jpg',null,null),('future','old.jpg',now()+interval '1 day',null)");
assert.equal((await get('future')).status,404);
assert.equal((await get('draft')).status,404);
await sql.exec("update articles set slug='new-public',published_at=now() where slug='draft'");
await seedOriginal('new-public');
const first=await get('new-public');
assert.equal(first.status,200);
assert.equal(first.headers.get('content-type'),'image/webp');
const before=Buffer.from(await first.arrayBuffer());
assert.equal((await sharp(before).metadata()).format,'webp');
assert.deepEqual(before,await convert(sources.get('old.jpg')));
assert.equal((await get('new-public',first.headers.get('etag'))).status,304);
await sql.exec("update articles set slug='renamed' where slug='new-public'");
assert.equal((await get('new-public')).status,200);
await sql.exec("update articles set image='new.jpg' where slug='renamed'");
await seedOriginal('new-public');
const after=await get('new-public',first.headers.get('etag'));
assert.equal(after.status,200);
assert.deepEqual(Buffer.from(await after.arrayBuffer()),await convert(sources.get('new.jpg')));
const mobile=await get('new-public',null,640);
assert.equal((await sharp(Buffer.from(await mobile.arrayBuffer())).metadata()).width,640);
await sql.exec("insert into articles values('new-public','old.jpg',now(),null)");
assert.notEqual((await sql.query("select name from featured_media where article_slug='new-public'")).rows[0].name,'new-public');
await sql.exec("update articles set published_at=null where slug='renamed'");
assert.equal((await get('new-public',after.headers.get('etag'))).status,404);
await sql.exec("set role anon");
assert.equal((await sql.query("select name from featured_media where name in ('future','new-public')")).rows.length,0);
await sql.close();
console.log('Isolated publication, scheduling, rename, collision, replacement, mobile, cache and RLS checks passed.');
