-- Milestone 4: WhatsApp loop.
-- Cook opt-out, message retries, and lookups by phone for the webhook.

-- A cook who taps "नहीं" or writes STOP gets nothing more until the family
-- connects her again.
alter table cooks add column opted_out_at timestamptz;
create index cooks_whatsapp_phone_idx on cooks(whatsapp_phone);
create index app_users_phone_idx on app_users(phone);

-- Every outbound message is claimed by its idempotency key before it is sent,
-- so a job that runs twice sends once. A failed send is retried a few times.
alter table messages
  add column to_phone text,
  add column attempts int not null default 0,
  add column error text,
  add column updated_at timestamptz not null default now();
create index messages_provider_id_idx on messages(provider_message_id);
create index messages_phone_idx on messages(to_phone, direction, created_at);
