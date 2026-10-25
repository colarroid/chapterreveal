-- Sign-up no longer asks whether an email has an account before the rest of
-- the form (decided 2026-10-25): the check let anyone, signed in or not,
-- find out which emails are registered. An address that already has an
-- account is reported when the account is created instead.
--
-- Paste into the Supabase SQL editor and run once.

drop function if exists public.email_has_account(text);
