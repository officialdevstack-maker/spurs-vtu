do $$
declare
  state_constraint record;
begin
  for state_constraint in
    select conname
      from pg_constraint
     where conrelid = 'paymentpoint_funding_intents'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%account_number%'
       and pg_get_constraintdef(oid) like '%bank_name%'
  loop
    execute format(
      'alter table paymentpoint_funding_intents drop constraint %I',
      state_constraint.conname
    );
  end loop;
end;
$$;

alter table paymentpoint_funding_intents
  add constraint paymentpoint_funding_intents_account_state_check
    check (
      (status in ('creating', 'failed') and account_number is null and bank_name is null)
      or (status in ('pending', 'completed', 'review', 'failed') and account_number is not null and bank_name is not null)
    );
