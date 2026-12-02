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
