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
select
  'bilalsadasub-sms-endpoint',
  'bilalsadasub',
  'sms',
  coalesce(source_endpoint.method, 'POST'),
  coalesce(source_endpoint.path, '/api/bulksms'),
  coalesce(
    source_endpoint.body_template,
    '{"sender":{sender},"number":{number},"message":{message},"request-id":{reference}}'
  ),
  coalesce(
    source_endpoint.headers,
    '[{"name":"Accept","value":"application/json"}]'::jsonb
  ),
  coalesce(source_endpoint.response_map, '{"status":"status"}'::jsonb),
  coalesce(source_endpoint.active, true),
  'api_key_header',
  'Authorization',
  source_provider.secret_enc
from providers target_provider
left join providers source_provider on source_provider.id = 'bilalsadasub-sms'
left join provider_endpoints source_endpoint
  on source_endpoint.provider_id = source_provider.id and source_endpoint.service = 'sms'
where target_provider.id = 'bilalsadasub'
on conflict (provider_id, service) do update
  set auth_type_override = 'api_key_header',
      auth_name_override = 'Authorization',
      auth_secret_override_enc = coalesce(
        provider_endpoints.auth_secret_override_enc,
        excluded.auth_secret_override_enc
      );

delete from provider_endpoints
where provider_id = 'bilalsadasub-sms' and service = 'sms';

delete from providers
where id = 'bilalsadasub-sms'
  and not exists (
    select 1 from provider_endpoints where provider_id = 'bilalsadasub-sms'
  );
