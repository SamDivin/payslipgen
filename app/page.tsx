'use client';
import {useEffect,useState} from 'react';import {useStudio,Login,Header,Notice,Arrow,money} from './ui';
type Employee={id:string;name:string;team:string;gross_rwf:string};type Version={id:string;label:string;effective_from:string;rules:{bands:{upTo:string|null;rate:string}[]}};type Run={id:string;period:string;pay_date:string;status:string;tax_version_id:string};
type Slip={id:string;snapshot_sha256:string;snapshot:{employee:{name:string;team:string};period:string;payDate:string;taxVersion:{id:string;label:string};grossRwf:string;incomeTaxRwf:string;employeePensionRwf:string;employerPensionRwf:string;netRwf:string}};
export default function Page(){
 const s=useStudio('payslipgen'),[tab,setTab]=useState('Payroll'),[employees,setEmployees]=useState<Employee[]>([]),[versions,setVersions]=useState<Version[]>([]),[runs,setRuns]=useState<Run[]>([]),[activity,setActivity]=useState<any[]>([]),[selectedRun,setSelectedRun]=useState<Run|null>(null),[slips,setSlips]=useState<Slip[]>([]),[selectedSlip,setSelectedSlip]=useState(''),[period,setPeriod]=useState('2023-04'),[payDate,setPayDate]=useState('2023-04-28');
