insert into providers (
  id, name, kind, base_url, auth_type, auth_name, auth_username,
  secret_enc, enabled, priority, timeout_ms
)
values (
  'bilalsadasub-sms', 'Bilalsadasub Bulk SMS', 'api', 'https://bilalsadasub.com',
  'api_key_header', 'Authorization', '', null, false, 50, 15000
)
on conflict (id) do nothing;

insert into provider_endpoints (
  id, provider_id, service, method, path, body_template, headers, response_map, active
)
values (
  'bilalsadasub-sms',
  'bilalsadasub-sms',
  'sms',
  'POST',
  '/api/bulksms',
  '{"sender":{sender},"number":{number},"message":{message},"request-id":{reference}}',
  '[{"name":"Accept","value":"application/json"}]'::jsonb,
  '{"status":"status"}'::jsonb,
  true
)
on conflict (provider_id, service) do nothing;
