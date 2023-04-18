import {createService} from './service.js';
const service=await createService();
const port=Number(process.env.PORT??4016);
const express=(await import('express')).default;const host=express();
host.get('/',(_req,res)=>res.redirect('/apps/payslipgen/'));host.use('/apps/payslipgen',service.app);
const server=host.listen(port,'0.0.0.0',()=>console.log('payslipgen ready on '+port));
if('attachRealtime' in service)(service as any).attachRealtime(server);
process.once('SIGTERM',()=>{server.close();void service.dispose();});
