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
