-- NEST Gates Rally: players, their points and their upgrades. Clients may only read their own rows; every change goes
-- through the functions below, which check what is asked.
create schema if not exists game;
revoke all on schema game from public, anon;
grant usage on schema game to authenticated, service_role;

create table public.players (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  points integer not null default 0 check (points >= 0),
  earned integer not null default 0 check (earned >= 0),
  races integer not null default 0,
  wins integer not null default 0,
  last_race timestamptz,
  day date not null default current_date,
  day_points integer not null default 0,
  created_at timestamptz not null default now()
);
create table public.upgrades (
  player uuid not null references public.players on delete cascade,
  car text not null check (car in ('hatch', 'gt', 'muscle', 'city', 'suv', 'pickup')),
  part text not null check (part in ('engine', 'nitro', 'tyres', 'armour')),
  level smallint not null check (level between 1 and 5),
  primary key (player, car, part)
);
alter table public.players enable row level security;
alter table public.upgrades enable row level security;
revoke all on public.players, public.upgrades from anon, authenticated;
grant select on public.players, public.upgrades to authenticated;
create policy "players read their own row" on public.players for select to authenticated using (id = (select auth.uid()));
create policy "players read their own upgrades" on public.upgrades for select to authenticated using (player = (select auth.uid()));

-- names: one line, no dashes, 16 characters, like the game itself
create function game.clean_name(t text) returns text language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(regexp_replace(coalesce(t, ''), '[[:cntrl:]\u002D\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]', ' ', 'g'), '\s+', ' ', 'g')), 16)
$$;
revoke all on function game.clean_name(text) from public;

-- a row for every new account
create function game.new_player() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.players (id, name) values (new.id, coalesce(nullif(btrim(game.clean_name(new.raw_user_meta_data ->> 'name')), ''), 'Driver'));
  return new;
end $$;
revoke all on function game.new_player() from public;
create trigger new_player after insert on auth.users for each row execute function game.new_player();

-- a finished race. The result comes from the player's own computer, so it can be made up; what limits it is time: a lap takes
-- at least 28 seconds, a race only counts when at least its own length has passed since the one before, and a day has a most
create function game.finish_race(p_online boolean, p_people int, p_difficulty text, p_laps int, p_place int, p_cars int, p_seconds numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me public.players; gain int; of_day int; most constant int := 5000;
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  if p_laps is null or p_laps not in (1, 2, 3, 5, 10) or p_cars is null or p_cars not between 2 and 4 or p_place is null or p_place not between 1 and p_cars
    or p_difficulty is null or p_difficulty not in ('easy', 'normal', 'hard') or p_people is null or p_people not between 1 and p_cars or p_online is null
    or p_seconds is null or p_seconds < 28*p_laps or p_seconds > 3600 then
    raise exception 'not a race';
  end if;
  select * into me from public.players where id = (select auth.uid()) for update;
  if not found then raise exception 'no player'; end if;
  if me.last_race is not null and now() - me.last_race < make_interval(secs => p_seconds::double precision) then
    return jsonb_build_object('gain', 0, 'points', me.points, 'why', 'soon');
  end if;
  -- by place, by length, and by who was beaten: people count most
  gain := round((array[100, 70, 50, 35])[p_place] * (p_laps/3.0)
    * case when p_online and p_people > 1 then 1.5 else case p_difficulty when 'easy' then .6 when 'normal' then 1 else 1.6 end end
    * case p_cars when 2 then .7 when 3 then .85 else 1 end);
  of_day := case when me.day = current_date then me.day_points else 0 end;
  gain := least(gain, greatest(0, most - of_day));
  update public.players set points = points + gain, earned = earned + gain, races = races + 1, wins = wins + (p_place = 1)::int,
    last_race = now(), day = current_date, day_points = of_day + gain where id = me.id;
  return jsonb_build_object('gain', gain, 'points', me.points + gain, 'why', case when gain = 0 then 'day' end);
end $$;

-- the next level of a part: 100 points for the first, 200 for the second, up to 500 for the fifth
create function game.buy_upgrade(p_car text, p_part text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me public.players; now_at int; price int;
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  if p_car is null or p_car not in ('hatch', 'gt', 'muscle', 'city', 'suv', 'pickup') or p_part is null or p_part not in ('engine', 'nitro', 'tyres', 'armour') then raise exception 'not a part'; end if;
  select * into me from public.players where id = (select auth.uid()) for update;
  if not found then raise exception 'no player'; end if;
  select coalesce((select level from public.upgrades where player = me.id and car = p_car and part = p_part), 0) into now_at;
  if now_at >= 5 then return jsonb_build_object('ok', false, 'why', 'top', 'points', me.points, 'level', now_at); end if;
  price := 100*(now_at + 1);
  if me.points < price then return jsonb_build_object('ok', false, 'why', 'points', 'points', me.points, 'level', now_at); end if;
  update public.players set points = points - price where id = me.id;
  insert into public.upgrades (player, car, part, level) values (me.id, p_car, p_part, 1)
    on conflict (player, car, part) do update set level = public.upgrades.level + 1;
  return jsonb_build_object('ok', true, 'points', me.points - price, 'level', now_at + 1);
end $$;
revoke all on function game.finish_race(boolean, int, text, int, int, int, numeric), game.buy_upgrade(text, text) from public, anon;
grant execute on function game.finish_race(boolean, int, text, int, int, int, numeric), game.buy_upgrade(text, text) to authenticated;

-- what the game calls
create function public.finish_race(p_online boolean, p_people int, p_difficulty text, p_laps int, p_place int, p_cars int, p_seconds numeric)
returns jsonb language sql security invoker set search_path = '' as $$ select game.finish_race(p_online, p_people, p_difficulty, p_laps, p_place, p_cars, p_seconds) $$;
create function public.buy_upgrade(p_car text, p_part text) returns jsonb language sql security invoker set search_path = '' as $$ select game.buy_upgrade(p_car, p_part) $$;
revoke all on function public.finish_race(boolean, int, text, int, int, int, numeric), public.buy_upgrade(text, text) from public, anon;
grant execute on function public.finish_race(boolean, int, text, int, int, int, numeric), public.buy_upgrade(text, text) to authenticated;

-- how many accounts were made, and from where (only a scrambled address, kept for a day)
create table game.signups (at timestamptz not null default now(), who text not null);
alter table game.signups enable row level security;
revoke all on game.signups from public, anon, authenticated;
create index signups_at on game.signups (at);
create function public.may_sign_up(p_who text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7411);
  delete from game.signups where at < now() - interval '1 day';
  if (select count(*) from game.signups where at > now() - interval '1 hour' and who = p_who) >= 8 or (select count(*) from game.signups) >= 500 then return false; end if;
  insert into game.signups (who) values (p_who);
  return true;
end $$;
revoke all on function public.may_sign_up(text) from public, anon, authenticated;
grant execute on function public.may_sign_up(text) to service_role;
