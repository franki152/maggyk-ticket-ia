// Runs the exact reviewable deployment SQL in an isolated database, never live.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeBusinessTestDb} from './fixtures/business-test-db.mjs';

const {db,migrations}=await makeBusinessTestDb();
for(const name of ['20261210134502_clave_privada_puestos_v190.sql','20261210151451_negocios_registro_v200.sql']) {
 await db.exec(readFileSync(new URL(name,migrations),'utf8'));
}
const counts=async()=> (await db.query(`select
 (select count(*)::int from auth.users) as users,
 (select count(*)::int from mgk_private.locales) as venues,
 (select count(*)::int from public.eventos) as events,
 (select count(*)::int from public.entradas) as tickets,
 (select count(*)::int from public.accesos) as admissions,
 (select count(*)::int from mgk_private.ropero_real) as wardrobe,
 (select count(*)::int from mgk_private.negocio_accesos) as business_codes,
 (select count(*)::int from mgk_private.negocio_login_intentos) as origin_attempts,
 (select count(*)::int from mgk_private.negocio_cuenta_intentos) as account_attempts`)).rows;
try {
 const before=await counts();
 const smoke=await db.exec(readFileSync(new URL('./sql/smoke-v20-rollback.sql',import.meta.url),'utf8'));
 assert.match(smoke.flatMap(r=>r.rows||[]).at(-1).result,/transaction rolled back/);
 assert.deepEqual(await counts(),before,'Synthetic smoke must restore all aggregate counts');
 const verification=await db.exec(readFileSync(new URL('./sql/verify-v20-readonly.sql',import.meta.url),'utf8'));
 const checks=verification.flatMap(r=>r.rows||[]);
 assert.equal(checks.length,39);
 assert.deepEqual(checks.filter(row=>!row.ok),[],'Every deployment integrity/privilege check must pass');
 assert.deepEqual(await counts(),before,'Read-only verification must not change aggregate counts');
 console.log('OK: exact deployment SQL smoke rolls back all synthetic data; 39 read-only integrity/privilege checks passed');
} finally {
 await db.close();
}
