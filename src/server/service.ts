import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {z} from 'zod';import {openDatabase,type Database} from './database.js';import {runtime,uid,hash,audit,fail,type Route} from './runtime.js';
import {calculate,canonical,RulesSchema,DEMO_RULES_A,DEMO_RULES_B,type Rules} from '../shared/payroll.js';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const DateSchema=z.iso.date().refine(d=>Number(d.slice(0,4))>=1900&&Number(d.slice(0,4))<=2100,'Supported years: 1900–2100');
const RunSchema=z.object({period:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),payDate:DateSchema}).strict().refine(d=>d.payDate.startsWith(d.period),'Pay date must belong to period');
export async function createService(injected?:Database){
 const db=injected??await openDatabase();await db.exec(fs.readFileSync(path.join(ROOT,'db/schema.sql'),'utf8'));
 await db.query(`INSERT INTO tax_versions (id,effective_from,label,rules) VALUES ('demo-2023-a','2023-01-01','Illustrative · Jan 2023',$1),('demo-2023-b','2023-07-01','Illustrative · Jul 2023',$2) ON CONFLICT DO NOTHING`,[JSON.stringify(DEMO_RULES_A),JSON.stringify(DEMO_RULES_B)]);
 await db.exec(`INSERT INTO employees (id,name,team,gross_rwf) VALUES ('emp-amara','Amara Uwase','Product & Design',850000),('emp-jean','Jean Mugisha','Engineering',1200000),('emp-ines','Inès Keza','Operations',450000),('emp-paul','Paul Ishimwe','Customer care',300000) ON CONFLICT DO NOTHING`);
 const routes:Route[]=[
 {method:'GET',path:'state',handle:async()=>({employees:(await db.query('SELECT * FROM employees ORDER BY name')).rows,versions:(await db.query('SELECT * FROM tax_versions ORDER BY effective_from')).rows,runs:(await db.query('SELECT * FROM payroll_runs ORDER BY pay_date DESC')).rows,activity:(await db.query('SELECT * FROM activity ORDER BY seq DESC LIMIT 12')).rows})},
 {method:'POST',path:'versions',roles:['ADMIN'],handle:async({req,user})=>{const d=z.object({effectiveFrom:DateSchema,label:z.string().min(3).max(80),rules:RulesSchema}).strict().parse(req.body);return db.transaction(async tx=>{
  // Serialize against run creation and other rule publications on real PostgreSQL too.
  await tx.query('LOCK TABLE tax_versions IN SHARE ROW EXCLUSIVE MODE');
  const latest=await tx.query<{effective_from:string}>(`SELECT effective_from::text FROM tax_versions ORDER BY effective_from DESC LIMIT 1`);
  if(latest.rows[0]&&d.effectiveFrom<=latest.rows[0].effective_from)fail(409,'RULE_VERSION_MUST_BE_APPEND_ONLY');
  const id=uid('tax');await tx.query('INSERT INTO tax_versions (id,effective_from,label,rules) VALUES ($1,$2,$3,$4)',[id,d.effectiveFrom,d.label,JSON.stringify(d.rules)]);await audit(tx,user,'TAX_VERSION_PUBLISHED',{id,effectiveFrom:d.effectiveFrom});return {id};});}},
 {method:'POST',path:'runs',roles:['ADMIN','PAYROLL'],handle:async({req,user})=>{const d=RunSchema.parse(req.body);const key=z.string().min(8).max(100).parse(req.get('Idempotency-Key'));const digest=hash(JSON.stringify(d));return db.transaction(async tx=>{
  await tx.query('LOCK TABLE request_keys IN SHARE ROW EXCLUSIVE MODE');await tx.query('LOCK TABLE tax_versions IN SHARE MODE');
  const replay=await tx.query<{payload_hash:string;response:unknown}>('SELECT * FROM request_keys WHERE key=$1',[key]);if(replay.rows[0]){if(replay.rows[0].payload_hash!==digest)fail(409,'IDEMPOTENCY_PAYLOAD_MISMATCH');return replay.rows[0].response;}
  if((await tx.query('SELECT id FROM payroll_runs WHERE period=$1',[d.period])).rows.length)fail(409,'PERIOD_ALREADY_EXISTS');
  const vr=await tx.query<{id:string;rules:Rules;effective_from:string;label:string}>('SELECT id,rules,label,effective_from::text FROM tax_versions WHERE effective_from<=$1::date ORDER BY effective_from DESC LIMIT 1',[d.payDate]);const version=vr.rows[0];if(!version)fail(422,'NO_RULE_VERSION_FOR_PAY_DATE');
  const runId=uid('run');await tx.query('INSERT INTO payroll_runs (id,period,pay_date,tax_version_id) VALUES ($1,$2,$3,$4)',[runId,d.period,d.payDate,version.id]);
  const employees=await tx.query<{id:string;name:string;team:string;gross_rwf:string}>('SELECT *,gross_rwf::text FROM employees ORDER BY id');
  for(const e of employees.rows){const snap={employee:{id:e.id,name:e.name,team:e.team},period:d.period,payDate:d.payDate,taxVersion:{id:version.id,label:version.label,effectiveFrom:version.effective_from,rules:version.rules},...calculate(String(e.gross_rwf),version.rules)};await tx.query('INSERT INTO payslips (id,run_id,employee_id,snapshot,snapshot_sha256) VALUES ($1,$2,$3,$4,$5)',[uid('slip'),runId,e.id,JSON.stringify(snap),hash(canonical(snap))]);}
  const response={runId,status:'DRAFT',taxVersionId:version.id};await tx.query('INSERT INTO request_keys (key,payload_hash,response) VALUES ($1,$2,$3)',[key,digest,JSON.stringify(response)]);await audit(tx,user,'RUN_CREATED',{runId,...d,taxVersionId:version.id});return response;
 });}},
 {method:'GET',path:'runs/:id',handle:async({req})=>{const run=(await db.query('SELECT * FROM payroll_runs WHERE id=$1',[String(req.params.id)])).rows[0];if(!run)fail(404,'RUN_NOT_FOUND');const slips=(await db.query('SELECT * FROM payslips WHERE run_id=$1 ORDER BY employee_id',[String(req.params.id)])).rows;return {run,slips};}},
 {method:'POST',path:'runs/:id/finalize',roles:['ADMIN'],handle:async({req,user})=>db.transaction(async tx=>{const id=String(req.params.id);const q=await tx.query<{status:string}>('SELECT * FROM payroll_runs WHERE id=$1 FOR UPDATE',[id]);if(!q.rows[0])fail(404,'RUN_NOT_FOUND');if(q.rows[0].status==='FINALIZED')return {id,status:'FINALIZED',replayed:true};await tx.query("UPDATE payroll_runs SET status='FINALIZED',finalized_at=now() WHERE id=$1",[id]);await audit(tx,user,'RUN_FINALIZED',{id});return {id,status:'FINALIZED'};})},
 {method:'PATCH',path:'employees/:id',roles:['ADMIN'],handle:async({req,user})=>{const d=z.object({grossRwf:z.string().regex(/^\d{1,12}$/)}).strict().parse(req.body);return db.transaction(async tx=>{const q=await tx.query('UPDATE employees SET gross_rwf=$1 WHERE id=$2 RETURNING id',[d.grossRwf,String(req.params.id)]);if(!q.rows.length)fail(404,'EMPLOYEE_NOT_FOUND');await audit(tx,user,'SALARY_UPDATED',{id:req.params.id,grossRwf:d.grossRwf});return {updated:true};});}},
 ];
 const result=await runtime({db,root:ROOT,slug:'payslipgen',users:[{id:'sam',name:'Sam Divin',role:'ADMIN'},{id:'ines',name:'Inès Keza',role:'PAYROLL'}],routes});return {...result,db};
}
