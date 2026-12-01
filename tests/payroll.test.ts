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
  const first=await post('/runs',{period:'2023-04',payDate:'2023-04-28'},'payroll-april-001');expect(first.status).toBe(201);expect(first.body.taxVersionId).toBe('demo-2023-a');
  const again=await post('/runs',{period:'2023-04',payDate:'2023-04-28'},'payroll-april-001');expect(again.body).toEqual(first.body);
  expect((await post('/runs',{period:'2023-05',payDate:'2023-05-28'},'payroll-april-001')).status).toBe(409);
  expect((await post('/runs',{period:'2023-04',payDate:'2023-04-28'},'payroll-april-002')).status).toBe(409);
  const july=await post('/runs',{period:'2023-07',payDate:'2023-07-01'},'payroll-july-001');expect(july.body.taxVersionId).toBe('demo-2023-b');
  const run=await request(host).get(base+'/runs/'+first.body.runId).set('Authorization','Bearer '+token);expect(run.body.slips).toHaveLength(4);
  for(const slip of run.body.slips)expect(slip.snapshot_sha256).toBe(hash(canonical(slip.snapshot)));
  const original=JSON.stringify(run.body.slips);
  await post('/runs/'+first.body.runId+'/finalize',{});
  const patch=await request(host).patch(base+'/employees/emp-amara').set('Authorization','Bearer '+token).send({grossRwf:'999999'});expect(patch.status).toBe(200);
  const newRules=await post('/versions',{effectiveFrom:'2024-01-01',label:'Future illustrative rules',rules:DEMO_RULES_B});expect(newRules.status).toBe(201);
  const after=await request(host).get(base+'/runs/'+first.body.runId).set('Authorization','Bearer '+token);expect(JSON.stringify(after.body.slips)).toBe(original);
  expect(after.body.run.status).toBe('FINALIZED');
  await expect(service.db.query('UPDATE payslips SET snapshot=\'{}\' WHERE run_id=$1',[first.body.runId])).rejects.toThrow(/FINALIZED_SLIP_IMMUTABLE/);
  await expect(service.db.query('DELETE FROM payslips WHERE run_id=$1',[first.body.runId])).rejects.toThrow(/FINALIZED_SLIP_IMMUTABLE/);
  await expect(service.db.query("UPDATE payroll_runs SET status='DRAFT' WHERE id=$1",[first.body.runId])).rejects.toThrow(/FINALIZED_PERIOD_LOCKED/);
  await expect(service.db.query("UPDATE tax_versions SET label='tampered' WHERE id='demo-2023-a'")).rejects.toThrow(/TAX_VERSION_IMMUTABLE/);
  await expect(service.db.query("DELETE FROM activity")).rejects.toThrow(/AUDIT_IMMUTABLE/);
 });
 it('rejects invalid dates and rules, and serializes duplicate-period submissions',async()=>{
  expect((await post('/runs',{period:'2023-09',payDate:'2023-02-30'},'bad-date-0001')).status).toBe(400);
  expect((await post('/runs',{period:'2022-01',payDate:'2022-01-28'},'old-date-0001')).status).toBe(422);
  const replies=await Promise.all([1,2].map(i=>post('/runs',{period:'2023-10',payDate:'2023-10-28'},'concurrent-oct-'+i)));expect(replies.map(r=>r.status).sort()).toEqual([201,409]);
  for(const bands of [[],[{upTo:'abc',rate:'0.1'},{upTo:null,rate:'0.3'}],[{upTo:'60000',rate:'bad'},{upTo:null,rate:'0.3'}]]) {
    const malformed=await post('/versions',{effectiveFrom:'2025-01-01',label:'Malformed rules',rules:{...DEMO_RULES_A,bands}});expect(malformed.status).toBe(400);expect(malformed.body.error).toBe('VALIDATION_ERROR');
  }
  const bad=await post('/versions',{effectiveFrom:'2025-01-01',label:'Bad bands',rules:{...DEMO_RULES_A,bands:[{upTo:'200',rate:'0.5'},{upTo:'100',rate:'0.5'}]}});expect(bad.status).toBe(400);
 });
});
