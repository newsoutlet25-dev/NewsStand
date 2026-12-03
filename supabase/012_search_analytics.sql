create table public.search_analytics_settings (
  id boolean primary key default true check (id),
  revision uuid not null default gen_random_uuid(),
  publication_enabled boolean not null default true,
  search_enabled boolean not null default false,
  property text check (property in ('sc-domain:mshraq.com','https://mshraq.com/')),
  credential text,
  details text[] not null default '{}',
  snapshot jsonb,
  attempted_at timestamptz,
  sync_failed boolean not null default false,
  lease_until timestamptz
);
alter table public.search_analytics_settings enable row level security;
revoke all on public.search_analytics_settings from public, anon, authenticated, service_role;
grant select, update on public.search_analytics_settings to service_role;
insert into public.search_analytics_settings(id) values(true);
