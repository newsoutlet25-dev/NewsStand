import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,appendFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import {convert} from '../lib/featured-media.mjs';

// Run against the immutable pre-migration inventory, outside the repository.
const [dir, phase] = process.argv.slice(2);
if (!dir || !['old','new'].includes(phase)) throw Error('Expected audit directory and old or new');
const inventory = JSON.parse(await readFile(join(dir,'before.json'),'utf8'));
const originals=new Map();
if(phase==='new'){
  for(const line of (await readFile(join(dir,'old.jsonl'),'utf8')).trim().split('\n')){
    const record=JSON.parse(line);
    originals.set(record.url,record);
  }
}
const output = join(dir,phase+'.jsonl');
const blobs = join(dir,'originals');
await mkdir(blobs,{recursive:true});
const previous = new Map();
try {
  for(const line of (await readFile(output,'utf8')).trim().split('\n').filter(Boolean)) {
    const result=JSON.parse(line);
    previous.set(result.url,result);
  }
} catch(e) { if(e.code!=='ENOENT') throw e; }
const items = new Map();
for(const a of inventory.filter(a=>a.image)) {
  const url=phase==='old'?a.image:'https://mshraq.com/images/'+a.slug+'.webp';
  if (!previous.get(url)?.ok) items.set(url,a);
}
const queue = [...items.entries()];
let position=0;
async function run() {
  while(position<queue.length) {
    const [url,a]=queue[position++];
    let result;
    for(let attempt=0;attempt<2;attempt++) {
      try {
        const r=await fetch(url,{signal:AbortSignal.timeout(30000)});
        if(r.status!==200) {await r.body?.cancel();throw Error('HTTP '+r.status);}
        const bytes=Buffer.from(await r.arrayBuffer());
        const {format,width,height}=await sharp(bytes).metadata();
        const type=r.headers.get('content-type');
        if(!width || !height || (phase==='new' && (format!=='webp' || !type?.startsWith('image/webp')))) throw Error('Unexpected image');
        const hash=createHash('sha256').update(bytes).digest('hex');
        if(phase==='old') await writeFile(join(blobs,hash),bytes);
        const original=originals.get(a.image);
        let meanPixelError=null;
        if (original?.ok) {
          const thumbnail=input=>sharp(input).rotate().resize(32,32,{fit:'fill'}).flatten({background:'white'}).toColourspace('srgb').raw().toBuffer();
          const [before,after]=await Promise.all([thumbnail(join(blobs,original.hash)),thumbnail(bytes)]);
          meanPixelError=before.reduce((sum,v,i)=>sum+Math.abs(v-after[i]),0)/before.length;
          if(meanPixelError>8) {
            const expected=await convert(await readFile(join(blobs,original.hash)));
            if(!expected.equals(bytes)) throw Error('Image differs from expected WebP: '+meanPixelError.toFixed(2));
          }
        }
        result={url,slug:a.slug,ok:true,status:r.status,type,format,width,height,hash,meanPixelError};
        break;
      } catch(e) {result={url,slug:a.slug,ok:false,error:e.cause?.code||e.message};}
    }
    await appendFile(output,JSON.stringify(result)+'\n');
  }
}
await Promise.all(Array.from({length:phase==='new'?2:4},run));
console.log(phase,queue.length,'requests completed');
