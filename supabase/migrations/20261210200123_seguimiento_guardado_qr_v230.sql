create table mgk_private.qr_guardado_v230(
 entrada_id uuid primary key references public.entradas(id),
 solicitado_en timestamptz not null default now()
);
alter table mgk_private.qr_guardado_v230 enable row level security;
revoke all on mgk_private.qr_guardado_v230 from public,anon,authenticated;
create function mgk_private.qr_guardado_registrar_v230(p_token uuid) returns boolean
language plpgsql security definer set search_path='' as $f$
declare tid uuid;
begin
 select t.id into tid from public.entradas t join mgk_private.grupos_v15 g on g.id=t.grupo_v15 join public.eventos e on e.id=t.evento_id
 where t.invitacion_v15=p_token and t.anulada is not true and t.utilizada is not true and g.cancelada_en is null and e.activo is true;
 if tid is null then return false; end if;
 insert into mgk_private.qr_guardado_v230(entrada_id) values(tid) on conflict do nothing;
 return true;
end $f$;
create function public.mgk_ticket_guardado(p_token uuid) returns boolean language sql security invoker set search_path='' as $$select mgk_private.qr_guardado_registrar_v230(p_token)$$;
revoke all on function mgk_private.qr_guardado_registrar_v230(uuid),public.mgk_ticket_guardado(uuid) from public,anon,authenticated;
grant execute on function mgk_private.qr_guardado_registrar_v230(uuid),public.mgk_ticket_guardado(uuid) to anon,authenticated;
CREATE OR REPLACE FUNCTION mgk_private.envio_ficha_v220(t entradas)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with estado as (
  select t.responsable_v16 or exists(select 1 from mgk_private.grupos_v15 g where g.entrada_propia_enlace=t.id) as personal,
   case when t.estado_envio_v15='confirmado' and t.envio_confirmado_en_v220 is not null then 'confirmado'
    when t.estado_envio_v15='confirmado' then 'anterior' else t.estado_envio_v15 end as envio
 ), visible as (
  select *,case when t.anulada is true then 'anulada' when t.utilizada is true then 'utilizada' when personal then 'personal'
   when envio='confirmado' then 'confirmada' when envio='anterior' then 'anterior'
   when envio='preparado' then 'preparada' else 'disponible' end as estado from estado
 ) select jsonb_build_object('envio',envio,'envio_estado',estado,'envio_revision',t.envio_revision_v220,
  'envio_etiqueta',case estado when 'anulada' then 'Anulada' when 'utilizada' then 'QR utilizado' when 'personal' then 'Entrada personal'
   when 'confirmada' then 'Marcada como enviada' when 'anterior' then 'Sin confirmar (anterior)'
   when 'preparada' then 'Preparada · sin confirmar' else 'Disponible' end,
  'envio_preparado_en',t.envio_preparado_en_v220,'envio_confirmado_en',t.envio_confirmado_en_v220,
  'envio_confirmacion',t.envio_confirmacion_v220,
  'qr_guardado_en',(select solicitado_en from mgk_private.qr_guardado_v230 where entrada_id=t.id),
  'puede_reactivar',not personal and t.anulada is not true and t.utilizada is not true and envio in ('preparado','confirmado','anterior'),
  'puede_confirmar',not personal and t.anulada is not true and t.utilizada is not true and envio<>'confirmado') from visible
$function$
;

