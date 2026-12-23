-- Scorebord van Strakke Lijn, voor een Supabase-project (SQL Editor, eenmalig uitvoeren).
-- Spelers komen alleen via de drie functies onderaan bij de gegevens; de tabel zelf is dicht.
create table if not exists public.scores (
  id uuid primary key,
  key_hash text not null,              -- hash van een geheim dat alleen op het toestel van de speler staat
  name text not null check (char_length(name) between 1 and 20),
  xp integer not null default 0 check (xp between 0 and 1000000),
  total integer not null default 0 check (total between 0 and 1000000),
  snoek smallint not null default 0 check (snoek between 0 and 140),
  brasem smallint not null default 0 check (brasem between 0 and 80),
  baars smallint not null default 0 check (baars between 0 and 60),
  blankvoorn smallint not null default 0 check (blankvoorn between 0 and 50),
  rietvoorn smallint not null default 0 check (rietvoorn between 0 and 50),
  updated_at timestamptz not null default now()
);
alter table public.scores enable row level security;
revoke all on public.scores from public, anon, authenticated;

-- Score doorgeven. Records gaan alleen omhoog; alleen wie het geheim kent kan zijn eigen regel bijwerken.
create or replace function public.submit_score(p_id uuid, p_key text, p_name text, p_score jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  h text := encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex');
  n text := left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]|\s+', ' ', 'g')), 20);
  g integer;
begin
  if char_length(coalesce(p_key, '')) < 20 or n = '' or p_id is null then return false; end if;
  insert into public.scores as s (id, key_hash, name, xp, total, snoek, brasem, baars, blankvoorn, rietvoorn)
  values (p_id, h, n, coalesce((p_score->>'xp')::int, 0), coalesce((p_score->>'total')::int, 0), coalesce((p_score->>'snoek')::int, 0), coalesce((p_score->>'brasem')::int, 0),
          coalesce((p_score->>'baars')::int, 0), coalesce((p_score->>'blankvoorn')::int, 0), coalesce((p_score->>'rietvoorn')::int, 0))
  on conflict (id) do update set name = excluded.name, xp = greatest(s.xp, excluded.xp), total = greatest(s.total, excluded.total), snoek = greatest(s.snoek, excluded.snoek),
    brasem = greatest(s.brasem, excluded.brasem), baars = greatest(s.baars, excluded.baars), blankvoorn = greatest(s.blankvoorn, excluded.blankvoorn), rietvoorn = greatest(s.rietvoorn, excluded.rietvoorn), updated_at = now()
  where s.key_hash = h;
  get diagnostics g = row_count;
  return g > 0;
end $$;

-- De beste van een lijst: punten of de lengte van een vissoort. `me` is waar voor je eigen regel.
create or replace function public.top_scores(p_board text, p_id uuid default null, p_key text default null)
returns table (rank bigint, name text, score integer, me boolean) language sql stable security definer set search_path = '' as $$
  with v as (
    select s.name, s.updated_at, (s.id = p_id and s.key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')) as me,
      case p_board when 'xp' then s.xp when 'snoek' then s.snoek when 'brasem' then s.brasem when 'baars' then s.baars when 'blankvoorn' then s.blankvoorn when 'rietvoorn' then s.rietvoorn else 0 end as score
    from public.scores s
  ), r as (select rank() over (order by v.score desc) as rank, v.name, v.score, coalesce(v.me, false) as me, v.updated_at from v where v.score > 0)
  select r.rank, r.name, r.score, r.me from r where r.rank <= 25 or r.me order by r.rank, r.updated_at limit 60
$$;

-- Jezelf van het bord halen.
create or replace function public.remove_score(p_id uuid, p_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare g integer;
begin
  delete from public.scores s where s.id = p_id and s.key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex');
  get diagnostics g = row_count; return g > 0;
end $$;

revoke all on function public.submit_score(uuid, text, text, jsonb), public.top_scores(text, uuid, text), public.remove_score(uuid, text) from public;
grant execute on function public.submit_score(uuid, text, text, jsonb), public.top_scores(text, uuid, text), public.remove_score(uuid, text) to anon;
