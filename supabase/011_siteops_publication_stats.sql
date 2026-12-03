create or replace function public.siteops_publication_stats(first_day date, last_day date, zone text)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if first_day is null or last_day is null or last_day - first_day not between 0 and 30 or zone is null then
    raise exception 'Invalid range or timezone';
  end if;
  return (
    with counts as (
      select (published_at at time zone zone)::date as day, count(*) as published
      from public.articles
      where deleted_at is null and published_at <= now()
        and published_at >= (first_day::timestamp at time zone zone)
        and published_at < ((last_day + 1)::timestamp at time zone zone)
      group by 1
    ), days as (
      select first_day + offset_days as day from generate_series(0, last_day - first_day) as offset_days
    )
    select jsonb_build_object(
      'schema_version', '1.0', 'generated_at', to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'timezone', zone, 'total_published', (select count(*) from public.articles where deleted_at is null and published_at <= now()),
      'daily', jsonb_agg(jsonb_build_object('date',days.day,'content_type','posts','published',coalesce(counts.published,0)) order by days.day)
    ) from days left join counts using (day)
  );
end;
$$;
revoke all on function public.siteops_publication_stats(date,date,text) from public, anon, authenticated;
grant execute on function public.siteops_publication_stats(date,date,text) to service_role;
