insert into provider_endpoints (
  id, provider_id, service, method, path, body_template, response_map, active
)
values (
  'bilalsadasub-status', 'bilalsadasub', 'status', 'GET', '/api/requery/{reference}', '',
  '{"status":"data.transaction_status"}'::jsonb, true
)
on conflict (provider_id, service) do nothing;
