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
