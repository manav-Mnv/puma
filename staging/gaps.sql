-- Read-only: execute grants as they really are on hosted staging.
select p.proname,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as signed_in
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('registration_rows','register_core','save_answers','issue_certificates','award_event_points',
                     'grant_admin','list_admins','event_team','certificate_list')
 order by 1;
