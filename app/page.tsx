'use client';
import {useEffect,useState} from 'react';import {useStudio,Login,Header,Notice,Arrow,money} from './ui';
type Employee={id:string;name:string;team:string;gross_rwf:string};type Version={id:string;label:string;effective_from:string;rules:{bands:{upTo:string|null;rate:string}[]}};type Run={id:string;period:string;pay_date:string;status:string;tax_version_id:string};
type Slip={id:string;snapshot_sha256:string;snapshot:{employee:{name:string;team:string};period:string;payDate:string;taxVersion:{id:string;label:string};grossRwf:string;incomeTaxRwf:string;employeePensionRwf:string;employerPensionRwf:string;netRwf:string}};
export default function Page(){
 const s=useStudio('payslipgen'),[tab,setTab]=useState('Payroll'),[employees,setEmployees]=useState<Employee[]>([]),[versions,setVersions]=useState<Version[]>([]),[runs,setRuns]=useState<Run[]>([]),[activity,setActivity]=useState<any[]>([]),[selectedRun,setSelectedRun]=useState<Run|null>(null),[slips,setSlips]=useState<Slip[]>([]),[selectedSlip,setSelectedSlip]=useState(''),[period,setPeriod]=useState('2023-04'),[payDate,setPayDate]=useState('2023-04-28');
 const slip=slips.find(x=>x.id===selectedSlip)??slips[0],snapshot=slip?.snapshot;
 async function refresh(){const data=await s.api('state');setEmployees(data.employees);setVersions(data.versions);setRuns(data.runs);setActivity(data.activity);}
 async function load(id:string){const data=await s.api('runs/'+id);setSelectedRun(data.run);setSlips(data.slips);setSelectedSlip(data.slips[0]?.id??'');}
 useEffect(()=>{if(s.user)s.action(refresh);},[s.user?.id]);
 const total=slips.reduce((a,x)=>a+Number(x.snapshot.netRwf),0);const gross=slips.reduce((a,x)=>a+Number(x.snapshot.grossRwf),0);
 return <main className="shell"><Header name="PaySlipGen" caption="PEOPLE OPERATIONS / PAYROLL STUDIO" user={s.user} tabs={['Payroll','Tax versions','Activity']} tab={tab} setTab={setTab} logout={s.logout}/><Notice message={s.message} dismiss={()=>s.setMessage('')}/>
