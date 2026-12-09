-- Saved calls can now be between any two supported languages, not only English or French on the office side.
alter table public.calls drop constraint if exists calls_office_lang_check;
alter table public.calls add constraint calls_office_lang_check check (office_lang ~ '^[a-z]{2,3}$');
