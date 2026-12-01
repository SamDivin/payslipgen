import Decimal from 'decimal.js';
import { z } from 'zod';
Decimal.set({precision:40,rounding:Decimal.ROUND_HALF_EVEN});
export const RulesSchema=z.object({bands:z.array(z.object({upTo:z.string().regex(/^\d+$/).nullable(),rate:z.string().regex(/^(0(\.\d+)?|1(\.0+)?)$/)}).strict()).min(1).max(12),employeePensionRate:z.string().regex(/^0(\.\d+)?$/),employerPensionRate:z.string().regex(/^0(\.\d+)?$/)}).strict().superRefine((r,c)=>{const rate=/^(0(\.\d+)?|1(\.0+)?)$/;if(!r.bands.length||!r.bands.every(b=>(b.upTo===null||/^\d+$/.test(b.upTo))&&rate.test(b.rate))||!/^0(\.\d+)?$/.test(r.employeePensionRate))return;let prev=new Decimal(-1);r.bands.forEach((b,i)=>{if(b.upTo===null){if(i!==r.bands.length-1)c.addIssue({code:'custom',message:'Only final band may be unbounded'});}else{if(new Decimal(b.upTo).lte(prev))c.addIssue({code:'custom',message:'Bands must increase'});prev=new Decimal(b.upTo);}});if(Decimal.max(...r.bands.map(b=>new Decimal(b.rate))).plus(r.employeePensionRate).gt(1))c.addIssue({code:'custom',message:'Tax and employee pension cannot exceed gross'});if(r.bands.at(-1)?.upTo!==null)c.addIssue({code:'custom',message:'Final band must be unbounded'});});
export type Rules=z.infer<typeof RulesSchema>;
export const DEMO_RULES_A:Rules={bands:[{upTo:'60000',rate:'0'},{upTo:'100000',rate:'0.10'},{upTo:'200000',rate:'0.20'},{upTo:null,rate:'0.30'}],employeePensionRate:'0.03',employerPensionRate:'0.05'};
export const DEMO_RULES_B:Rules={bands:[{upTo:'100000',rate:'0'},{upTo:'200000',rate:'0.15'},{upTo:'400000',rate:'0.25'},{upTo:null,rate:'0.30'}],employeePensionRate:'0.04',employerPensionRate:'0.06'};
export function calculate(grossText:string,rules:Rules){
 const gross=new Decimal(grossText);if(!gross.isInteger()||gross.lt(0)||gross.gt('999999999999'))throw Error('Invalid gross');
 let previous=new Decimal(0),tax=new Decimal(0);const bands:{taxable:string;rate:string;tax:string}[]=[];
 for(const band of rules.bands){const top=band.upTo===null?gross:Decimal.min(gross,band.upTo);const taxable=Decimal.max(0,top.minus(previous));const amount=taxable.mul(band.rate);tax=tax.add(amount);bands.push({taxable:taxable.toFixed(0),rate:band.rate,tax:amount.toFixed(4)});if(band.upTo!==null)previous=new Decimal(band.upTo);}
 const incomeTax=tax.toDecimalPlaces(0),pension=gross.mul(rules.employeePensionRate).toDecimalPlaces(0),employerPension=gross.mul(rules.employerPensionRate).toDecimalPlaces(0),net=gross.minus(incomeTax).minus(pension);
 if(net.lt(0))throw Error('Deductions exceed gross');
 return {grossRwf:gross.toFixed(0),incomeTaxRwf:incomeTax.toFixed(0),employeePensionRwf:pension.toFixed(0),employerPensionRwf:employerPension.toFixed(0),netRwf:net.toFixed(0),bands};
}

export function canonical(value:unknown):string { if(value===null||typeof value!=='object')return JSON.stringify(value);if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical((value as Record<string,unknown>)[k])).join(',')+'}'; }
