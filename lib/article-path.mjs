import {absoluteUrl, siteUrl} from './site.js';
import {sections} from './sections.js';

export function articlePath({category,slug}) {
  return '/' + category + '/' + encodeURIComponent(slug);
}

export function articleCanonical(article) {
  const current=absoluteUrl(articlePath(article));
  const override=article.seo_details?.canonical_url;
  if (!override) return current;
  let url;
  try { url=new URL(override,siteUrl); } catch { return current; }
  const parts=url.pathname.split('/');
  const [,section,slug]=parts;
  const ownRoute=url.origin===siteUrl && parts.length===3 &&
    (section==='news' || Object.hasOwn(sections,section)) &&
    (slug===article.slug || slug===article.previous_rss_slug || slug==='okaz-'+article.slug);
  return ownRoute ? current : override;
}
