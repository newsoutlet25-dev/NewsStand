-- Independent image records preserve article timestamps and editorial history.
create table public.featured_media (
  article_slug text primary key references public.articles(slug) on update cascade on delete cascade,
  name text not null unique,
  version uuid not null default '00000000-0000-0000-0000-000000000000',
  ready boolean not null default false,
  retry_at timestamptz not null default '-infinity'
);
alter table public.featured_media enable row level security;
revoke all on public.featured_media from public, anon, authenticated;
grant select (article_slug,name,ready) on public.featured_media to anon, authenticated;
grant select,update on public.featured_media to service_role;
create policy public_article_images on public.featured_media for select to anon, authenticated
  using (exists (select 1 from public.articles a where a.slug=article_slug
    and a.deleted_at is null and a.published_at<=now() and a.image<>''));
create index featured_media_pending on public.featured_media(retry_at) where not ready;

create function newsrss_private.sync_featured_media() returns trigger
language plpgsql security definer set search_path='' as $$
declare candidate text := new.slug;
begin
  if new.published_at is not null and new.deleted_at is null and coalesce(new.image,'')<>''
    and not exists(select 1 from public.featured_media where article_slug=new.slug) then
    loop
      insert into public.featured_media(article_slug,name) values(new.slug,candidate)
        on conflict(name) do nothing;
      exit when found;
      candidate := new.slug || '-' || gen_random_uuid()::text;
    end loop;
  end if;
  return new;
end $$;
revoke all on function newsrss_private.sync_featured_media() from public,anon,authenticated;
create trigger sync_featured_media after insert or update of slug,published_at,deleted_at,image
on public.articles for each row execute function newsrss_private.sync_featured_media();

-- An editor may replace the bytes at an unchanged source URL.
create function newsrss_private.refresh_featured_media() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.featured_media set version=gen_random_uuid(),ready=false,retry_at='-infinity'
  where article_slug=new.slug;
  return new;
end $$;
revoke all on function newsrss_private.refresh_featured_media() from public,anon,authenticated;
create trigger refresh_featured_media after update of image on public.articles
  for each row execute function newsrss_private.refresh_featured_media();

insert into public.featured_media(article_slug,name)
select slug,slug from public.articles where published_at is not null and deleted_at is null and image<>'';
notify pgrst,'reload schema';
