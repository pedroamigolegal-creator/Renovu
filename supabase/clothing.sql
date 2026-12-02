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
