alter table provider_endpoints
  add column if not exists auth_type_override text,
  add column if not exists auth_name_override text not null default '',
  add column if not exists auth_secret_override_enc text;

alter table provider_endpoints
  drop constraint if exists provider_endpoints_auth_type_override_check;
alter table provider_endpoints
  add constraint provider_endpoints_auth_type_override_check
  check (auth_type_override is null or auth_type_override = 'api_key_header');

insert into provider_endpoints (
  id, provider_id, service, method, path, body_template, headers, response_map, active,
  auth_type_override, auth_name_override, auth_secret_override_enc
)
values (
  'bilalsadasub-sms',
  'bilalsadasub',
  'sms',
  'POST',
  '/api/bulksms',
  '{"sender":{sender},"number":{number},"message":{message},"request-id":{reference}}',
  '[{"name":"Accept","value":"application/json"}]'::jsonb,
  '{"status":"status"}'::jsonb,
  true,
  'api_key_header',
  'Authorization',
  null
)
on conflict (provider_id, service) do nothing;
