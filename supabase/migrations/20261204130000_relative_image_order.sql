create or replace function public.move_topic_image_relative(target_topic_id uuid,moved_image_id uuid,anchor_image_id uuid,insert_before boolean)
returns void language plpgsql set search_path = '' as $$
declare ordered_ids uuid[]; anchor_index integer;
begin
 -- Lock the parent to serialize moves made in different tabs or devices.
 perform 1 from public.topics t
 join public.chapters c on c.id=t.chapter_id and c.user_id=t.user_id and c.trash_id is null
 join public.modules m on m.id=c.module_id and m.user_id=c.user_id and m.trash_id is null
 where t.id=target_topic_id and t.user_id=(select auth.uid()) and t.trash_id is null for update of t;
 if not found then raise exception 'Temat jest niedostępny.'; end if;
 if moved_image_id=anchor_image_id or insert_before is null then raise exception 'Nieprawidłowe zdjęcie docelowe.'; end if;
 perform 1 from public.topic_images i where i.id=moved_image_id and i.topic_id=target_topic_id and i.user_id=(select auth.uid()) and i.trash_id is null;
 if not found then raise exception 'Zdjęcie jest niedostępne.'; end if;
 select array_agg(i.id order by i.position,i.id) into ordered_ids from public.topic_images i
 where i.topic_id=target_topic_id and i.user_id=(select auth.uid()) and i.trash_id is null and i.id<>moved_image_id;
 anchor_index:=array_position(ordered_ids,anchor_image_id);
 if anchor_index is null then raise exception 'Zdjęcie docelowe jest niedostępne.'; end if;
 if not insert_before then anchor_index:=anchor_index+1; end if;
 ordered_ids:=coalesce(ordered_ids[1:anchor_index-1],'{}'::uuid[]) || array[moved_image_id] || coalesce(ordered_ids[anchor_index:cardinality(ordered_ids)],'{}'::uuid[]);
 update public.topic_images i set position=ordered.ordinality
 from unnest(ordered_ids) with ordinality as ordered(id,ordinality)
 where i.id=ordered.id and i.topic_id=target_topic_id and i.user_id=(select auth.uid()) and i.trash_id is null;
end;
$$;
revoke all on function public.move_topic_image_relative(uuid,uuid,uuid,boolean) from public,anon;
grant execute on function public.move_topic_image_relative(uuid,uuid,uuid,boolean) to authenticated,service_role;
