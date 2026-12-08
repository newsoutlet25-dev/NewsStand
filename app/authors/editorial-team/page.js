import {articlePath} from '../../../lib/article-path.mjs';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {editorialTeamNews, sections} from '../../../lib/news';
import {PageSchema, team} from '../../page-schema';
import Published from '../../published';
import '../../reader.css';

import {pageMetadata} from '../../../lib/page-metadata';

const base = '/authors/editorial-team';
const pageSize = 4;
const pageLink = page => page === 1 ? base : base + '?page=' + page;
function pageNumber(value = '1') {
  if (typeof value !== 'string' || !/^[1-9]\d{0,6}$/.test(value)) notFound();
  return Number(value);
}

export async function generateMetadata({searchParams}) {
  const page = pageNumber((await searchParams).page);
  return pageMetadata('team', pageLink(page), page);
}

export default async function EditorialTeamPage({searchParams}) {
  const page = pageNumber((await searchParams).page);
  const found = await editorialTeamNews((page - 1) * pageSize, pageSize + 1);
  if (page > 1 && !found.length) notFound();
  const stories = found.slice(0, pageSize);
  return <div className="category-reader">
    <PageSchema type="ProfilePage" path={pageLink(page)} name={team.name} entity={team}/>
    <header className="category-banner">
      <div className="reader-crumb"><Link href="/">الرئيسية</Link> ‹ فريق التحرير</div>
      <h1>فريق التحرير</h1>
      <p>فريق تحرير مشراق.</p>
    </header>
    <section aria-labelledby="team-news">
      <h2 id="team-news" className="reader-heading">أحدث أخبار الفريق</h2>
      <div className="category-archive">{stories.map(story =>
        <Link key={story.slug} href={articlePath(story)}>
          <img src={story.image} alt="" loading="lazy"/>
          <div><small>{sections[story.category]} · <Published story={story}/></small><h3>{story.title}</h3></div>
        </Link>
      )}</div>
      {!stories.length && <p className="empty">لا توجد أخبار منشورة بعد.</p>}
      {(page > 1 || found.length > pageSize) && <nav className="category-pages" aria-label="صفحات أخبار فريق التحرير">
        {page > 1 && <Link rel="prev" href={pageLink(page - 1)}>السابقة</Link>}
        <span aria-current="page">صفحة {page.toLocaleString('ar-SA')}</span>
        {found.length > pageSize && <Link rel="next" href={pageLink(page + 1)}>التالية</Link>}
      </nav>}
    </section>
  </div>;
}
