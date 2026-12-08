import {findNews} from '../../../lib/news';
import {absoluteUrl} from '../../../lib/site';
import {articlePath} from '../../../lib/article-path.mjs';

export async function GET(request,{params}) {
  const {slug}=await params;
  const article=await findNews(slug.replace(/^okaz-([0-9]+)$/,'$1'));
  if (!article) return new Response(null,{status:404});
  const destination=new URL(absoluteUrl(articlePath(article)));
  destination.search=new URL(request.url).search;
  return Response.redirect(destination,301);
}

export const HEAD=GET;
