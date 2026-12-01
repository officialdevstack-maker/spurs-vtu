alter table paymentpoint_funding_intents
  drop constraint if exists paymentpoint_funding_intents_account_state_check;

alter table paymentpoint_funding_intents
  add constraint paymentpoint_funding_intents_account_state_check
    check (
      (status in ('creating', 'failed') and account_number is null and bank_name is null)
      or (status in ('pending', 'completed', 'review', 'failed') and account_number is not null and bank_name is not null)
    );
