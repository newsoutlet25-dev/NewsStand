import Link from 'next/link';
import InformationPage from '../information-page';
import {pageMetadata} from '../../lib/page-metadata';

export const metadata = pageMetadata('about', '/about');

export default function AboutPage() {
  return <InformationPage path="/about" type="AboutPage" title="من نحن" introduction="مشراق صحيفة عربية رقمية تُعنى بتغطية الأخبار المحلية والإقليمية والدولية، وتتابع أبرز الأحداث والمستجدات في المملكة العربية السعودية والعالم.">
    <p>تقدم الصحيفة محتوى إخباريًا متنوعًا يشمل السياسة والاقتصاد والرياضة والثقافة والترفيه، إلى جانب المنوعات والسياحة والسفر، من خلال الأخبار والتقارير والمواد الصحفية المتخصصة.</p>
    <p>وتولي مشراق اهتمامًا خاصًا بالشأن السعودي، وتطورات المشهد العربي والدولي، والقضايا التي تمس اهتمامات القارئ العربي.</p>
    <section>
      <h2>كتّاب مشراق</h2>
      <p>يتولى تحرير الصحيفة فريق من الكتّاب، يتابع كل منهم الأخبار والمستجدات في مجال تخصصه.</p>
      <Link href="/authors/editorial-team">تعرّف على فريق التحرير</Link>
    </section>
  </InformationPage>;
}
