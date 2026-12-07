alter table app_download_reward_settings
  add column if not exists reward_type text not null default 'data',
  add column if not exists reward_value numeric(12,2) not null default 1.00,
  add column if not exists reward_percentage boolean not null default false,
  add column if not exists data_size_mb integer not null default 1024;

alter table app_download_reward_settings
  drop constraint if exists app_download_reward_settings_reward_type_check;
alter table app_download_reward_settings
  add constraint app_download_reward_settings_reward_type_check
  check (reward_type in ('cashback', 'wallet', 'airtime', 'data'));

alter table app_download_reward_settings
  drop constraint if exists app_download_reward_settings_reward_value_check;
alter table app_download_reward_settings
  add constraint app_download_reward_settings_reward_value_check
  check (reward_value > 0 and reward_value <= 1000000);

alter table app_download_reward_settings
  drop constraint if exists app_download_reward_settings_data_size_mb_check;
alter table app_download_reward_settings
  add constraint app_download_reward_settings_data_size_mb_check
  check (data_size_mb > 0 and data_size_mb <= 1048576);

alter table app_download_reward_claims
  alter column transaction_id drop not null,
  alter column network_id drop not null,
  add column if not exists claim_reference text,
  add column if not exists reward_type text not null default 'data',
  add column if not exists amount_kobo bigint,
  add column if not exists status text not null default 'pending';

update app_download_reward_claims
   set claim_reference = transaction_id
 where claim_reference is null;

alter table app_download_reward_claims
  alter column claim_reference set not null;
alter table app_download_reward_claims
  add constraint app_download_reward_claims_claim_reference_key unique (claim_reference);
alter table app_download_reward_claims
  drop constraint if exists app_download_reward_claims_reward_type_check;
alter table app_download_reward_claims
  add constraint app_download_reward_claims_reward_type_check
  check (reward_type in ('cashback', 'wallet', 'airtime', 'data'));
alter table app_download_reward_claims
  drop constraint if exists app_download_reward_claims_status_check;
alter table app_download_reward_claims
  add constraint app_download_reward_claims_status_check
  check (status in ('pending', 'success', 'failed'));

alter table cashback_ledger drop constraint if exists cashback_ledger_source_check;
alter table cashback_ledger
  add constraint cashback_ledger_source_check
  check (source in ('earn', 'spend', 'restore', 'referral', 'adjust', 'app_reward'));
