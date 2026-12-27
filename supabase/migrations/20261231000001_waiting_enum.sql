-- T31: Add 'waiting' to registration_status in its own migration so Postgres
-- commits the new enum value before later migrations reference it.

alter type public.registration_status add value if not exists 'waiting';
