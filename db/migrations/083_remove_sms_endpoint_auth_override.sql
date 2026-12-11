update provider_endpoints
set auth_type_override = null,
    auth_name_override = '',
    auth_secret_override_enc = null
where service = 'sms';
