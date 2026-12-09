insert into provider_endpoints (
  id, provider_id, service, method, path, body_template, response_map, active
)
values (
  'bilalsadasub-cable-verify',
  'bilalsadasub',
  'cable_verify',
  'GET',
  '/api/cable/cable-validation?cable={operator}&iuc={smartcard}',
  '',
  '{"status":"status","name":"name"}'::jsonb,
  true
)
on conflict (provider_id, service) do update
  set method = excluded.method,
      path = excluded.path,
      body_template = excluded.body_template,
      response_map = excluded.response_map,
      active = excluded.active;
