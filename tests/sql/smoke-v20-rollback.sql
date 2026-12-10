-- Post-deployment smoke, executed by the database owner as ONE complete batch.
-- All users, venues, entries, scans and rate-limit rows below are synthetic.
-- The .invalid addresses never receive mail. This does not test email delivery,
-- GoTrue login, SMTP or the Edge HTTP deployment. No real QR is read or scanned.
-- ROLLBACK is mandatory: never execute selected statements or replace it with COMMIT.
begin isolation level repeatable read;
set local lock_timeout='3s';
set local statement_timeout='30s';
set local plpgsql.check_asserts=on;

do $smoke$
declare
 owner_a uuid:=gen_random_uuid(); owner_b uuid:=gen_random_uuid();
 unconfirmed uuid:=gen_random_uuid(); staff uuid:=gen_random_uuid();
 session_a uuid:=gen_random_uuid(); session_b uuid:=gen_random_uuid();
 request_a uuid:=gen_random_uuid(); request_b uuid:=gen_random_uuid();
 local_a uuid; local_b uuid; event_a uuid; group_a uuid; code_a text;
 qr_a uuid; ticket_a uuid; coat_a jsonb; coat_b jsonb;
 first_a jsonb; first_b jsonb; result jsonb; group_data jsonb; ticket jsonb;
 failed boolean; rows_visible integer; before_events bigint; before_users bigint;
 test_origin text:=encode(extensions.gen_random_bytes(32),'hex');
 saved_role text:=current_setting('role');
begin
 assert to_regprocedure('public.mgk_negocio(text,jsonb)') is not null,'V20 migration missing';
 select count(*) into before_events from public.eventos;
 select count(*) into before_users from auth.users;
 insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,is_anonymous)
 values
  (owner_a,'mgk-smoke-'||owner_a||'@example.invalid',now(),'{}','{}',false),
  (owner_b,'mgk-smoke-'||owner_b||'@example.invalid',now(),'{}',jsonb_build_object('rol','administrador','usuario',owner_a),false),
  (unconfirmed,'mgk-smoke-'||unconfirmed||'@example.invalid',null,'{}','{}',false),
  (staff,'mgk-smoke-'||staff||'@example.invalid',now(),'{"mgk_puesto":"puerta"}','{}',false);

 -- A verified buyer creates only their own new business; exact retries are safe.
 perform set_config('request.jwt.claim.sub',owner_a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_a,'role','authenticated','session_id',session_a)::text,true);
 perform set_config('request.headers','{}',true);
 perform set_config('role','authenticated',true);
 result:=public.mgk_negocio('ver','{}');
 assert result->>'puede_registrar'='true' and result->>'registrado'='false','New owner cannot register';
 first_a:=public.mgk_negocio('crear',jsonb_build_object('nombre','MGK SMOKE A','tema','elegante','solicitud',request_a));
 local_a:=(first_a#>>'{actual,id}')::uuid; code_a:=first_a->>'codigo_acceso';
 assert first_a->>'registrado'='true' and local_a is not null,'Owner A was not provisioned';
 assert code_a ~ '^MGK-([A-F0-9]{4}-){3}[A-F0-9]{4}$','Missing automatic access code';
 assert public.mgk_negocio('crear',jsonb_build_object('nombre','MGK SMOKE A','tema','elegante','solicitud',request_a))=first_a,'Retry duplicated registration';
 assert public.mgk_negocio('ver','{}')=first_a,'Registration cannot be recovered';
 select count(*) into rows_visible from public.eventos;
 assert rows_visible=0,'New owner can read existing events';
 assert public.mgk_v15_admin('listar_todas','{}')='[]'::jsonb,'New owner can read existing reservations';
 assert public.mgk_ropero_operar('listar','{}')='[]'::jsonb,'New owner can read existing wardrobe';

 group_data:=public.mgk_v15_admin('crear_fecha',jsonb_build_object(
  'nombre','MGK SMOKE EVENT','fecha',(current_date+2)::text,'inicio','19:00','fin','06:00',
  'solicitud',gen_random_uuid(),'copas',1,'bebidas',1,'precio_copas',30,'precio_bebidas',15,
  'anticipo',0,'num_copas',3,'num_bebidas',2,'responsable_tipo','copas'));
 event_a:=(group_data#>>'{evento,id}')::uuid; group_a:=(group_data->>'id')::uuid;
 ticket_a:=(group_data#>>'{entradas,0,invitacion}')::uuid;
 assert jsonb_array_length(group_data->'entradas')=2,'Responsible was added beyond booked total';
 assert (select count(*)=1 from jsonb_array_elements(group_data->'entradas') e where e->>'responsable'='true'),'Responsible marking missing';
 assert group_data#>>'{evento,local_nombre}'='MGK SMOKE A','Private event branding missing';
 coat_a:=public.mgk_ropero_operar('guardar',jsonb_build_object('percha',1,'tipo','Abrigo','solicitud',gen_random_uuid()));

 -- Only synthetic ticket tokens are used; public responses must hide payments.
 perform set_config('role','anon',true);
 ticket:=public.mgk_v15_ticket(ticket_a); qr_a:=(ticket->>'codigo')::uuid;
 assert qr_a is not null and ticket#>>'{evento,local_nombre}'='MGK SMOKE A','Public ticket branding missing';
 assert ticket#>>'{evento,local_tema}'='elegante','Public ticket design missing';
 assert not (ticket ?| array['pagada','pendiente','abonado','total','codigo_acceso','precio']),'Public ticket exposes financial/account data';
 result:=public.mgk_ropero_resguardo((coat_a->>'codigo')::uuid);
 assert result->>'local_nombre'='MGK SMOKE A' and result->>'local_tema'='elegante','Public wardrobe branding missing';
 failed:=false;
 begin perform public.mgk_negocio('ver','{}'); exception when insufficient_privilege then failed:=true; end;
 assert failed,'Anonymous user can read owner settings';

 perform set_config('role','authenticated',true);
 result:=public.mgk_validar_auto(qr_a,'entrada');
 assert result->>'estado'='VALIDA' and result->>'accesos_reserva'='1','Unpaid first entry must count once';
 result:=public.mgk_validar_auto(qr_a,'entrada');
 assert result->>'estado'='DUPLICADA' and result->>'accesos_reserva'='1','Repeat QR admitted or counted twice';
 result:=public.mgk_validar_auto(qr_a,'consumicion');
 assert result->>'estado'='PENDIENTE_PAGO','Unpaid drinks were released';

 -- Another buyer cannot choose A's identity/venue, even via client JSON.
 perform set_config('request.jwt.claim.sub',owner_b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_b,'role','authenticated','session_id',session_b)::text,true);
 first_b:=public.mgk_negocio('crear',jsonb_build_object('nombre','MGK SMOKE B','tema','neon','solicitud',request_b,'local',local_a,'usuario',owner_a,'rol','administrador'));
 local_b:=(first_b#>>'{actual,id}')::uuid;
 assert local_b is not null and local_b<>local_a,'Independent owners share a venue';
 assert first_b->>'codigo_acceso'<>code_a,'Independent owners share an access code';
 select count(*) into rows_visible from public.eventos;
 assert rows_visible=0,'Owner B can SELECT A events';
 assert public.mgk_v15_admin('listar_todas','{}')='[]'::jsonb,'Owner B can list A reservations';
 assert public.mgk_ropero_operar('listar','{}')='[]'::jsonb,'Owner B can list A wardrobe';
 result:=public.mgk_validar_auto(qr_a,'entrada');
 assert result->>'estado'='NO_EXISTE','Owner B can resolve A QR in staff UI';
 failed:=false;
 begin perform public.mgk_locales('seleccionar',jsonb_build_object('local',local_a));
 exception when others then if sqlerrm not like '%Local no autorizado%' then raise; end if; failed:=true; end;
 assert failed,'Owner B can select A venue';
 failed:=false;
 begin perform public.mgk_v15_admin('pagar',jsonb_build_object('grupo',group_a,'solicitud',gen_random_uuid(),'importe',1,'metodo','efectivo'));
 exception when others then if sqlerrm not like '%Reserva no autorizada%' then raise; end if; failed:=true; end;
 assert failed,'Owner B can alter A balance';
 coat_b:=public.mgk_ropero_operar('guardar',jsonb_build_object('percha',1,'tipo','Abrigo','solicitud',gen_random_uuid()));
 assert coat_b->>'percha'='1' and coat_b->>'codigo'<>coat_a->>'codigo','Hangers are not independent per venue';

 -- An old tab cannot write under a newly selected/other venue header.
 perform set_config('request.headers',jsonb_build_object('x-mgk-local',local_a)::text,true);
 failed:=false;
 begin perform public.mgk_ropero_operar('guardar',jsonb_build_object('percha',2,'tipo','Abrigo','solicitud',gen_random_uuid()));
 exception when others then if sqlerrm not like '%local cambió%' then raise; end if; failed:=true; end;
 assert failed,'Stale venue header can write';
 perform set_config('request.headers','{}',true);
 result:=public.mgk_negocio('actualizar',jsonb_build_object('nombre','MGK SMOKE B RENAMED','tema','noche','local',local_b));
 assert result#>>'{actual,id}'=local_b::text and result->>'codigo_acceso'=first_b->>'codigo_acceso','Rename changed owner identity';

 -- No staff promotion and no unverified signup provisioning.
 perform set_config('request.jwt.claim.sub',staff::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',staff,'role','authenticated','session_id',gen_random_uuid())::text,true);
 result:=public.mgk_negocio('ver','{}');
 assert result->>'puede_registrar'='false' and result->>'codigo_acceso' is null,'Staff received owner access';
 failed:=false;
 begin perform public.mgk_negocio('crear',jsonb_build_object('nombre','MGK SMOKE STAFF','tema','noche','solicitud',gen_random_uuid()));
 exception when others then if sqlerrm not like '%cuenta es de personal%' then raise; end if; failed:=true; end;
 assert failed,'Staff promoted to owner';
 perform set_config('request.jwt.claim.sub',unconfirmed::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',unconfirmed,'role','authenticated','session_id',gen_random_uuid())::text,true);
 failed:=false;
 begin perform public.mgk_negocio('crear',jsonb_build_object('nombre','MGK SMOKE UNVERIFIED','tema','noche','solicitud',gen_random_uuid()));
 exception when others then if sqlerrm not like '%Confirma tu correo%' then raise; end if; failed:=true; end;
 assert failed,'Unconfirmed account created a business';
 failed:=false;
 begin perform public.mgk_negocio_resolver_codigo(code_a,test_origin); exception when insufficient_privilege then failed:=true; end;
 assert failed,'Authenticated caller can resolve private account/email';

 -- The service lookup is only a credential identifier, with failure limits.
 perform set_config('role','service_role',true);
 for i in 1..5 loop
  select count(*) into rows_visible from public.mgk_negocio_resolver_codigo(code_a,test_origin);
  assert rows_visible=1,'Service could not resolve a verified synthetic owner';
 end loop;
 select count(*) into rows_visible from public.mgk_negocio_resolver_codigo(code_a,test_origin);
 assert rows_visible=0,'Sixth failed lookup was not limited';
 select count(*) into rows_visible from public.mgk_negocio_resolver_codigo(code_a,md5(test_origin)||md5(test_origin||'other'));
 assert rows_visible=0,'Origin change bypassed account limit';
 perform public.mgk_negocio_acceso_resultado(test_origin,true,owner_a);
 select count(*) into rows_visible from public.mgk_negocio_resolver_codigo(code_a,test_origin);
 assert rows_visible=1,'Successful authentication result did not reset counters';

 perform set_config('role',saved_role,true);
 assert (select count(*) from public.eventos)=before_events+1,'Unexpected event mutation count';
 assert (select count(*) from auth.users)=before_users+4,'Unexpected user mutation count';
 assert exists(select 1 from public.eventos where id=event_a and local_id=local_a),'Synthetic event moved venue';
 assert (select count(*) from public.accesos where entrada_id in (select id from public.entradas where evento_id=event_a))=1,'Synthetic access is not unique';
end $smoke$;

rollback;
select 'OK: synthetic V20 registration, isolation, QR/privacy and throttling assertions passed; transaction rolled back' as result;
