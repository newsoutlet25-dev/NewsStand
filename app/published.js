const formatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Riyadh'
});

export function SiteDate({value}) {
  return <time dateTime={value} dir="ltr">{formatter.format(new Date(value))}</time>;
}

export default function Published({story}) {
  return <SiteDate value={story.published_at}/>;
}
