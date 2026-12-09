import {absoluteUrl} from './site.js';
import {sections} from './sections.js';

export const authors = [
  {
    slug:'rashed-alabdullah', name:'راشد العبدالله', categories:['local'],
    bio:'كاتب في صحيفة مشراق، يتابع الشأن المحلي السعودي، ويركّز على أخبار المناطق والقرارات الحكومية والخدمات العامة والمستجدات التي تهم المواطن والمقيم.'
  },
  {
    slug:'mansour-alomari', name:'منصور العمري', categories:['politics'],
    bio:'كاتب متخصص في الشؤون السياسية، يهتم بمتابعة السياسة السعودية والعلاقات الدولية، وتغطية المستجدات الإقليمية والدولية وتطورات المشهد السياسي العربي.'
  },
  {
    slug:'bassam-alruwaili', name:'بسام الرويلي', categories:['sport'],
    bio:'كاتب رياضي في صحيفة مشراق، يتابع منافسات كرة القدم السعودية والعالمية، وأخبار الأندية والمنتخبات وصفقات الانتقالات، إلى جانب أبرز الأحداث الرياضية.'
  },
  {
    slug:'layla', name:'ليلى', categories:['economy','culture','entertainment'],
    bio:'كاتبة في صحيفة مشراق، تهتم بالشؤون الاقتصادية والأسواق والأعمال، وتتابع المشهد الثقافي والفني وأخبار الترفيه والفعاليات في المملكة والعالم العربي.'
  },
  {
    slug:'dana', name:'دانة', categories:['variety','travel'],
    bio:'كاتبة تهتم بالسياحة والسفر واكتشاف الوجهات والتجارب المختلفة، إلى جانب القصص الإنسانية والموضوعات الاجتماعية والمنوّعات وأخبار الحياة اليومية.'
  }
].map(writer => ({
  ...writer,
  path: '/authors/' + writer.slug,
  topics: writer.categories.map(category => sections[category])
}));

export function authorFor(category) {
  return authors.find(writer => writer.categories.includes(category));
}

export function authorProfile(writer) {
  const url = absoluteUrl(writer.path);
  return {'@type':'Person','@id':url+'#person',name:writer.name,url,description:writer.bio,knowsAbout:writer.topics};
}
