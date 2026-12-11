-- Run the WHOLE batch as database owner after V244. Every record belongs to a
-- freshly generated synthetic venue; no live reservation or QR is changed.
-- Never replace ROLLBACK with COMMIT or execute fragments of this file.
begin isolation level repeatable read;
set local lock_timeout='3s';
set local statement_timeout='30s';
set local plpgsql.check_asserts=on;
do $smoke$
declare
 owner_id uuid:=gen_random_uuid(); gid uuid; tid uuid; qr uuid; token uuid;
 g jsonb; result jsonb; attempt jsonb; before_rows jsonb; after_rows jsonb;
 before_numbers jsonb; before_receipts jsonb; before_payments jsonb; a jsonb;
 n integer; failed boolean; saved_role text:=current_setting('role');
begin
 assert to_regprocedure('mgk_private.reserva_anulacion_previa_v244(uuid,uuid)') is not null,'V244 migration missing';
 assert not has_function_privilege('anon','public.mgk_reserva_editar(text,jsonb)','EXECUTE'),'Anonymous cancellation access';
 assert not has_function_privilege('authenticated','mgk_private.reserva_editar_pre_anulacion_v244(text,jsonb)','EXECUTE'),'Legacy helper exposed';
 assert not has_function_privilege('authenticated','mgk_private.reserva_anulacion_previa_v244(uuid,uuid)','EXECUTE'),'Preview helper exposed';
 insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,is_anonymous)
 values(owner_id,'mgk-v244-smoke-'||owner_id||'@example.invalid',now(),'{}','{}',false);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated','session_id',gen_random_uuid())::text,true);
 perform set_config('request.headers','{}',true);
 perform set_config('role','authenticated',true);
 perform public.mgk_negocio('crear',jsonb_build_object('nombre','MGK V244 SYNTHETIC','tema','noche','solicitud',gen_random_uuid()));
 g:=public.mgk_v15_admin('crear_fecha',jsonb_build_object('nombre','V244 CANCELLATION TEST','fecha',(current_date+2)::text,
  'inicio','19:00','fin','06:00','copas',31,'bebidas',7,'precio_copas',30,'precio_bebidas',15,'anticipo',502.50,
  'num_copas',3,'num_bebidas',2,'responsable_tipo','copas','solicitud',gen_random_uuid()));
 gid:=(g->>'id')::uuid;token:=(g->>'token')::uuid;
 g:=public.mgk_reserva_editar('anadir',jsonb_build_object('grupo',gid,'revision',g->>'revision','solicitud',gen_random_uuid(),
  'copas',0,'bebidas',1,'precio_copas',30,'precio_bebidas',15,'num_copas',3,'num_bebidas',2));
 select (x->>'id')::uuid into tid from jsonb_array_elements(g->'entradas') x where x->>'numero_paquete'='39';
 assert tid is not null and jsonb_array_length(g->'entradas')=39,'Synthetic numbering mismatch';
 assert (g->>'total')::numeric=1050 and (g->>'abonado')::numeric=502.50,'Synthetic pricing mismatch';
 perform set_config('role',saved_role,true);
 select codigo into qr from public.entradas where id=tid;
 select jsonb_agg(to_jsonb(t) order by id) into before_rows from public.entradas t where grupo_v15=gid and id<>tid;
 select jsonb_agg(to_jsonb(t) order by entrada_id) into before_numbers from mgk_private.entrada_numeros_v240 t where grupo_id=gid;
 select jsonb_agg(to_jsonb(t) order by entrada_id) into before_receipts from mgk_private.entrega_actual_v240 t where entrada_id in(select id from public.entradas where grupo_v15=gid);
 select jsonb_agg(to_jsonb(t) order by solicitud) into before_payments from mgk_private.pagos_v15 t where grupo_id=gid;
 perform set_config('role','authenticated',true);
 result:=public.mgk_reserva_editar('buscar_qr',jsonb_build_object('grupo',gid,'codigo',qr));
 assert result->>'entrada_id'=tid::text,'Read-only QR lookup failed';
 result:=public.mgk_reserva_editar('preparar_anulacion',jsonb_build_object('grupo',gid,'entrada',tid));
 assert (result->>'puede_anular')::boolean,'Unused guest cannot be cancelled';
 assert result->'antes'='{"personas":39,"total":1050,"abonado":502.50,"pendiente":547.50}'::jsonb,'Preview before figures mismatch';
 assert result->'despues'='{"personas":38,"total":1035,"abonado":502.50,"pendiente":532.50}'::jsonb,'Preview after figures mismatch';
 attempt:=jsonb_build_object('grupo',gid,'entrada',tid,'revision',result->>'revision','solicitud',gen_random_uuid(),'motivo','Synthetic guest cancels attendance');
 g:=public.mgk_reserva_editar('anular',attempt);
 assert jsonb_array_length(g->'entradas')=39,'Ticket identity was deleted';
 assert (g->>'total')::numeric=1035 and (g->>'abonado')::numeric=502.50 and (g->>'pendiente')::numeric=532.50,'Cancellation financial mismatch';
 assert (g->'evento'->>'aforo')::integer=39,'Physical capacity changed';
 assert public.mgk_reserva_editar('anular',attempt)=g,'Exact retry changed outcome';
 failed:=false;
 begin perform public.mgk_reserva_editar('anular',attempt||jsonb_build_object('motivo','Different cancellation request'));
 exception when others then if sqlerrm not like '%incompatible%' then raise;end if;failed:=true;end;
 assert failed,'Same UUID accepted different payload';
 result:=public.mgk_reserva_editar('preparar_anulacion',jsonb_build_object('grupo',gid,'entrada',tid));
 assert not (result->>'puede_anular')::boolean and result->'antes'=result->'despues','Already-cancelled preview deducted again';
 result:=public.mgk_validar_auto(qr,'entrada');assert result->>'estado'='ANULADA','Cancelled QR admitted';
 perform set_config('role','anon',true);
 select x into a from jsonb_array_elements(g->'entradas') x where x->>'id'=tid::text;
 assert public.mgk_v15_ticket((a->>'invitacion')::uuid) is null,'Cancelled public ticket still visible';
 perform set_config('role',saved_role,true);
 select count(*) into n from public.entradas where grupo_v15=gid and anulada is not true;assert n=38,'Active count mismatch';
 select count(*) into n from public.accesos where entrada_id=tid;assert n=0,'Lookup or cancellation created an access';
 select jsonb_agg(to_jsonb(t) order by id) into after_rows from public.entradas t where grupo_v15=gid and id<>tid;
 assert before_rows=after_rows,'Other 38 ticket rows changed';
 assert before_numbers=(select jsonb_agg(to_jsonb(t) order by entrada_id) from mgk_private.entrada_numeros_v240 t where grupo_id=gid),'Numbers changed';
 assert before_receipts=(select jsonb_agg(to_jsonb(t) order by entrada_id) from mgk_private.entrega_actual_v240 t where entrada_id in(select id from public.entradas where grupo_v15=gid)),'Receipt state changed';
 assert before_payments is not distinct from (select jsonb_agg(to_jsonb(t) order by solicitud) from mgk_private.pagos_v15 t where grupo_id=gid),'Historical payments changed';
 select count(*) into n from mgk_private.reserva_cambios_v210 where solicitud=(attempt->>'solicitud')::uuid and accion='anular' and actor=owner_id and ajuste_abonado=0;
 assert n=1,'Missing or duplicate cancellation audit';
 perform set_config('role','authenticated',true);
 g:=public.mgk_reserva_editar('anadir',jsonb_build_object('grupo',gid,'revision',g->>'revision','solicitud',gen_random_uuid(),
  'copas',0,'bebidas',1,'precio_copas',30,'precio_bebidas',15,'num_copas',3,'num_bebidas',2));
 assert exists(select 1 from jsonb_array_elements(g->'entradas') x where x->>'numero_paquete'='40' and x->>'anulada'='false'),'New ticket reused cancelled number';
 assert exists(select 1 from jsonb_array_elements(g->'entradas') x where x->>'id'=tid::text and x->>'numero_paquete'='39' and x->>'anulada'='true'),'Cancelled number changed';
 perform set_config('role',saved_role,true);
end $smoke$;
rollback;
select 'OK: V244 preview, QR lookup, cancellation, retry, audit, balance, active counts, other QRs and #040 verified with synthetic records; transaction rolled back' as result;
