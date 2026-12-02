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
