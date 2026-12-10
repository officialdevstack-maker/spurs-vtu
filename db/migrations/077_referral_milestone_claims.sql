alter table referral_milestone_claims
  alter column transaction_id set not null,
  alter column network_id set not null;

drop table if exists referral_milestone_data_overrides;
