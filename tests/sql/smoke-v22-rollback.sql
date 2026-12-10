-- Run as one database-owner batch after V220. All rows below are synthetic.
-- No real recipient, email delivery, social service or customer QR is used.
-- Never replace ROLLBACK with COMMIT or execute only part of this batch.
begin isolation level repeatable read;
set local lock_timeout='3s';
set local statement_timeout='30s';
set local plpgsql.check_asserts=on;
do $smoke$
declare
 owner_id uuid:=gen_random_uuid(); gid uuid; token uuid; tid uuid; invitation uuid; qr uuid;
 g jsonb; row_data jsonb; prepared jsonb; confirmed jsonb; result jsonb; request jsonb;
 identity_before jsonb; identity_after jsonb; failed boolean; old_attempt uuid;
 saved_role text:=current_setting('role');
begin
 assert to_regprocedure('public.mgk_reserva_envios(text,jsonb)') is not null,'V220 migration missing';
 insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,is_anonymous)
 values(owner_id,'mgk-v22-smoke-'||owner_id||'@example.invalid',now(),'{}','{}',false);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated','session_id',gen_random_uuid())::text,true);
 perform set_config('request.headers','{}',true);
 perform set_config('role','authenticated',true);
 perform public.mgk_negocio('crear',jsonb_build_object('nombre','MGK V22 SYNTHETIC','tema','noche','solicitud',gen_random_uuid()));
 g:=public.mgk_v15_admin('crear_fecha',jsonb_build_object('nombre','SMOKE SENDING','fecha',(current_date+2)::text,
  'inicio','19:00','fin','06:00','copas',1,'bebidas',2,'precio_copas',30,'precio_bebidas',15,'anticipo',0,
  'responsable_tipo','copas','solicitud',gen_random_uuid()));
 gid:=(g->>'id')::uuid; token:=(g->>'token')::uuid;
 select x into row_data from jsonb_array_elements(g->'entradas') x where x->>'responsable'='false' limit 1;
 tid:=(row_data->>'id')::uuid; invitation:=(row_data->>'invitacion')::uuid;
 -- Simulate an old mark only on this newly created synthetic ticket.
 perform set_config('role',saved_role,true);
 update public.entradas set estado_envio_v15='confirmado',enviada=true,fecha_envio=now()-interval '1 day',
  invitado_v15='Synthetic guest',telefono_v15='600000001' where id=tid;
 select jsonb_build_object('id',id,'codigo',codigo,'invitacion',invitacion_v15,'invitado',invitado_v15,
  'telefono',telefono_v15,'utilizada',utilizada,'fecha_acceso',fecha_acceso,'consumidas',consumiciones_utilizadas,
  'ropero_usado',ropero_utilizado,'responsable',responsable_v16,'anulada',anulada)
 into identity_before from public.entradas where id=tid;
 qr:=(identity_before->>'codigo')::uuid;
 perform set_config('role','authenticated',true);
 g:=public.mgk_reserva_envios('ver',jsonb_build_object('grupo',gid));
 select x into row_data from jsonb_array_elements(g->'entradas') x where (x->>'id')::uuid=tid;
 assert row_data->>'envio_estado'='anterior' and row_data->>'envio_confirmado_en' is null,'Old marks must not become verified sends';
 g:=public.mgk_reserva_envios('reactivar',jsonb_build_object('grupo',gid,'entrada',tid,'revision',row_data->>'envio_revision',
  'solicitud',gen_random_uuid(),'motivo','Synthetic failed-send reactivation'));
 select x into row_data from jsonb_array_elements(g->'entradas') x where (x->>'id')::uuid=tid;
 assert row_data->>'envio_estado'='disponible','Owner reactivation failed';
 perform set_config('role','anon',true);
 prepared:=public.mgk_v15_reparto(token,'preparar_envio',jsonb_build_object('entrada',tid,'revision',row_data->>'envio_revision','solicitud',gen_random_uuid()));
 assert prepared->>'estado'='preparada' and prepared->>'bloqueada'='false','Preparation was treated as confirmed';
 assert (prepared->>'invitacion')::uuid=invitation,'Preparation regenerated invitation';
 result:=public.mgk_v15_reparto(token,'ver','{}');
 assert not (result ?| array['total','abonado','pendiente','token','revision']),'Public sending view exposes private balance';
 select x into row_data from jsonb_array_elements(result->'entradas') x where (x->>'id')::uuid=tid;
 assert row_data->>'envio_estado'='preparada' and row_data->>'envio_confirmado_en' is null,'Reading the link confirmed sending';
 request:=jsonb_build_object('entrada',tid,'revision',prepared->>'revision','preparacion',prepared->>'preparacion','solicitud',gen_random_uuid());
 confirmed:=public.mgk_v15_reparto(token,'confirmar_envio',request);
 assert confirmed->>'estado'='confirmada' and not (confirmed ? 'invitacion'),'Explicit confirmation response is incorrect';
 assert public.mgk_v15_reparto(token,'confirmar_envio',request)=confirmed,'Confirmation retry is not idempotent';
 old_attempt:=(prepared->>'preparacion')::uuid;
 perform set_config('role','authenticated',true);
 g:=public.mgk_reserva_envios('ver',jsonb_build_object('grupo',gid));
 select x into row_data from jsonb_array_elements(g->'entradas') x where (x->>'id')::uuid=tid;
 assert row_data->>'envio_confirmacion'='manual_publico' and row_data->>'envio_confirmado_en' is not null,'Manual evidence missing';
 g:=public.mgk_reserva_envios('reactivar',jsonb_build_object('grupo',gid,'entrada',tid,'revision',row_data->>'envio_revision',
  'solicitud',gen_random_uuid(),'motivo','Synthetic second attempt'));
 select x into row_data from jsonb_array_elements(g->'entradas') x where (x->>'id')::uuid=tid;
 perform set_config('role','anon',true);
 failed:=false;
 begin perform public.mgk_v15_reparto(token,'confirmar_envio',request);
 exception when others then if sqlerrm not like '%intento de envío cambió%' then raise; end if; failed:=true; end;
 assert failed,'Old confirmation replay survived reactivation';
 prepared:=public.mgk_v15_reparto(token,'preparar_envio',jsonb_build_object('entrada',tid,'revision',row_data->>'envio_revision','solicitud',gen_random_uuid()));
 assert (prepared->>'invitacion')::uuid=invitation and (prepared->>'preparacion')::uuid<>old_attempt,'Reactivation changed QR or reused old attempt';
 perform public.mgk_v15_reparto(token,'confirmar_envio',jsonb_build_object('entrada',tid,'revision',prepared->>'revision',
  'preparacion',prepared->>'preparacion','solicitud',gen_random_uuid()));
 perform set_config('role',saved_role,true);
 select jsonb_build_object('id',id,'codigo',codigo,'invitacion',invitacion_v15,'invitado',invitado_v15,
  'telefono',telefono_v15,'utilizada',utilizada,'fecha_acceso',fecha_acceso,'consumidas',consumiciones_utilizadas,
  'ropero_usado',ropero_utilizado,'responsable',responsable_v16,'anulada',anulada)
 into identity_after from public.entradas where id=tid;
 assert identity_before=identity_after,'Sending operations changed QR, assignment or usage';
 assert (select count(*) from mgk_private.envios_auditoria_v220 where entrada_id=tid)=6,'Sending audit/idempotency count is wrong';
 perform set_config('role','authenticated',true);
 result:=public.mgk_validar_auto(qr,'entrada'); assert result->>'estado'='VALIDA','Reactivated synthetic QR no longer works';
 result:=public.mgk_validar_auto(qr,'entrada'); assert result->>'estado'='DUPLICADA','Same synthetic QR was admitted twice';
 g:=public.mgk_reserva_envios('ver',jsonb_build_object('grupo',gid));
 select x into row_data from jsonb_array_elements(g->'entradas') x where (x->>'id')::uuid=tid;
 assert row_data->>'envio_estado'='utilizada' and row_data->>'envio_confirmado_en' is not null,'Admission erased manual sending evidence';
 failed:=false;
 begin perform public.mgk_reserva_envios('reactivar',jsonb_build_object('grupo',gid,'entrada',tid,'revision',row_data->>'envio_revision',
  'solicitud',gen_random_uuid(),'motivo','Synthetic used-entry rejection'));
 exception when others then if sqlerrm not like '%ya se utilizó%' then raise; end if; failed:=true; end;
 assert failed,'Owner reactivated an already used ticket';
 perform set_config('role',saved_role,true);
end $smoke$;
rollback;
select 'OK: V22 synthetic preparation/manual-confirmation/reactivation/privacy/identity assertions passed; transaction rolled back' as result;
