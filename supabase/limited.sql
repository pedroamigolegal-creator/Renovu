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

-- faz a API enxergar as colunas/funções novas na hora
notify pgrst, 'reload schema';
