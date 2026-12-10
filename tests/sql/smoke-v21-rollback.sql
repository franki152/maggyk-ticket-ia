-- Run as one database-owner batch after all migrations through V21.
-- Uses a synthetic confirmed owner, business, reservations and QR only.
-- No email delivery, real login, payment charge or customer QR is involved.
-- Never replace ROLLBACK with COMMIT or execute only part of this batch.
begin isolation level repeatable read;
set local lock_timeout='3s';
set local statement_timeout='30s';
set local plpgsql.check_asserts=on;
do $smoke$
declare
 owner_id uuid:=gen_random_uuid(); group_a jsonb; group_b jsonb; result jsonb;
 source_own jsonb; source_token uuid; main_token uuid; source_qr uuid;
 source_id uuid; main_id uuid; source_own_id uuid; merge_request uuid:=gen_random_uuid();
 request jsonb; fingerprint text; fingerprint_after text; saved_role text:=current_setting('role');
begin
 assert to_regprocedure('public.mgk_reserva_editar(text,jsonb)') is not null,'V21 migration missing';
 insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,is_anonymous)
 values(owner_id,'mgk-v21-smoke-'||owner_id||'@example.invalid',now(),'{}','{}',false);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated','session_id',gen_random_uuid())::text,true);
 perform set_config('request.headers','{}',true);
 perform set_config('role','authenticated',true);
 perform public.mgk_negocio('crear',jsonb_build_object('nombre','MGK V21 SYNTHETIC','tema','noche','solicitud',gen_random_uuid()));
 group_a:=public.mgk_v15_admin('crear_fecha',jsonb_build_object('nombre','SMOKE MAIN','fecha',(current_date+2)::text,
  'inicio','19:00','fin','06:00','copas',2,'bebidas',0,'precio_copas',30,'precio_bebidas',15,'anticipo',10,
  'responsable_tipo','copas','solicitud',gen_random_uuid()));
 group_b:=public.mgk_v15_admin('crear_fecha',jsonb_build_object('nombre','SMOKE SOURCE','fecha',(current_date+2)::text,
  'inicio','19:00','fin','06:00','copas',0,'bebidas',2,'precio_copas',30,'precio_bebidas',15,'anticipo',0,
  'responsable_tipo','bebidas','solicitud',gen_random_uuid()));
 main_id:=(group_a->>'id')::uuid; source_id:=(group_b->>'id')::uuid;
 main_token:=(group_a->>'token')::uuid; source_token:=(group_b->>'token')::uuid;
 source_own_id:=(group_b#>>'{entradas,0,id}')::uuid;
 perform set_config('role','anon',true);
 source_own:=public.mgk_v15_reparto(source_token,'mi_entrada','{}');
 result:=public.mgk_v15_ticket((source_own->>'invitacion')::uuid);
 source_qr:=(result->>'codigo')::uuid;
 perform set_config('role','authenticated',true);
 result:=public.mgk_validar_auto(source_qr,'entrada'); assert result->>'estado'='VALIDA','Synthetic unpaid admission failed';
 group_b:=public.mgk_reserva_editar('ver',jsonb_build_object('grupo',source_id));
 perform set_config('role',saved_role,true);
 select md5(jsonb_agg(jsonb_build_object('id',id,'codigo',codigo,'invitacion',invitacion_v15,
  'utilizada',utilizada,'fecha_acceso',fecha_acceso,'envio',estado_envio_v15,'enviada',enviada,
  'consumidas',consumiciones_utilizadas,'ropero_usado',ropero_utilizado) order by id)::text)
 into fingerprint from public.entradas where grupo_v15 in (main_id,source_id);
 perform set_config('role','authenticated',true);
 request:=jsonb_build_object('grupo',main_id,'origen',source_id,'revision',group_a->>'revision',
  'revision_origen',group_b->>'revision','solicitud',merge_request);
 result:=public.mgk_reserva_editar('fusionar',request);
 assert jsonb_array_length(result->'entradas')=4 and result->>'total'='90.00' and result->>'abonado'='10.00','Synthetic merge totals wrong';
 assert (select count(*)=1 from jsonb_array_elements(result->'entradas') e where e->>'responsable'='true'),'Merge has multiple responsible tickets';
 group_a:=public.mgk_reserva_editar('fusionar',request);
 assert jsonb_array_length(group_a->'entradas')=4,'Merge retry duplicated tickets';
 request:=jsonb_build_object('grupo',main_id,'revision',group_a->>'revision','solicitud',gen_random_uuid(),
  'abonado',25,'motivo','Synthetic absolute correction');
 result:=public.mgk_reserva_editar('editar',request);
 assert (result->>'abonado')::numeric=25 and (result->>'pendiente')::numeric=65,'Absolute correction wrong';
 result:=public.mgk_reserva_editar('editar',request); assert (result->>'abonado')::numeric=25,'Correction repeated credit';
 perform set_config('role','anon',true);
 result:=public.mgk_v15_reparto(source_token,'ver','{}');
 assert jsonb_array_length(result->'entradas')=2,'Old source link expanded beyond its original scope';
 assert (result->>'entrada_propia')::uuid=source_own_id,'Source own-ticket link changed';
 assert not (result ?| array['total','abonado','pendiente','token','revision']),'Public link exposes private balance/revision';
 assert (public.mgk_v15_reparto(source_token,'mi_entrada','{}')->>'invitacion')=source_own->>'invitacion','Source own QR was regenerated';
 assert jsonb_array_length(public.mgk_v15_reparto(main_token,'ver','{}')->'entradas')=4,'Main link missing source tickets';
 perform set_config('role',saved_role,true);
 select md5(jsonb_agg(jsonb_build_object('id',id,'codigo',codigo,'invitacion',invitacion_v15,
  'utilizada',utilizada,'fecha_acceso',fecha_acceso,'envio',estado_envio_v15,'enviada',enviada,
  'consumidas',consumiciones_utilizadas,'ropero_usado',ropero_utilizado) order by id)::text)
 into fingerprint_after from public.entradas where grupo_v15=main_id;
 assert fingerprint=fingerprint_after,'An existing QR, use or distribution state changed';
 assert (select sum(importe) from mgk_private.pagos_v15 where grupo_id in (main_id,source_id))=10,'Historical payment was rewritten';
 assert (select sum(ajuste_abonado) from mgk_private.reserva_cambios_v210 where grupo_id=main_id)=15,'Correction audit missing';
end $smoke$;
rollback;
select 'OK: V21 synthetic merge/edit/link/privacy/identity assertions passed; transaction rolled back' as result;
