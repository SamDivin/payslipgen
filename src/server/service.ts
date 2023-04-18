import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {z} from 'zod';import {openDatabase,type Database} from './database.js';import {runtime,uid,hash,audit,fail,type Route} from './runtime.js';
import {calculate,canonical,RulesSchema,DEMO_RULES_A,DEMO_RULES_B,type Rules} from '../shared/payroll.js';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const DateSchema=z.iso.date().refine(d=>Number(d.slice(0,4))>=1900&&Number(d.slice(0,4))<=2100,'Supported years: 1900–2100');
const RunSchema=z.object({period:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),payDate:DateSchema}).strict().refine(d=>d.payDate.startsWith(d.period),'Pay date must belong to period');
export async function createService(injected?:Database){
 const db=injected??await openDatabase();await db.exec(fs.readFileSync(path.join(ROOT,'db/schema.sql'),'utf8'));
