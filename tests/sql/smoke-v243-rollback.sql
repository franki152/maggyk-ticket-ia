-- Run the WHOLE batch as database owner after V243. All records belong to a
-- newly generated synthetic venue and are rolled back. No live QR is scanned.
-- Never replace ROLLBACK with COMMIT or execute fragments of this file.
begin isolation level repeatable read;
set local lock_timeout='3s';
set local statement_timeout='30s';
set local plpgsql.check_asserts=on;
do $smoke$
declare
 owner_id uuid:=gen_random_uuid(); gid uuid; tid uuid; qr uuid; token uuid;
 g jsonb; result jsonb; attempt jsonb; second_attempt jsonb; last_attempt jsonb;
 before_tickets jsonb; after_tickets jsonb; garment jsonb; retry jsonb;
 n integer; failed boolean; saved_role text:=current_setting('role');
begin
 assert to_regprocedure('public.mgk_reserva_cobrar(text,jsonb)') is not null,'V243 migration missing';
 assert not has_function_privilege('anon','public.mgk_reserva_cobrar(text,jsonb)','EXECUTE'),'Anonymous payment access';
 assert not has_function_privilege('authenticated','mgk_private.v15_admin_pre_cobros_v243(text,jsonb)','EXECUTE'),'Legacy helper exposed';
 assert not has_table_privilege('authenticated','mgk_private.cobros_solicitudes_v243','SELECT'),'Private payment attempts exposed';
 insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,is_anonymous)
 values(owner_id,'mgk-v243-smoke-'||owner_id||'@example.invalid',now(),'{}','{}',false);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated','session_id',gen_random_uuid())::text,true);
 perform set_config('request.headers','{}',true);
 perform set_config('role','authenticated',true);
 perform public.mgk_negocio('crear',jsonb_build_object('nombre','MGK V243 SYNTHETIC','tema','noche','solicitud',gen_random_uuid()));
 g:=public.mgk_v15_admin('crear_fecha',jsonb_build_object('nombre','V243 OPERATIONS TEST','fecha',(current_date+2)::text,
  'inicio','19:00','fin','06:00','copas',6,'bebidas',1,'precio_copas',30,'precio_bebidas',15,'anticipo',0,
  'num_copas',3,'num_bebidas',2,'responsable_tipo','copas','solicitud',gen_random_uuid()));
 gid:=(g->>'id')::uuid;token:=(g->>'token')::uuid;
 assert (g->>'total')::numeric=195 and (g->>'abonado')::numeric=0,'Synthetic pricing mismatch';
 assert jsonb_array_length(g->'entradas')=7,'Responsible not included in package';
 assert exists(select 1 from jsonb_array_elements(g->'entradas') x where x->>'responsable'='true' and x->>'numero_paquete'='1'),'Responsible number changed';
 perform set_config('role',saved_role,true);
 select jsonb_agg(to_jsonb(t) order by id) into before_tickets from public.entradas t where grupo_v15=gid;
 select id,codigo into tid,qr from public.entradas where grupo_v15=gid and responsable_v16 is not true limit 1;
 perform set_config('role','authenticated',true);
 attempt:=jsonb_build_object('grupo',gid,'solicitud',gen_random_uuid(),'importe',25,'metodo','efectivo','total_esperado',195,'abonado_esperado',0);
 result:=public.mgk_reserva_cobrar('consultar',attempt);
 assert result->>'estado'='sin_confirmar','Checking an absent request registered it';
 result:=public.mgk_reserva_cobrar('registrar',attempt);
 assert result->>'estado'='registrado' and (result->'reserva'->>'abonado')::numeric=25,'Payment not recorded';
 result:=public.mgk_reserva_cobrar('registrar',attempt);
 assert (result->'reserva'->>'abonado')::numeric=25,'Retry charged twice';
 assert public.mgk_reserva_cobrar('consultar',attempt)->>'estado'='registrado','Lost response not recoverable';
 failed:=false;
 begin perform public.mgk_reserva_cobrar('registrar',attempt||'{"importe":26}'::jsonb);
 exception when others then if sqlerrm not like '%incompatible%' then raise;end if;failed:=true;end;
 assert failed,'Same request accepted a different amount';
 failed:=false;
 begin perform public.mgk_v15_admin('pagar',attempt||'{"metodo":"tarjeta"}'::jsonb);
 exception when others then if sqlerrm not like '%incompatible%' then raise;end if;failed:=true;end;
 assert failed,'Legacy endpoint accepted an incompatible retry';
 second_attempt:=attempt||jsonb_build_object('solicitud',gen_random_uuid(),'importe',10);
 result:=public.mgk_reserva_cobrar('registrar',second_attempt);
 assert result->>'estado'='revisar' and (result->'reserva'->>'abonado')::numeric=25,'Stale screen changed money';
 assert public.mgk_reserva_cobrar('consultar',second_attempt)->>'estado'='revisar','Review resolution not retained';
 perform set_config('role',saved_role,true);
 select count(*) into n from mgk_private.pagos_v15 where grupo_id=gid;assert n=1,'Unexpected payment row';
 select count(*) into n from mgk_private.cobros_solicitudes_v243 where grupo_id=gid;assert n=2,'Status query wrote a request';
 select jsonb_agg(to_jsonb(t) order by id) into after_tickets from public.entradas t where grupo_v15=gid;
 assert before_tickets=after_tickets,'Partial payment changed QR, invitation, sending or admission';
 perform set_config('role','authenticated',true);
 result:=public.mgk_validar_auto(qr,'entrada');assert result->>'estado'='VALIDA','Unpaid entry blocked';
 assert (result->>'pendiente')::numeric=170,'Door pending amount not preserved';
 result:=public.mgk_validar_auto(qr,'entrada');assert result->>'estado'='DUPLICADA','QR admitted twice';
 last_attempt:=attempt||jsonb_build_object('solicitud',gen_random_uuid(),'importe',170,'metodo','transferencia','abonado_esperado',25);
 result:=public.mgk_reserva_cobrar('registrar',last_attempt);
 assert result->>'estado'='registrado' and (result->'reserva'->>'pendiente')::numeric=0,'Final payment failed';
 assert public.mgk_reserva_cobrar('consultar',last_attempt)->>'estado'='registrado','Fully paid request lost acknowledgment';
 perform set_config('role','anon',true);
 result:=public.mgk_v15_reparto(token,'ver','{}');
 assert not (result ?| array['total','abonado','pendiente']),'Guest pack leaked payment';
 assert not exists(select 1 from jsonb_array_elements(result->'entradas') x where x ?| array['pagada','precio']),'Guest entry leaked payment';
 perform set_config('role','authenticated',true);
 attempt:=jsonb_build_object('percha',200,'tipo','Abrigo','solicitud',gen_random_uuid());
 garment:=public.mgk_ropero_operar('guardar',attempt);
 retry:=public.mgk_ropero_operar('guardar',attempt);
 assert garment=retry,'Wardrobe retry changed receipt';
 result:=public.mgk_ropero_operar('entregar',jsonb_build_object('codigo',garment->>'codigo'));
 assert (result->>'entregada')::boolean,'Garment not delivered';
 failed:=false;
 begin perform public.mgk_ropero_operar('entregar',jsonb_build_object('codigo',garment->>'codigo'));
 exception when others then if sqlerrm not like '%ya fue entregada%' then raise;end if;failed:=true;end;
 assert failed,'Receipt delivered twice';
 assert public.mgk_ropero_operar('listar','{}')='[]'::jsonb,'Synthetic wardrobe still occupied';
 perform set_config('role',saved_role,true);
end $smoke$;
rollback;
select 'OK: V243 payments, lost responses, stale balances, single admission, privacy and wardrobe verified with synthetic records; transaction rolled back' as result;
