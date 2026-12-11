-- Rechtstexte aktiv (Stand 11.12.2026): neue, nicht mehr als Entwurf markierte Fassungen von AGB und
-- Datenschutzerklärung. Neue Registrierungen willigen in diese Fassung ein; bestehende Nachweise (v1) bleiben unverändert.
insert into public.consent_documents (organization_id, kind, version, title, body_md, is_draft_legal, published_at) values
  (null, 'terms', 2, 'Allgemeine Geschäftsbedingungen', 'Siehe /agb (Stand 11.12.2026), einschließlich Auftragsverarbeitungsvertrag unter /avv.', false, now()),
  (null, 'privacy', 2, 'Datenschutzerklärung', 'Siehe /datenschutz (Stand 11.12.2026).', false, now())
on conflict do nothing;
