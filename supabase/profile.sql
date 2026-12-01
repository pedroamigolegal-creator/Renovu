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
