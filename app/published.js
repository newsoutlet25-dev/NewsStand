export default function Published({story, numeric = false}) {
  return <time dateTime={story.published_at} dir={numeric ? 'ltr' : undefined}>{new Intl.DateTimeFormat(numeric ? 'en-GB' : 'ar', {
    dateStyle:numeric ? 'short' : 'full', timeZone:'Asia/Riyadh'
  }).format(new Date(story.published_at))}</time>;
}
