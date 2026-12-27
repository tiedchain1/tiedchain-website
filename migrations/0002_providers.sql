-- Retain the old Google subjects, emails, roles and session IDs.
ALTER TABLE tc_accounts RENAME COLUMN google_id TO federated_id;
UPDATE tc_accounts SET federated_id='google:' || federated_id WHERE federated_id IS NOT NULL;
