-- Sellers are reached by email alone, so the site holds no phone numbers.

alter table users
  drop column if exists contact_phone,
  drop column if exists contact_whatsapp;
