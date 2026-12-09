create function public.application_referral_counts()
returns table (source text, application_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(nullif(btrim(application_data->>'referralSource'), ''), 'Not provided') as source,
         count(*) as application_count
  from public.applications
  group by 1
  order by application_count desc, source;
$$;

revoke all on function public.application_referral_counts() from public, anon, authenticated;
grant execute on function public.application_referral_counts() to service_role;
