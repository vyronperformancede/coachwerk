-- Ernährungstagebuch wie gewohnt aus Tracking-Apps: Frühstück, Snack 1, Mittagessen, Snack 2, Abendessen, Snack 3.
-- 'snack' bleibt „Snack 1“ (bestehende Einträge behalten ihre Bedeutung); zwei weitere Zwischenmahlzeiten kommen dazu.
alter type public.meal_slot add value if not exists 'snack_2' after 'snack';
alter type public.meal_slot add value if not exists 'snack_3' after 'snack_2';
