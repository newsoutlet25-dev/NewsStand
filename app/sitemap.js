import {authors} from '../lib/authors.mjs';
import {articlePath} from '../lib/article-path.mjs';
import {isDemo, sitemapNews} from '../lib/news';
import {sections} from '../lib/sections';
import {absoluteUrl, siteUrl} from '../lib/site';

export const dynamic = 'force-dynamic';

export default async function sitemap() {
  if (!siteUrl || isDemo) return [];
  const articles = await sitemapNews();
  return [
    {url:absoluteUrl('/')},
    {url:absoluteUrl('/?latest=1')},
    {url:absoluteUrl('/authors/editorial-team')},
    ...authors.map(writer => ({url:absoluteUrl(writer.path)})),
    {url:absoluteUrl('/about')},
    {url:absoluteUrl('/privacy')},
    ...Object.keys(sections).map(section => ({url:absoluteUrl('/'+section)})),
    ...articles.map(article => ({url:absoluteUrl(articlePath(article)),lastModified:article.published_at,
      ...(article.image ? {images:[article.image]} : {})}))
  ];
}
