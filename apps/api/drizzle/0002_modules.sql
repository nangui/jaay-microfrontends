-- The module catalog is reference data: every environment needs it, before any shop signs up.
-- Polar product ids differ per environment and are set by the seed script.
insert into modules (key, name, included, price_fcfa) values
  ('till', 'Caisse', true, null),
  ('catalog', 'Catalogue & stock', true, null),
  ('credit', 'Crédit client', false, 5000)
on conflict (key) do nothing;
