-- =====================================================================
-- Renovu – Creator: roupas (Shirt / T-Shirt / Pants), excluir item,
-- Off Sale (preço vazio), script opcional, comentários e gêneros.
-- Rode DEPOIS do schema.sql e do ugc.sql:  Supabase → SQL Editor → New query → Run
-- (pode rodar mais de uma vez sem problema)
-- =====================================================================

-- ---------- colunas novas ------------------------------------------------
alter table public.ugc_items add column if not exists script      text;                              -- script opcional (só o criador lê)
alter table public.ugc_items add column if not exists comments_on boolean not null default false;    -- "Allow Comments"
alter table public.ugc_items add column if not exists genres      text[]  not null default '{all}';  -- "Genre"

-- preço vazio (NULL) = fora de venda (Off Sale)
alter table public.ugc_items alter column price drop not null;
alter table public.ugc_items alter column price drop default;

-- tipos: acessórios 3D + roupas
alter table public.ugc_items drop constraint if exists ugc_items_kind_check;
alter table public.ugc_items add constraint ugc_items_kind_check
  check (kind in ('hat', 'hair', 'face', 'neck', 'back', 'shirt', 'tshirt', 'pants'));

-- o script não aparece para os outros: leitura só das colunas públicas
revoke select on public.ugc_items from authenticated;
grant select (id, name, description, kind, price, thumb, mesh, texture, creator_id, creator_name,
              sold, created_at, updated_at, comments_on, genres)
  on public.ugc_items to authenticated;

-- ---------- criar item (acessório 3D ou roupa): SÓ a conta "Renovu" ----------
-- Para liberar roupas para todo mundo, troque a checagem de "renovu" abaixo.
drop function if exists public.create_ugc(text, text, text, integer, text, jsonb, text);
drop function if exists public.create_ugc(text, text, text, integer, text, jsonb, text, text);
drop function if exists public.update_ugc(bigint, text, text, integer, boolean, text[]);
create or replace function public.create_ugc(
  p_name text, p_description text, p_kind text, p_price integer,
  p_thumb text, p_mesh jsonb, p_texture text, p_script text default null
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  me    public.profiles;
  newid bigint;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null or lower(me.username) <> 'renovu' then
    raise exception 'Only the Renovu account can create items';
  end if;
  if p_kind is null or p_kind not in ('hat', 'hair', 'face', 'neck', 'back', 'shirt', 'tshirt', 'pants') then
    raise exception 'Invalid item type';
  end if;
  if p_name is null or char_length(trim(p_name)) < 3 or char_length(p_name) > 50 then
    raise exception 'Name must have 3 to 50 characters';
  end if;
  if p_price is not null and (p_price < 0 or p_price > 1000000) then
    raise exception 'Invalid price';
  end if;
  if char_length(coalesce(p_texture, '')) > 3000000 or char_length(coalesce(p_mesh::text, '')) > 3000000 then
    raise exception 'Files are too large';
  end if;
  if p_kind in ('hat', 'hair', 'face', 'neck', 'back') and (p_mesh is null or p_mesh->>'v' is null) then
    raise exception 'Model data is missing';
  end if;
  if p_kind in ('shirt', 'tshirt', 'pants') and coalesce(p_texture, '') = '' then
    raise exception 'Clothing image is missing';
  end if;
  if char_length(coalesce(p_script, '')) > 20000 then
    raise exception 'Script is too long (20,000 characters max)';
  end if;

  insert into public.ugc_items (name, description, kind, price, thumb, mesh, texture, script, creator_id, creator_name)
  values (trim(p_name), coalesce(p_description, ''), p_kind, p_price, p_thumb, coalesce(p_mesh, '{}'::jsonb), p_texture,
          nullif(p_script, ''), me.id, me.username)
  returning id into newid;

  -- vai direto para o inventário de quem criou
  insert into public.inventory (user_id, item_id) values (me.id, newid);
  return newid;
end;
$$;

-- ---------- configurar (nome, descrição, preço, comentários, gêneros, script) ----------
create or replace function public.update_ugc(
  p_id bigint, p_name text, p_description text, p_price integer,
  p_comments boolean, p_genres text[], p_script text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_name is null or char_length(trim(p_name)) < 3 or char_length(p_name) > 50 then
    raise exception 'Name must have 3 to 50 characters';
  end if;
  if p_price is not null and (p_price < 0 or p_price > 1000000) then
    raise exception 'Invalid price';
  end if;
  if char_length(coalesce(p_description, '')) > 1000 then
    raise exception 'Description is too long';
  end if;
  if char_length(coalesce(p_script, '')) > 20000 then
    raise exception 'Script is too long (20,000 characters max)';
  end if;
  update public.ugc_items
     set name        = trim(p_name),
         description = coalesce(p_description, ''),
         price       = p_price,                       -- NULL = Off Sale
         comments_on = coalesce(p_comments, false),
         genres      = case when p_genres is null or cardinality(p_genres) = 0 then '{all}' else p_genres end,
         script      = case when p_script is null then script else nullif(p_script, '') end,   -- NULL = não mexe
         updated_at  = now()
   where id = p_id and creator_id = auth.uid();
  if not found then raise exception 'Item not found'; end if;
end;
$$;

-- ---------- excluir item (some do catálogo e do inventário de todos) ----------
create or replace function public.delete_ugc(p_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.ugc_items where id = p_id and creator_id = auth.uid();
  if not found then raise exception 'Item not found'; end if;
end;
$$;

-- ---------- ler o script (só o criador) ----------
create or replace function public.my_ugc_script(p_id bigint)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select script from public.ugc_items where id = p_id and creator_id = auth.uid();
$$;

-- ---------- comprar: item Off Sale não pode ser comprado ----------
create or replace function public.buy_item(p_item bigint)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  it  public.ugc_items;
  bal integer;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into it from public.ugc_items where id = p_item;
  if it.id is null then raise exception 'Item not found'; end if;
  if it.price is null then raise exception 'This item is off sale'; end if;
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

grant execute on function public.create_ugc(text, text, text, integer, text, jsonb, text, text) to authenticated;
grant execute on function public.update_ugc(bigint, text, text, integer, boolean, text[], text) to authenticated;
grant execute on function public.delete_ugc(bigint)       to authenticated;
grant execute on function public.my_ugc_script(bigint)    to authenticated;
grant execute on function public.buy_item(bigint)         to authenticated;
