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
  const expected=JSON.parse(execFileSync('python3',['scripts/payroll_oracle.py'],{input:JSON.stringify(cases),encoding:'utf8'}));
  cases.forEach((x,i)=>{const actual=calculate(x.gross,x.rules);for(const k of Object.keys(expected[i]))expect(actual[k as keyof typeof actual]).toBe(expected[i][k]);expect(BigInt(actual.netRwf)+BigInt(actual.incomeTaxRwf)+BigInt(actual.employeePensionRwf)).toBe(BigInt(actual.grossRwf));});
 });
});
describe('Version-pinned payroll lifecycle',()=>{
 it('requires identity, valid CSRF origin and approver role',async()=>{
  expect((await request(host).get(base+'/state')).status).toBe(401);
  expect((await request(host).post(base+'/session').send({userId:'sam',password:'demo-progress2023'})).status).toBe(403);
  expect((await request(host).post(base+'/session').set('X-Requested-With','progression').set('Origin','https://evil.example').send({userId:'sam',password:'demo-progress2023'})).status).toBe(403);
  const login=await request(host).post(base+'/session').set('X-Requested-With','progression').send({userId:'ines',password:'demo-progress2023',channel:'mobile'});
  const reply=await request(host).post(base+'/versions').set('Authorization','Bearer '+login.body.token).send({});expect(reply.status).toBe(403);
 });
 it('pins Apr and Jul to their exact effective rule versions and handles idempotent replay',async()=>{
