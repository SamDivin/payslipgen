import {hash} from '../src/server/runtime.js';
import {describe,it,expect,beforeAll,afterAll} from 'vitest';import request from 'supertest';import express from 'express';import {execFileSync} from 'node:child_process';
import {createService} from '../src/server/service.js';import {calculate,canonical,DEMO_RULES_A,DEMO_RULES_B} from '../src/shared/payroll.js';
let service:Awaited<ReturnType<typeof createService>>,host:express.Express,token:string;
const base='/apps/payslipgen/api';
const post=(path:string,body:unknown,key?:string)=>{let r=request(host).post(base+path).set('Authorization','Bearer '+token).send(body as object);return key?r.set('Idempotency-Key',key):r;};
beforeAll(async()=>{service=await createService();host=express();host.use('/apps/payslipgen',service.app);const login=await request(host).post(base+'/session').set('X-Requested-With','progression').send({userId:'sam',password:'demo-progress2023',channel:'mobile'});expect(login.status).toBe(201);token=login.body.token;},30000);
afterAll(async()=>{await service?.dispose();});
describe('Exact tax rules',()=>{
 it('matches independent Python Decimal oracle for boundaries and 250 deterministic salaries',()=>{
  const values=[0,1,59999,60000,60001,99999,100000,100001,199999,200000,200001,999999999999];let seed=17;for(let i=0;i<250;i++){seed=(seed*48271)%2147483647;values.push(seed);}
  const cases=values.flatMap(gross=>[DEMO_RULES_A,DEMO_RULES_B].map(rules=>({gross:String(gross),rules})));
