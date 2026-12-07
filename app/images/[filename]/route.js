import {imageResponse} from '../../../lib/featured-media.mjs';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request,{params}) {
  const {filename}=await params;
  const width=new URL(request.url).searchParams.get('w');
  if(!filename.endsWith('.webp') || (width!==null && width!=='640'))
    return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  return imageResponse(request,filename.slice(0,-5),width?640:0);
}
export const HEAD=GET;
