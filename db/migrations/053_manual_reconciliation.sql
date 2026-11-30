alter table reconciliation_items
  drop constraint if exists reconciliation_items_kind_check;
alter table reconciliation_items
  add constraint reconciliation_items_kind_check
  check (kind in ('late_success', 'stuck_pending', 'wallet_funding'));

alter table reconciliation_items
  drop constraint if exists reconciliation_items_resolution_check;
alter table reconciliation_items
  add constraint reconciliation_items_resolution_check
  check (resolution in (
    'recharged',
    'written_off',
    'confirmed_success',
    'failed_refunded',
    'wallet_credited',
    'wallet_not_received'
  ));
