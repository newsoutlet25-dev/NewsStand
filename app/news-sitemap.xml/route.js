import {recentSitemapNews} from '../../lib/news';
import {absoluteUrl, siteName} from '../../lib/site';

export const dynamic = 'force-dynamic';
const ns = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const pageSize = 1000;

function xml(value) {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'')
    .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}

export async function GET(request) {
  const page = new URL(request.url).searchParams.get('page');
  if (page !== null && !/^[1-9]\d{0,5}$/.test(page)) return new Response(null,{status:404});
  const articles = await recentSitemapNews();
  const pages = Math.max(1,Math.ceil(articles.length / pageSize));
  if (page && Number(page)>pages) return new Response(null,{status:404});
  let body;
  if (!page && pages > 1) {
    const parts = Array.from({length:pages},(_,i) =>
      '<sitemap><loc>'+xml(absoluteUrl('/news-sitemap.xml?page='+(i+1)))+'</loc></sitemap>');
    body = '<sitemapindex xmlns="'+ns+'">'+parts.join('\n')+'</sitemapindex>';
  } else {
    const start = (Number(page || 1)-1)*pageSize;
    const entries = articles.slice(start,start+pageSize).map(a =>
      '<url><loc>'+xml(a.url)+'</loc><news:news><news:publication><news:name>'+xml(siteName)+
      '</news:name><news:language>ar</news:language></news:publication><news:publication_date>'+
      new Date(a.published).toISOString()+'</news:publication_date><news:title>'+xml(a.title)+'</news:title></news:news>'+
      (a.image?'<image:image><image:loc>'+xml(a.image)+'</image:loc></image:image>':'')+'</url>');
    body = '<urlset xmlns="'+ns+'" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'+entries.join('\n')+'</urlset>';
  }
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n'+body,{
    headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=0, s-maxage=60'}
  });
}
