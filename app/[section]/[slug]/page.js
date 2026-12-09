import {authorFor,authorProfile} from '../../../lib/authors.mjs';
import {articlePath,articleCanonical} from '../../../lib/article-path.mjs';
import Link from 'next/link';
import {notFound, permanentRedirect} from 'next/navigation';
import {articleViewCount,findNews,listNews,sections,clock,sectionNews} from '../../../lib/news';
import ViewCount from '../../news/view-count';
import ArticleBody from '../../news/article-body.mjs';

import Discussion from '../../discussion';
import Published from '../../published';
import '../../reader.css';
import ArticleActions from '../../article-actions';
import {PageSchema, publisherId} from '../../page-schema';
import {absoluteUrl, siteName} from '../../../lib/site';

async function resolveStory(params) {
  const {section,slug} = await params;
  if (!Object.hasOwn(sections,section)) notFound();
  const article = await findNews(slug);
  if (article && (article.slug !== slug || article.category !== section)) permanentRedirect(articlePath(article));
  return article;
}

export async function generateMetadata({params}) {
  const a=await resolveStory(params);
  if (!a) return {};
  const canonical = articleCanonical(a);
  const title = a.seo_title || a.title;
  const description = a.seo_description || a.summary;
  const {keywords,open_graph:og={},twitter={}} = a.seo_details || {};
  const socialImage = a.image || og.image || '/icon.png';
  return {
    title, description, keywords,
    ...(a.seo_details?.index!==undefined || a.seo_details?.follow!==undefined ? {robots:{index:a.seo_details.index ?? true,follow:a.seo_details.follow ?? true}} : {}),
    alternates:{canonical},
    openGraph:{type:'article',siteName,title:og.title || title,description:og.description || description,url:canonical,
      locale:'ar_SA',authors:[absoluteUrl(authorFor(a.category).path)],publishedTime:a.published_at,section:sections[a.category],images:[{url:socialImage,alt:og.image_alt || a.title}]},
    twitter:{card:a.seo_details?.twitter_card || 'summary_large_image',title:twitter.title || og.title || title,description:twitter.description || og.description || description,
      images:[{url:a.image || twitter.image || socialImage,alt:twitter.image_alt || og.image_alt || a.title}]}
  };
}
function storyImageText(story) {
  const alt = story.lead_image_details?.alt?.trim() || story.title;
  return {alt, title: story.lead_image_details?.title?.trim() || alt};
}

export default async function Story({params}) {
  const a=await resolveStory(params);
  if (!a) notFound();
  const [section,latest,views]=await Promise.all([sectionNews(a.category,7),listNews(),articleViewCount(a.slug)]);
  const related=section.filter(b=>b.slug!==a.slug).slice(0,4);
  const following=latest.filter(b=>b.slug!==a.slug && !related.some(r=>r.slug===b.slug)).slice(0,6);
  const minutes=Math.max(1,Math.ceil(a.body.trim().split(/\s+/).length/200));
  const writer = authorFor(a.category);
  const structured = {
    '@id':absoluteUrl(articlePath(a)+'#article'), '@type':'NewsArticle',
    headline:a.title, description:a.seo_description || a.summary, keywords:a.seo_details?.keywords,
    image:[a.image,...(a.additional_images || []).map(photo=>photo.url)].filter(Boolean).map(url=>absoluteUrl(url)),
    datePublished:a.published_at, inLanguage:'ar', articleSection:sections[a.category],
    author:authorProfile(writer),
    publisher:{'@id':publisherId},
    mainEntityOfPage:absoluteUrl(articlePath(a))
  };
  return <div className="article-reader">
    <PageSchema path={structured.mainEntityOfPage} name={a.title} parents={[[sections[a.category],'/'+a.category]]} entity={structured}/>
    <nav className="reader-crumb" aria-label="مسار التنقل"><Link href="/">الرئيسية</Link> ‹ <Link href={'/'+a.category}>{sections[a.category]}</Link> ‹ <span aria-current="page">{a.title}</span></nav>
    <div className="reader-grid"><article className="reader-main">
      <header><div className="reading-meta"><Link href={'/'+a.category}>{sections[a.category]}</Link>
        </div><h1>{a.title}</h1></header>
      <div className="reader-author"><span className="avatar" aria-hidden="true">{writer.name[0]}</span><div><b><Link href={writer.path} rel="author" className="byline-link">{writer.name}</Link></b>
        <small className="story-details"><span>نُشر في <Published story={a}/> · {clock(a.published_at)}</span>
          <ViewCount key={a.slug} slug={a.slug} initialCount={views}/>
          <span>مدة القراءة: {minutes===1?'دقيقة واحدة':minutes===2?'دقيقتان':minutes.toLocaleString('ar-SA')+(minutes%100>=3 && minutes%100<=10?' دقائق':' دقيقة')}</span>
        </small></div></div>
      {a.image && <figure style={{margin:0}}><picture>
        {a.featured_media?.ready && <source media="(max-width: 640px)" srcSet={a.image+'?w=640 1x, '+a.image+' 2x'}/>}
        <img className="reader-photo" src={a.image} alt={a.seo_title || a.title} title={a.lead_image_details?.title}/>
      </picture>
        {a.lead_image_details?.caption && <figcaption>{a.lead_image_details.caption}</figcaption>}
        {a.lead_image_details?.description && <p>{a.lead_image_details.description}</p>}</figure>}
      <ArticleActions title={a.title} url={structured.mainEntityOfPage}/>
      <ArticleBody body={a.body}/>
      {!!a.additional_images?.length && <section className="article-gallery" aria-label="صور الخبر">
        {a.additional_images.map((photo,index)=><figure key={index}>
          <img src={photo.url} alt={photo.alt ?? (photo.caption || a.title)} title={photo.title} loading="lazy"/>
          {photo.caption && <figcaption>{photo.caption}</figcaption>}
          {photo.description && <p>{photo.description}</p>}
        </figure>)}
      </section>}
      <Discussion title={a.title} articleUrl={structured.mainEntityOfPage} excerpt={a.body.slice(0,600)} publication={siteName}/>
    </article>
    {!!related.length && <div className="related-rail"><h2>أخبار ذات علاقة</h2>
      {related.map(b=><Link key={b.slug} href={articlePath(b)} aria-label={b.title}><img src={b.image} {...storyImageText(b)}/><div><h3>{b.title}</h3><Published story={b}/></div></Link>)}</div>}</div>
    {!!following.length && <section><h2 className="reader-heading">اقرأ أيضًا</h2><div className="category-archive">{following.map(b=><Link key={b.slug} href={articlePath(b)} aria-label={b.title}><img src={b.image} {...storyImageText(b)} loading="lazy"/><div><small>{sections[b.category]}</small><h3>{b.title}</h3></div></Link>)}</div></section>}
  </div>;
}
