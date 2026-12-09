import {articlePath} from '../../../lib/article-path.mjs';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {editorialTeamNews, sections} from '../../../lib/news';
import {authors,authorProfile} from '../../../lib/authors.mjs';
import {PageSchema, team} from '../../page-schema';
import Published from '../../published';
import '../../reader.css';

import {pageMetadata} from '../../../lib/page-metadata';

function getWriter(slug) {
  if (!slug) return null;
  const writer = authors.find(item => item.slug === slug);
  if (!writer) notFound();
  return writer;
}
const pageSize = 4;
function pageLink(writer,page) {
  const base = writer?.path || '/authors/editorial-team';
  return page === 1 ? base : base + '?page=' + page;
}
function pageNumber(value = '1') {
  if (typeof value !== 'string' || !/^[1-9]\d{0,6}$/.test(value)) notFound();
  return Number(value);
}

export async function generateMetadata({params,searchParams}) {
  const writer = getWriter((await params).writer);
  const page = pageNumber((await searchParams).page);
  const metadata = writer ? {
    title:writer.name + ' | أخبار ' + writer.topics.join(' و'),
    description:'تصفّح أرشيف ' + writer.name + ' في مشراق حسب تاريخ النشر. الأقسام المشمولة هي ' + writer.topics.join(' و') + '.',
    keywords:[writer.name, ...writer.topics, 'مشراق']
  } : undefined;
  return pageMetadata('team', pageLink(writer,page), page, metadata);
}

export default async function WriterPage({params,searchParams}) {
  const writer = getWriter((await params).writer);
  const page = pageNumber((await searchParams).page);
  const found = await editorialTeamNews((page - 1) * pageSize, pageSize + 1, writer?.categories);
  if (page > 1 && !found.length) notFound();
  const stories = found.slice(0, pageSize);
  const profile = writer ? authorProfile(writer) : team;
  return <div className="category-reader">
    <PageSchema type="ProfilePage" path={pageLink(writer,page)} name={profile.name} entity={profile}/>
    <header className="category-banner">
      <div className="reader-crumb"><Link href="/">الرئيسية</Link> ‹ {writer && <><Link href="/authors/editorial-team">فريق التحرير</Link> ‹ </>}{profile.name}</div>
      <h1>{profile.name}</h1>
      <nav aria-label={writer ? 'أقسام الكاتب' : 'كتّاب مشراق'} className="author-links">
        {writer ? writer.categories.map(key => <Link key={key} href={'/'+key}>{sections[key]}</Link>)
          : authors.map(item => <Link key={item.slug} href={item.path}>{item.name}</Link>)}
      </nav>
    </header>
    <section aria-labelledby="team-news">
      <h2 id="team-news" className="reader-heading">{writer ? 'أرشيف الأخبار' : 'أحدث أخبار الفريق'}</h2>
      <div className="category-archive">{stories.map(story =>
        <Link key={story.slug} href={articlePath(story)}>
          <img src={story.image} alt="" loading="lazy"/>
          <div><small>{sections[story.category]} · <Published story={story}/></small><h3>{story.title}</h3></div>
        </Link>
      )}</div>
      {!stories.length && <p className="empty">لا توجد أخبار منشورة بعد.</p>}
      {(page > 1 || found.length > pageSize) && <nav className="category-pages" aria-label={'صفحات أخبار ' + profile.name}>
        {page > 1 && <Link rel="prev" href={pageLink(writer,page - 1)}>السابقة</Link>}
        <span aria-current="page">صفحة {page.toLocaleString('ar-SA')}</span>
        {found.length > pageSize && <Link rel="next" href={pageLink(writer,page + 1)}>التالية</Link>}
      </nav>}
    </section>
  </div>;
}
