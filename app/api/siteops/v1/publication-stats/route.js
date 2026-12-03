import { publicationStats } from '../../../../../lib/siteops.mjs';

export const dynamic = 'force-dynamic';
export const GET = publicationStats;

function unsupported() {
  return Response.json({error: 'Method not allowed'}, {status: 405, headers: {
    Allow: 'GET, HEAD', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store'
  }});
}

export {unsupported as POST, unsupported as PUT, unsupported as PATCH, unsupported as DELETE, unsupported as OPTIONS};
