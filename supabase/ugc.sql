-- =====================================================================
-- Renovu – UGC (itens criados na aba Create > UGC) + Inventário + Compra
-- Rode DEPOIS do schema.sql:  Supabase → SQL Editor → New query → Run
-- (pode rodar mais de uma vez sem problema)
--
-- IMPORTANTE: crie a conta com o username  Renovu  antes de qualquer outra
-- pessoa. Só essa conta consegue criar UGC (a checagem é feita no banco).
-- =====================================================================

create table if not exists public.ugc_items (
  id           bigint generated always as identity primary key,
  name         text    not null check (char_length(name) between 3 and 50),
  description  text    not null default '' check (char_length(description) <= 1000),
  kind         text    not null check (kind in ('hat', 'hair', 'face', 'neck', 'back')),
  price        integer not null default 0 check (price between 0 and 1000000),
  thumb        text    not null,              -- miniatura (data URL)
  mesh         jsonb   not null,              -- modelo já ajustado ao personagem
  texture      text,                          -- textura corrigida (data URL)
  creator_id   uuid    not null references public.profiles(id),
  creator_name text    not null,
  sold         integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.inventory (
  user_id     uuid   not null references public.profiles(id)  on delete cascade,
  item_id     bigint not null references public.ugc_items(id) on delete cascade,
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

alter table public.ugc_items enable row level security;
alter table public.inventory enable row level security;

drop policy if exists "ugc: todo mundo logado ve" on public.ugc_items;
create policy "ugc: todo mundo logado ve"
  on public.ugc_items for select to authenticated using (true);

drop policy if exists "inventory: ver o proprio" on public.inventory;
create policy "inventory: ver o proprio"
  on public.inventory for select to authenticated using (auth.uid() = user_id);

-- leitura apenas; qualquer escrita passa pelas funções abaixo
revoke all on public.ugc_items from anon, authenticated;
revoke all on public.inventory from anon, authenticated;
grant select on public.ugc_items to authenticated;
grant select on public.inventory to authenticated;

-- ---------- criar UGC: SÓ a conta "Renovu" ----------------------------
create or replace function public.create_ugc(
  p_name text, p_description text, p_kind text, p_price integer,
  p_thumb text, p_mesh jsonb, p_texture text
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  me   public.profiles;
  newid bigint;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null or lower(me.username) <> 'renovu' then
    raise exception 'Only the Renovu account can create UGC';
  end if;
  if p_name is null or char_length(trim(p_name)) < 3 or char_length(p_name) > 50 then
    raise exception 'Name must have 3 to 50 characters';
  end if;
  if p_price is null or p_price < 0 or p_price > 1000000 then
    raise exception 'Invalid price';
  end if;
  if char_length(coalesce(p_texture, '')) > 3000000 or char_length(p_mesh::text) > 3000000 then
    raise exception 'Files are too large';
  end if;

  insert into public.ugc_items (name, description, kind, price, thumb, mesh, texture, creator_id, creator_name)
  values (trim(p_name), coalesce(p_description, ''), p_kind, p_price, p_thumb, p_mesh, p_texture, me.id, me.username)
  returning id into newid;

  -- vai direto para o inventário de quem criou
  insert into public.inventory (user_id, item_id) values (me.id, newid);
  return newid;
end;
$$;

-- ---------- comprar com Robux -----------------------------------------
create or replace function public.buy_item(p_item bigint)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  it public.ugc_items;
  bal integer;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into it from public.ugc_items where id = p_item;
  if it.id is null then raise exception 'Item not found'; end if;
  if exists (select 1 from public.inventory where user_id = auth.uid() and item_id = p_item) then
    raise exception 'You already own this item';
  end if;
  select robux into bal from public.profiles where id = auth.uid() for update;
  if bal < it.price then raise exception 'Not enough R$'; end if;

  update public.profiles set robux = robux - it.price where id = auth.uid();
  insert into public.inventory (user_id, item_id) values (auth.uid(), p_item);
  update public.ugc_items set sold = sold + 1 where id = p_item;
  return bal - it.price;
end;
$$;

-- ---------- donos do item (aba Owners) --------------------------------
create or replace function public.item_owners(p_item bigint)
returns table (user_number bigint, username text)
language sql
security definer
set search_path = public
stable
as $$
  select p.user_number, p.username
  from public.inventory i join public.profiles p on p.id = i.user_id
  where i.item_id = p_item
  order by i.acquired_at
  limit 100;
$$;

grant execute on function public.create_ugc(text, text, text, integer, text, jsonb, text) to authenticated;
grant execute on function public.buy_item(bigint)    to authenticated;
grant execute on function public.item_owners(bigint) to authenticated;
