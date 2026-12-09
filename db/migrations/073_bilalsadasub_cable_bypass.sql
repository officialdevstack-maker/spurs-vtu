update provider_endpoints
set body_template = '{"cable": {operator}, "cable_plan": {plan}, "iuc": {smartcard}, "bypass": {bypass}, "request-id": {reference}}'
where provider_id = 'bilalsadasub'
  and service = 'cable';
