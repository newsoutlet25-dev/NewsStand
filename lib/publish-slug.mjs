import {z} from 'zod';

export const publicSlug = z.string().min(3).max(120)
  .regex(/^(?!rss-)(?=.*[a-z])[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .describe('Short descriptive English translation of the headline, e.g. riyadh-metro-expansion. Required for the first publication of an imported draft.');

export function publicationFields(row, args) {
  const imported = /^rss-[a-f0-9]{64}$/.test(row.slug);
  if (!row.published_at && imported && !args.public_slug)
    throw Error('Include public_slug: a short descriptive English translation of the headline.');
  return {
    ...(!row.published_at && args.public_slug ? {slug: args.public_slug} : {}),
    published_at: args.published_at || new Date().toISOString()
  };
}
