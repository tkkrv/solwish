-- SolWish 0.7.1: общий подарок через организатора (один перевод за нескольких человек).
-- Запуск после 0005: Supabase Dashboard → SQL Editor → Run. Повторный запуск безопасен.

alter table public.contributions
  add column if not exists group_size smallint
    check (group_size is null or group_size between 2 and 500);

-- Для подсчёта отправителей за 30 дней по владельцу.
create index if not exists contributions_created_idx on public.contributions (wish_id, created_at desc);
