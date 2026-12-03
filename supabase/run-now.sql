-- Renovu: "Last Online" no perfil. Pode rodar de novo sem problema.
alter table public.profiles add column if not exists last_online timestamptz default now();

create or replace function public.touch_online()
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles set last_online = now() where id = auth.uid();
$$;

revoke all on function public.touch_online() from public;
grant execute on function public.touch_online() to authenticated;

-- Inventário público: qualquer logado pode ver o inventário de outra pessoa (como no Roblox).
drop policy if exists "inventory: ver todos" on public.inventory;
create policy "inventory: ver todos"
  on public.inventory for select to authenticated using (true);
-- Renovu: atualizar a miniatura de itens já publicados (botão "Refresh thumbnails" em Develop).
-- Pode rodar de novo sem problema.
create or replace function public.set_ugc_thumb(p_id bigint, p_thumb text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_thumb is null or char_length(p_thumb) < 100 or char_length(p_thumb) > 600000 then
    raise exception 'Invalid thumbnail';
  end if;
  update public.ugc_items set thumb = p_thumb, updated_at = now()
   where id = p_id and creator_id = auth.uid();
  if not found then raise exception 'Item not found'; end if;
end;
$$;

revoke all on function public.set_ugc_thumb(bigint, text) from public;
grant execute on function public.set_ugc_thumb(bigint, text) to authenticated;
-- Renovu: 100 Robux ao criar a conta + pagamento diário do Builders Club (Robux e Tix).
-- Pode rodar de novo sem problema.

-- contas novas começam com 100 Robux (contas antigas não mudam)
alter table public.profiles alter column robux set default 100;
alter table public.profiles add column if not exists last_stipend date;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, username, birthday, gender, robux)
  values (
    new.id,
    new.raw_user_meta_data ->> 'username',
    nullif(new.raw_user_meta_data ->> 'birthday', '')::date,
    nullif(new.raw_user_meta_data ->> 'gender', '')::smallint,
    100
  );
  return new;
end;
$$;

-- Pagamento diário do Builders Club: BC 15 R$ / TBC 35 R$ / OBC 60 R$ por dia
-- e Tix na proporção 10 Tix para 1 R$ (150 / 350 / 600). Paga no máximo 1 vez por dia (UTC).
-- Quem entra no site chama isto sozinho; quem não é membro não recebe nada.
create or replace function public.claim_stipend()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  me    public.profiles;
  t     text;
  r     integer;
  today date := (now() at time zone 'utc')::date;
begin
  select * into me from public.profiles where id = auth.uid() for update;
  if me.id is null then return json_build_object('robux', 0, 'tix', 0); end if;
  t := me.settings ->> 'bc';
  if t is null or t not in ('bc', 'tbc', 'obc') then return json_build_object('robux', 0, 'tix', 0); end if;
  if me.last_stipend is not null and me.last_stipend >= today then return json_build_object('robux', 0, 'tix', 0); end if;
  r := case t when 'bc' then 15 when 'tbc' then 35 else 60 end;
  update public.profiles
     set robux = robux + r, tix = tix + r * 10, last_stipend = today
   where id = auth.uid();
  return json_build_object('robux', r, 'tix', r * 10, 'tier', t);
end;
$$;

revoke all on function public.claim_stipend() from public;
grant execute on function public.claim_stipend() to authenticated;
-- Renovu: roupas (shirt, tshirt, pants) liberadas para TODOS; UGC 3D (chapéu, cabelo, rosto, pescoço, costas)
-- continua só para a conta "Renovu". Pode rodar de novo sem problema.
drop function if exists public.create_ugc(text, text, text, integer, text, jsonb, text);
drop function if exists public.create_ugc(text, text, text, integer, text, jsonb, text, text);
create or replace function public.create_ugc(
  p_name text, p_description text, p_kind text, p_price integer,
  p_thumb text, p_mesh jsonb, p_texture text, p_script text default null
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  me       public.profiles;
  newid    bigint;
  is_cloth boolean;
  is_owner boolean;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then
    raise exception 'You need to be logged in';
  end if;
  if p_kind is null or p_kind not in ('hat', 'hair', 'face', 'neck', 'back', 'shirt', 'tshirt', 'pants') then
    raise exception 'Invalid item type';
  end if;
  is_cloth := p_kind in ('shirt', 'tshirt', 'pants');
  is_owner := lower(me.username) = 'renovu';
  if not is_cloth and not is_owner then
    raise exception 'Only the Renovu account can create UGC';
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
  if not is_cloth and (p_mesh is null or p_mesh->>'v' is null) then
    raise exception 'Model data is missing';
  end if;
  if is_cloth and coalesce(p_texture, '') = '' then
    raise exception 'Clothing image is missing';
  end if;
  if char_length(coalesce(p_script, '')) > 20000 then
    raise exception 'Script is too long (20,000 characters max)';
  end if;

  insert into public.ugc_items (name, description, kind, price, thumb, mesh, texture, script, creator_id, creator_name)
  values (trim(p_name), coalesce(p_description, ''), p_kind, p_price, p_thumb,
          case when is_cloth then '{}'::jsonb else coalesce(p_mesh, '{}'::jsonb) end, p_texture,
          case when is_cloth then null else nullif(p_script, '') end,      -- roupa não tem script
          me.id, me.username)
  returning id into newid;

  -- vai direto para o inventário de quem criou
  insert into public.inventory (user_id, item_id) values (me.id, newid);
  return newid;
end;
$$;

grant execute on function public.create_ugc(text, text, text, integer, text, jsonb, text, text) to authenticated;


-- ===== limited.sql =====
-- Renovu: Limited, Limited Unique (cópias numeradas) e "sai de venda em X dias".
-- Rode no Supabase: SQL Editor -> New query -> Run. Pode rodar de novo sem problema.
--
--  limited = 'none' | 'limited' | 'unique'   (só a conta Renovu define; só antes da primeira venda)
--  stock   = nº de cópias do Limited Unique (some quando acabar: "Sold Out")
--  sale_ends = data em que o item sai de venda sozinho (o banco confere na hora da compra)
--  inventory.serial = número da cópia (#1, #2...) de quem comprou um Limited Unique

alter table public.ugc_items add column if not exists limited text not null default 'none';
alter table public.ugc_items add column if not exists stock integer;
alter table public.ugc_items add column if not exists sale_ends timestamptz;
alter table public.inventory add column if not exists serial integer;

alter table public.ugc_items drop constraint if exists ugc_items_limited_check;
alter table public.ugc_items add constraint ugc_items_limited_check check (limited in ('none', 'limited', 'unique'));
alter table public.ugc_items drop constraint if exists ugc_items_stock_check;
alter table public.ugc_items add constraint ugc_items_stock_check check (stock is null or stock between 1 and 1000000);

-- ---------- opções de venda (só o criador do item) ----------
--  p_limited / p_stock : null = não mexe. Só a conta Renovu e só se ninguém comprou ainda.
--  p_days              : null = não mexe, 0 = tira a data, N = sai de venda daqui a N dias (1 a 3650)
create or replace function public.set_sale_options(
  p_id bigint, p_limited text default null, p_stock integer default null, p_days integer default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles;
  it public.ugc_items;
  lim text;
  stk integer;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then raise exception 'You need to be logged in'; end if;
  select * into it from public.ugc_items where id = p_id and creator_id = auth.uid() for update;
  if it.id is null then raise exception 'Item not found'; end if;

  if p_limited is not null then
    if p_limited not in ('none', 'limited', 'unique') then raise exception 'Invalid collectible type'; end if;
    if p_limited <> it.limited or (p_limited = 'unique' and p_stock is distinct from it.stock) then
      if lower(me.username) <> 'renovu' then raise exception 'Only the Renovu account can make Limited items'; end if;
      if it.sold > 0 then raise exception 'The collectible type cannot change after the first sale'; end if;
    end if;
    lim := p_limited;
    stk := case when p_limited = 'unique' then p_stock else null end;
    if lim = 'unique' and (stk is null or stk < 1 or stk > 1000000) then
      raise exception 'Limited Unique needs a number of copies (1 to 1,000,000)';
    end if;
    update public.ugc_items set limited = lim, stock = stk, updated_at = now() where id = p_id;
  end if;

  if p_days is not null then
    if p_days < 0 or p_days > 3650 then raise exception 'Days must be between 1 and 3650 (0 removes the date)'; end if;
    update public.ugc_items
       set sale_ends = case when p_days = 0 then null else now() + make_interval(days => p_days) end,
           updated_at = now()
     where id = p_id;
  end if;
end;
$$;

-- ---------- comprar: respeita data de fim, estoque e dá o número da cópia ----------
drop function if exists public.buy_item(bigint);
create or replace function public.buy_item(p_item bigint)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  it  public.ugc_items;
  bal integer;
  ser integer;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into it from public.ugc_items where id = p_item for update;        -- trava: duas compras não pegam a mesma cópia
  if it.id is null then raise exception 'Item not found'; end if;
  if it.price is null then raise exception 'This item is off sale'; end if;
  if it.sale_ends is not null and it.sale_ends <= now() then raise exception 'This item is no longer on sale'; end if;
  if it.limited = 'unique' and it.stock is not null and it.sold >= it.stock then raise exception 'This item is sold out'; end if;
  if exists (select 1 from public.inventory where user_id = auth.uid() and item_id = p_item) then
    raise exception 'You already own this item';
  end if;
  select robux into bal from public.profiles where id = auth.uid() for update;
  if bal < it.price then raise exception 'Not enough R$'; end if;

  ser := case when it.limited = 'unique' then it.sold + 1 else null end;
  update public.profiles set robux = robux - it.price where id = auth.uid();
  insert into public.inventory (user_id, item_id, serial) values (auth.uid(), p_item, ser);
  update public.ugc_items set sold = sold + 1 where id = p_item;
  return bal - it.price;
end;
$$;

-- ---------- donos do item (agora com o número da cópia) ----------
drop function if exists public.item_owners(bigint);
create or replace function public.item_owners(p_item bigint)
returns table (user_number bigint, username text, serial integer)
language sql
security definer
set search_path = public
stable
as $$
  select p.user_number, p.username, i.serial
  from public.inventory i join public.profiles p on p.id = i.user_id
  where i.item_id = p_item
  order by i.acquired_at
  limit 100;
$$;

-- a tabela só libera colunas públicas para leitura (o script fica escondido): libera as novas
grant select (limited, stock, sale_ends) on public.ugc_items to authenticated;
grant select (serial) on public.inventory to authenticated;

grant execute on function public.set_sale_options(bigint, text, integer, integer) to authenticated;
grant execute on function public.buy_item(bigint) to authenticated;
grant execute on function public.item_owners(bigint) to authenticated;

notify pgrst, 'reload schema';
