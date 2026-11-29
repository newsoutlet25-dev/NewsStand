alter table public.articles add column previous_rss_slug text;
create unique index articles_previous_rss_slug on public.articles(previous_rss_slug)
  where previous_rss_slug is not null;

create function newsrss_private.remember_article_url() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.slug ~ '^rss-[0-9a-f]{64}$' and old.slug <> new.slug then
    new.previous_rss_slug := old.slug;
    if new.seo_details->>'canonical_url' = 'https://mshraq.com/news/' || old.slug then
      new.seo_details := new.seo_details - 'canonical_url';
    end if;
  end if;
  return new;
end $$;
create trigger remember_article_url before update of slug on public.articles
  for each row execute function newsrss_private.remember_article_url();
