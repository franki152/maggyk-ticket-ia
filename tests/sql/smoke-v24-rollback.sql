-- Execute the whole batch as database owner after V240. Every ticket is synthetic.
-- No real QR is scanned and no person or external messaging service is contacted.
-- Never replace ROLLBACK with COMMIT or run fragments from this file.
begin isolation level repeatable read;
set local lock_timeout='3s';
set local statement_timeout='30s';
set local plpgsql.check_asserts=on;
do $smoke$
declare
 owner_id uuid:=gen_random_uuid(); gid uuid; token uuid; tid uuid; invitation uuid; qr uuid;
 own_id uuid; own_invitation uuid; own_nonce uuid; old_nonce uuid;
 g jsonb; row_data jsonb; own_row jsonb; prepared jsonb; result jsonb;
 prepare_request jsonb; confirm_request jsonb; accept_request jsonb; reset_request jsonb;
 identity_before jsonb; identity_after jsonb; failed boolean;
 saved_role text:=current_setting('role');
begin
 assert to_regprocedure('public.mgk_ticket_recepcion(uuid,text,jsonb)') is not null,'V240 migration missing';
 insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,is_anonymous)
 values(owner_id,'mgk-v24-smoke-'||owner_id||'@example.invalid',now(),'{}','{}',false);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated','session_id',gen_random_uuid())::text,true);
 perform set_config('request.headers','{}',true);
 perform set_config('role','authenticated',true);
 perform public.mgk_negocio('crear',jsonb_build_object('nombre','MGK V24 SYNTHETIC','tema','noche','solicitud',gen_random_uuid()));
 g:=public.mgk_v15_admin('crear_fecha',jsonb_build_object('nombre','SMOKE RECEIPT','fecha',(current_date+2)::text,
  'inicio','19:00','fin','06:00','copas',1,'bebidas',2,'precio_copas',30,'precio_bebidas',15,'anticipo',0,
  'responsable_tipo','bebidas','solicitud',gen_random_uuid()));
 gid:=(g->>'id')::uuid; token:=(g->>'token')::uuid;
 select x into own_row from jsonb_array_elements(g->'entradas') x where x->>'responsable'='true';
 assert own_row->>'numero_paquete'='1','Responsible is not included as package entry 001';
 own_id:=(own_row->>'id')::uuid; own_invitation:=(own_row->>'invitacion')::uuid;
 select x into row_data from jsonb_array_elements(g->'entradas') x where x->>'responsable'='false' order by (x->>'numero_paquete')::int limit 1;
 tid:=(row_data->>'id')::uuid; invitation:=(row_data->>'invitacion')::uuid;
 perform set_config('role',saved_role,true);
 select to_jsonb(t)-'envio_revision_v220'-'envio_preparacion_v220'-'envio_preparado_en_v220'-'envio_confirmado_en_v220'-'envio_confirmado_por_v220'-'envio_confirmacion_v220'-'estado_envio_v15'-'enviada'-'fecha_envio'
 into identity_before from public.entradas t where id=tid;
 qr:=(identity_before->>'codigo')::uuid;
 perform set_config('role','anon',true);
 result:=public.mgk_ticket_recepcion(invitation,'ver','{}');
 old_nonce:=(result->>'entrega')::uuid;
 assert result->>'estado'='pendiente','Viewing a legacy link acknowledged it';
 perform public.mgk_v15_ticket(invitation);
 perform public.mgk_ticket_guardado(invitation);
 result:=public.mgk_v15_reparto(token,'ver','{}');
 assert not (result ?| array['total','abonado','pendiente','token','revision']),'Public pack exposes payment details';
 assert not exists(select 1 from jsonb_array_elements(result->'entradas') x where x ?| array['invitacion','recepcion_entrega','entrega','pagada','precio']),'Public list exposes private nonce or payment fields';
 select x into row_data from jsonb_array_elements(result->'entradas') x where (x->>'id')::uuid=tid;
 assert row_data->>'recepcion_estado'='pendiente','Opening/saving inferred receipt';
 prepare_request:=jsonb_build_object('entrada',tid,'revision',row_data->>'envio_revision','solicitud',gen_random_uuid());
 prepared:=public.mgk_v15_reparto(token,'preparar_envio',prepare_request);
 assert (prepared->>'entrega')::uuid=old_nonce and (prepared->>'invitacion')::uuid=invitation,'Prepare changed the first receipt attempt or QR invitation';
 confirm_request:=jsonb_build_object('entrada',tid,'revision',prepared->>'revision','preparacion',prepared->>'preparacion','solicitud',gen_random_uuid());
 perform public.mgk_v15_reparto(token,'confirmar_envio',confirm_request);
 result:=public.mgk_ticket_recepcion(invitation,'ver',jsonb_build_object('entrega',old_nonce));
 assert result->>'estado'='pendiente' and (result->>'entrega')::uuid=old_nonce,'Manual sending changed nonce or invented receipt';
 accept_request:=jsonb_build_object('entrega',old_nonce,'solicitud',gen_random_uuid());
 result:=public.mgk_ticket_recepcion(invitation,'aceptar',accept_request);
 assert result->>'estado'='aceptada' and result->>'aceptada_en' is not null,'Explicit receipt failed';
 assert public.mgk_ticket_recepcion(invitation,'aceptar',accept_request)=result,'Receipt retry not idempotent';
 failed:=false;
 begin perform public.mgk_v15_reparto(token,'preparar_envio',prepare_request);
 exception when others then if sqlerrm not like '%recepción confirmada%' then raise; end if; failed:=true; end;
 assert failed,'Old prepare retry reopened an accepted ticket';
 assert public.mgk_v15_reparto(token,'confirmar_envio',confirm_request)->>'estado'='recibida','Old manual-confirm retry hid newer receipt';
 perform set_config('role','authenticated',true);
 g:=public.mgk_reserva_envios('ver',jsonb_build_object('grupo',gid));
 select x into row_data from jsonb_array_elements(g->'entradas') x where (x->>'id')::uuid=tid;
 assert row_data->>'recepcion_estado'='aceptada' and row_data->>'envio_confirmacion'='manual_publico','Owner cannot distinguish manual sending and receipt';
 reset_request:=jsonb_build_object('grupo',gid,'entrada',tid,'revision',row_data->>'envio_revision','solicitud',gen_random_uuid(),'motivo','Synthetic receipt recovery');
 g:=public.mgk_reserva_envios('reactivar',reset_request);
 select x into row_data from jsonb_array_elements(g->'entradas') x where (x->>'id')::uuid=tid;
 assert row_data->>'recepcion_estado'='pendiente' and row_data->>'envio_estado'='disponible','Reset did not unlock the same ticket';
 assert (row_data->>'recepcion_entrega')::uuid<>old_nonce,'Reset reused receipt attempt';
 perform set_config('role','anon',true);
 result:=public.mgk_ticket_recepcion(invitation,'ver','{}');
 assert result->>'estado'='enlace_anterior' and result->>'entrega' is null,'Old stable invitation leaked a new receipt nonce';
 failed:=false;
 begin perform public.mgk_ticket_recepcion(invitation,'aceptar',accept_request);
 exception when others then if sqlerrm not like '%envío anterior%' then raise; end if; failed:=true; end;
 assert failed,'Old acceptance replay survived reset';
 prepared:=public.mgk_v15_reparto(token,'preparar_envio',jsonb_build_object('entrada',tid,'revision',row_data->>'envio_revision','solicitud',gen_random_uuid()));
 assert (prepared->>'invitacion')::uuid=invitation,'Reset regenerated the stable invitation';
 perform public.mgk_ticket_recepcion(invitation,'aceptar',jsonb_build_object('entrega',prepared->>'entrega','solicitud',gen_random_uuid()));
 result:=public.mgk_v15_reparto(token,'mi_entrada','{}');
 own_nonce:=(result->>'entrega')::uuid;
 assert result->>'numero_paquete'='1' and (result->>'invitacion')::uuid=own_invitation,'Personal link identity changed';
 perform public.mgk_ticket_recepcion(own_invitation,'aceptar',jsonb_build_object('entrega',own_nonce,'solicitud',gen_random_uuid()));
 perform set_config('role','authenticated',true);
 g:=public.mgk_reserva_envios('ver',jsonb_build_object('grupo',gid));
 select x into own_row from jsonb_array_elements(g->'entradas') x where (x->>'id')::uuid=own_id;
 g:=public.mgk_reserva_envios('reactivar',jsonb_build_object('grupo',gid,'entrada',own_id,'revision',own_row->>'envio_revision','solicitud',gen_random_uuid(),'motivo','Synthetic responsible recovery'));
 select x into own_row from jsonb_array_elements(g->'entradas') x where (x->>'id')::uuid=own_id;
 assert own_row->>'responsable'='true' and own_row->>'numero_paquete'='1' and own_row->>'invitacion'=own_invitation::text,'Personal recovery reassigned the responsible';
 assert (own_row->>'recepcion_entrega')::uuid<>own_nonce,'Personal recovery failed to invalidate receipt attempt';
 perform set_config('role',saved_role,true);
 select to_jsonb(t)-'envio_revision_v220'-'envio_preparacion_v220'-'envio_preparado_en_v220'-'envio_confirmado_en_v220'-'envio_confirmado_por_v220'-'envio_confirmacion_v220'-'estado_envio_v15'-'enviada'-'fecha_envio'
 into identity_after from public.entradas t where id=tid;
 assert identity_after=identity_before,'Receipt workflow changed QR/assignment/payment/access fields';
 perform set_config('role','authenticated',true);
 result:=public.mgk_validar_auto(qr,'entrada'); assert result->>'estado'='VALIDA','Unpaid synthetic ticket no longer admitted';
 result:=public.mgk_validar_auto(qr,'entrada'); assert result->>'estado'='DUPLICADA','Same QR admitted twice';
 g:=public.mgk_reserva_envios('ver',jsonb_build_object('grupo',gid));
 select x into row_data from jsonb_array_elements(g->'entradas') x where (x->>'id')::uuid=tid;
 assert row_data->>'recepcion_estado'='aceptada' and row_data->>'envio_estado'='utilizada','Admission erased receipt';
 failed:=false;
 begin perform public.mgk_reserva_envios('reactivar',jsonb_build_object('grupo',gid,'entrada',tid,'revision',row_data->>'envio_revision','solicitud',gen_random_uuid(),'motivo','Synthetic used denial'));
 exception when others then if sqlerrm not like '%ya se utilizó%' then raise; end if; failed:=true; end;
 assert failed,'Used entry was reactivated';
 perform set_config('role',saved_role,true);
end $smoke$;
rollback;
select 'OK: V24 synthetic receipt, attempt invalidation, personal recovery, privacy, QR preservation and single admission passed; transaction rolled back' as result;
