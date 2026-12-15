{
'use strict';
/* ================= helpers ================= */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const r2=n=>Math.round((+n||0)*100)/100;
const num=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
const sum=(a,f=x=>x)=>r2(a.reduce((s,x)=>s+(+f(x)||0),0));
const money=n=>(r2(n)<0?'−':'')+'₹'+Math.abs(r2(n)).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const m0=n=>(n<0?'−':'')+'₹'+Math.abs(Math.round(n)).toLocaleString('en-IN');
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const dOf=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(s,n)=>{const d=dOf(s);d.setDate(d.getDate()+n);return ymd(d)};
const diffDays=(a,b)=>Math.round((dOf(b)-dOf(a))/864e5);
const fmtD=s=>s?dOf(s).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}):'';
const expFmt=s=>s?s.slice(5,7)+'/'+s.slice(2,4):'';
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-');
let CLK=null; /* clock override used only while building sample data */
const today=()=>CLK?CLK.date:ymd(new Date());
const nowT=()=>{if(CLK)return CLK.time;const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())};
const words=n=>{
  const a=['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  const b=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
  const two=x=>x<20?a[x]:b[Math.floor(x/10)]+(x%10?' '+a[x%10]:'');
  const three=x=>(x>=100?a[Math.floor(x/100)]+' Hundred'+(x%100?' ':''):'')+(x%100?two(x%100):'');
  n=Math.abs(r2(n));let r=Math.floor(n);const p=Math.round((n-r)*100);
  const cr=Math.floor(r/1e7);r%=1e7;const l=Math.floor(r/1e5);r%=1e5;const th=Math.floor(r/1e3);r%=1e3;
  let s='';if(cr)s+=three(cr)+' Crore ';if(l)s+=two(l)+' Lakh ';if(th)s+=two(th)+' Thousand ';if(r)s+=three(r);
  s=s.trim()||'Zero';return 'Rupees '+s+(p?' and '+two(p)+' Paise':'')+' Only';
};

/* ================= constants ================= */
const KEY='hospital-billing-his-v1';
const MODES=['Cash','Card','UPI','Cheque','Online'];
const REF_LABEL={Card:'card last 4 digits / approval code',UPI:'UPI transaction ID',Cheque:'cheque number and bank',Online:'UTR / bank reference'};
const CATS=['Registration','Consultation','Emergency','Laboratory','Radiology','Procedure','OT','Room','Nursing','Pharmacy','Consumables','Implants','Package','Other'];
const IP_CATS=['Consultation','Laboratory','Radiology','Procedure','OT','Nursing','Consumables','Implants','Package','Other'];
const PROP_CATS=['Consultation','Procedure','OT','Nursing']; /* room-associated charges (proportionate deduction) */
const ROLES=['Billing Executive','Cashier','Billing Supervisor'];
const DISC_REASONS=['Senior citizen','Staff / dependant','Management approval','Hospital policy','Camp / scheme','Other'];
const BT={OP:['OPB','OP bill'],ER:['ERB','Emergency bill'],DX:['DGB','Diagnostics bill'],PH:['PHB','Pharmacy tax invoice'],IP:['IPB','IP final bill']};
const ID_TYPES=['Aadhaar','PAN','Voter ID','Driving licence','Passport','None'];
/* full ID number rules per proof type: label, example, normaliser, format check, display */
const ID_RULES={
  'Aadhaar':{label:'Aadhaar number (12 digits)',ph:'1234 5678 9012',norm:s=>s.replace(/\D/g,''),re:/^[2-9]\d{11}$/,err:'Aadhaar must be 12 digits and cannot start with 0 or 1',show:s=>s.replace(/(\d{4})(?=\d)/g,'$1 '),mask:s=>s.length===12?'XXXX XXXX '+s.slice(8):s},
  'PAN':{label:'PAN number (10 characters)',ph:'ABCDE1234F',norm:s=>s.toUpperCase().replace(/[^A-Z0-9]/g,''),re:/^[A-Z]{5}\d{4}[A-Z]$/,err:'PAN must be 5 letters, 4 digits, 1 letter (e.g. ABCDE1234F)'},
  'Voter ID':{label:'Voter ID (EPIC) number',ph:'ABC1234567',norm:s=>s.toUpperCase().replace(/[^A-Z0-9]/g,''),re:/^[A-Z]{3}\d{7}$/,err:'Voter ID must be 3 letters followed by 7 digits (e.g. ABC1234567)'},
  'Driving licence':{label:'Driving licence number',ph:'TN01 20190012345',norm:s=>s.toUpperCase().replace(/[^A-Z0-9]/g,''),re:/^[A-Z]{2}\d{13}$/,err:'Driving licence must be 2 letters + 13 digits (e.g. TN01 20190012345)',show:s=>s.length===15?s.slice(0,4)+' '+s.slice(4):s},
  'Passport':{label:'Passport number',ph:'A1234567',norm:s=>s.toUpperCase().replace(/[^A-Z0-9]/g,''),re:/^[A-Z]\d{7}$/,err:'Passport number must be 1 letter followed by 7 digits (e.g. A1234567)'},
  'None':{label:'ID number',ph:'Not required',norm:()=>'',re:/^$/,err:''}};
const idShow=p=>{if(!p||!p.idNo||p.idType==='None')return'Not recorded';const r=ID_RULES[p.idType];return `${p.idType} · ${r&&r.mask?r.mask(p.idNo):r&&r.show?r.show(p.idNo):p.idNo}`};

/* ================= state ================= */
let S=null;
const UI={route:'dashboard',draft:{},q:{},bf:{from:'',to:'',type:'',status:'',q:''},adm:null,keepAdm:false,ad:{},pc:{},tr:{},den:{},rep:'collection',rf:'',rt:'',mst:'tariff',mref:null,csv:null};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const load=()=>{try{const j=localStorage.getItem(KEY);if(j){const o=JSON.parse(j);if(o&&o.v===1)return o}}catch(e){}return null};
const fy=()=>{const d=dOf(today());const y=d.getMonth()>=3?d.getFullYear():d.getFullYear()-1;return pad(y%100)+pad((y+1)%100)};
const nextNo=p=>{S.seq[p]=(S.seq[p]||0)+1;return p==='UH'?'UH'+(100000+S.seq[p]):p+'/'+fy()+'/'+String(S.seq[p]).padStart(5,'0')};
const log=(action,ref,detail='')=>{S.audit.unshift({t:today()+' '+nowT(),user:S.user.name,role:S.user.role,action,ref:ref||'',detail});if(S.audit.length>1500)S.audit.length=1500};
const sup=()=>S.user.role==='Billing Supervisor';

/* ================= lookups ================= */
const pat=u=>S.patients.find(p=>p.uhid===u);
const admOf=n=>S.adms.find(a=>a.no===n);
const wardOf=c=>S.wards.find(w=>w.code===c);
const tarOf=c=>S.tariff.find(t=>t.code===c);
const drugOf=c=>S.drugs.find(d=>d.code===c);
const docOf=id=>S.doctors.find(d=>d.id===id);
const claimOf=n=>S.claims.find(c=>c.no===n);
const billOf=n=>S.bills.find(b=>b.no===n);
const pname=u=>pat(u)?.name||'';
const corpOf=c=>(S.corps||[]).find(x=>x.code===c);
const pkgOf=c=>(S.pkgs||[]).find(x=>x.code===c);
const invOf=n=>(S.corpInv||[]).find(x=>x.no===n);
const PAYERS={Self:'Self pay',Insurance:'Insurance / TPA (cashless)',Corporate:'Corporate (credit)',Scheme:'Government scheme (CMCHIS / PM-JAY)'};
const payerText=p=>p.payer==='Insurance'?`${p.insurer} via ${p.tpa}`:p.payer==='Corporate'?`Corporate – ${corpOf(p.corp)?.name||p.corp}${p.empId?' · emp '+p.empId+(p.rel&&p.rel!=='Self'?' ('+p.rel+')':''):''}`:p.payer==='Scheme'?`${p.scheme} · card ${p.schemeId}`:'Self pay';
const curStay=a=>a.stays[a.stays.length-1];
const occupant=bed=>S.adms.find(a=>a.status!=='Discharged'&&curStay(a).bed===bed);
const ipDays=a=>Math.max(1,diffDays(a.date,a.dischargeDate||today()));

/* ================= cash shifts ================= */
const curShift=()=>CLK?S.shifts.find(s=>s.id===CLK.shift):S.shifts.find(s=>s.status==='Open'&&s.user===S.user.name);
const openShift=float=>{const s={id:'SH'+(S.seq.SH=(S.seq.SH||0)+1),user:S.user.name,date:today(),openT:nowT(),float:r2(float),status:'Open'};S.shifts.push(s);log('Cash shift opened',s.id,'Opening float '+money(float));return s};
const shiftExp=sh=>{const rc=S.receipts.filter(r=>r.shift===sh.id),rf=S.refunds.filter(r=>r.shift===sh.id);const by={};
  for(const m of MODES)by[m]={in:sum(rc.filter(r=>r.mode===m),r=>r.amount),out:sum(rf.filter(r=>r.mode===m),r=>r.amount)};
  return{by,rc,rf,cash:r2(sh.float+by.Cash.in-by.Cash.out),total:r2(sum(rc,r=>r.amount)-sum(rf,r=>r.amount))}};

/* ================= receipts / refunds ================= */
const addReceipt=o=>{const r={no:nextNo('RCT'),date:today(),time:nowT(),user:S.user.name,shift:curShift()?.id||'',ref:'',...o,amount:r2(o.amount)};S.receipts.push(r);
  log('Receipt',r.no,`${o.kind} ${money(r.amount)} by ${o.mode}${o.billNo?' against '+o.billNo:''}${o.admNo?' for '+o.admNo:''}`);return r};
const addRefund=o=>{const r={no:nextNo('RFD'),date:today(),time:nowT(),user:S.user.name,shift:curShift()?.id||'',approvedBy:S.user.name,ref:'',...o,amount:r2(o.amount)};S.refunds.push(r);
  log('Refund',r.no,`${money(r.amount)} by ${o.mode} – ${o.reason}`);return r};

/* ================= bill lines ================= */
const rateFor=(t,cls)=>t.var&&cls?r2(t.rate*(S.cfg.factors[cls]||1)):t.rate;
const svcLine=(t,qty=1,cls)=>{const rate=rateFor(t,cls);const l={code:t.code,name:t.name,cat:t.cat,qty,rate,amt:r2(rate*qty)};if(t.np)l.np=1;if(t.days)l.days=t.days;return l};
const medLine=(d,qty=1,gst=true)=>{const l={code:d.code,name:d.name,cat:'Pharmacy',qty,rate:d.mrp,amt:r2(d.mrp*qty),batch:d.batch,exp:d.exp,hsn:d.hsn||'3004',med:1};if(gst)l.gst=d.gst;if(d.np)l.np=1;return l};
const consultLine=(doc,uhid)=>{
  const fu=S.bills.find(b=>b.uhid===uhid&&b.type==='OP'&&b.status!=='Cancelled'&&diffDays(b.date,today())<=S.cfg.followupDays&&b.items.some(i=>i.doc===doc.id&&i.rate>0));
  return fu?{code:'CON-'+doc.id,name:`Follow-up consultation – ${doc.name} (free within ${S.cfg.followupDays} days of ${fu.no})`,cat:'Consultation',qty:1,rate:0,amt:0,doc:doc.id}
    :{code:'CON-'+doc.id,name:`Consultation – ${doc.name}, ${doc.dept}`,cat:'Consultation',qty:1,rate:doc.fee,amt:doc.fee,doc:doc.id}};
const totals=(items,disc)=>{const gross=sum(items,i=>i.amt);const d=r2(Math.min(Math.max(0,disc||0),gross));const net=r2(gross-d);const f=gross?net/gross:1;let gst=0;
  for(const i of items)if(i.gst){const v=i.amt*f;gst+=v-v/(1+i.gst/100)}return{gross,disc:d,net,gst:r2(gst)}};

/* ================= bills ================= */
const createBill=o=>{const tt=totals(o.items,o.disc);
  const b={no:nextNo(BT[o.type][0]),type:o.type,uhid:o.uhid||'',walk:o.walk||null,date:today(),time:nowT(),items:o.items.map(i=>({...i})),gross:tt.gross,disc:tt.disc,discPct:o.discPct||0,discReason:o.reason||'',net:tt.net,gst:tt.gst,ref:o.ref||'',extra:o.extra||null,user:S.user.name,returns:[],status:'Active'};
  if(o.credit&&o.credit.amt>0)b.credit={corp:o.credit.corp,amt:r2(Math.min(o.credit.amt,b.net)),inv:null};
  S.bills.push(b);
  for(const i of b.items)if(i.med){const d=drugOf(i.code);if(d)d.stock-=i.qty}
  log('Bill generated',b.no,`${BT[o.type][1]} for ${b.uhid?pname(b.uhid):b.walk?.name||'walk-in'} – ${money(b.net)}${b.disc?` (discount ${money(b.disc)}, ${b.discReason})`:''}${b.credit?` – ${money(b.credit.amt)} on credit to ${corpOf(b.credit.corp)?.name}`:''}`);
  for(const p of o.pays||[]){const amt=p.amount==='FULL'?b.net:num(p.amount);if(amt>0)addReceipt({uhid:b.uhid,billNo:b.no,kind:'Bill payment',mode:p.mode,ref:p.ref||'',amount:amt})}
  return b};
const billPaid=b=>r2(sum(S.receipts.filter(r=>r.billNo===b.no&&!r.admNo),r=>r.amount)-sum(S.refunds.filter(r=>r.billNo===b.no&&!r.admNo),r=>r.amount));
const billNet=b=>r2(b.net-sum(b.returns,x=>x.amt));
const billDue=b=>{if(b.status==='Cancelled')return 0;if(b.type==='IP'){const a=admOf(b.admNo);return a?Math.max(0,ipCalc(a).balance):0}return r2(billNet(b)-(b.credit?.amt||0)-billPaid(b))};
const billState=b=>b.status==='Cancelled'?'Cancelled':billDue(b)>0.009?'Due':'Paid';
const retQ=(b,i)=>sum(b.returns.filter(x=>x.i===i),x=>x.qty);
const cancelBill=(b,reason)=>{const paid=billPaid(b);b.status='Cancelled';b.cancel={reason,by:S.user.name,t:today()+' '+nowT()};
  for(const [k,i] of b.items.entries())if(i.med){const d=drugOf(i.code);if(d)d.stock+=i.qty-retQ(b,k)}
  log('Bill cancelled',b.no,reason);
  if(paid>0)addRefund({uhid:b.uhid,billNo:b.no,amount:paid,mode:'Cash',reason:'Bill cancelled – '+reason})};
const returnItems=(b,list,mode)=>{const f=b.gross?b.net/b.gross:1;let tot=0;
  for(const {i,qty} of list){const it=b.items[i];const amt=r2(it.rate*qty*f);b.returns.push({i,qty,amt,date:today(),t:nowT()});tot+=amt;const d=drugOf(it.code);if(d&&it.med)d.stock+=qty}
  tot=r2(tot);log('Pharmacy return',b.no,`${list.length} item(s), ${money(tot)}`);
  const over=r2(billPaid(b)-(billNet(b)-(b.credit?.amt||0)));if(over>0)addRefund({uhid:b.uhid,billNo:b.no,amount:over,mode,reason:'Medicine return'});return tot};

/* ================= in-patient ================= */
const postCharge=(a,t,qty,src,date)=>{const l={...svcLine(t,qty,wardOf(curStay(a).ward).cls),id:'L'+(S.seq.L=(S.seq.L||0)+1),date:date||today(),src:src||'Billing',user:S.user.name};a.charges.push(l);return l};
const issueMed=(a,d,qty)=>{const l={...medLine(d,qty,false),id:'L'+(S.seq.L=(S.seq.L||0)+1),date:today(),src:'Pharmacy',user:S.user.name};a.charges.push(l);d.stock-=qty;return l};
const admit=o=>{
  const a={no:nextNo('ADM'),uhid:o.uhid,date:today(),time:nowT(),doctor:o.doctor,dx:o.dx||'',type:o.type||'Planned',payer:o.payer,stays:[{ward:o.ward,bed:o.bed,from:today()}],charges:[],status:'Admitted',disc:null,claim:null,user:S.user.name};
  S.adms.push(a);
  postCharge(a,tarOf('IPREG'),1,'Admission desk');postCharge(a,tarOf('MRD'),1,'Admission desk');
  log('Admission',a.no,`${pname(a.uhid)} admitted to ${wardOf(o.ward).name} ${o.bed} under ${docOf(o.doctor)?.name}`);
  if(o.payer==='Corporate'){const p=pat(o.uhid);a.corp={code:p.corp,letter:o.letter||'',limit:r2(num(o.limit))};log('Corporate credit',a.no,`${corpOf(p.corp)?.name} – letter ${o.letter||'pending'}, limit ${o.limit?money(o.limit):'open'}`)}
  if(o.payer==='Scheme'){const p=pat(o.uhid);const pk=pkgOf(o.pkg);
    const c={no:nextNo('PA'),kind:'Scheme',pkg:pk.code,admNo:a.no,uhid:a.uhid,insurer:p.scheme,tpa:'Scheme portal',policy:p.schemeId,si:0,copay:0,roomCap:0,icuCap:0,requested:pk.rate,approved:0,enh:[],finalApproved:null,claimed:null,status:'Submitted',log:[],settled:null};
    c.log.push({d:today(),t:nowT(),s:'Submitted',amt:c.requested,note:`Pre-auth raised on scheme portal for package ${pk.code} – ${pk.name}`,u:S.user.name});
    S.claims.push(c);a.claim=c.no;log('Scheme: pre-auth submitted',c.no,`${p.scheme} – ${pk.code} ${money(pk.rate)}`)}
  if(o.payer==='Insurance'){const p=pat(o.uhid);
    const c={no:nextNo('PA'),kind:'Insurance',admNo:a.no,uhid:a.uhid,insurer:p.insurer,tpa:p.tpa,policy:p.policy,si:p.si||0,copay:p.copay||0,roomCap:S.cfg.roomCap,icuCap:S.cfg.icuCap,requested:r2(o.estimate||0),approved:0,enh:[],finalApproved:null,claimed:null,status:'Submitted',log:[],settled:null};
    c.log.push({d:today(),t:nowT(),s:'Submitted',amt:c.requested,note:'Pre-authorization request sent with estimate',u:S.user.name});
    S.claims.push(c);a.claim=c.no;log('TPA: pre-auth submitted',c.no,`${p.insurer} / ${p.tpa} – estimate ${money(c.requested)}`)}
  return a};
const erToIp=(b,o)=>{const a=admit({...o,uhid:b.uhid,type:'Emergency'});
  for(const i of b.items){const l={...i,id:'L'+(S.seq.L=(S.seq.L||0)+1),date:b.date,src:'Emergency (moved from '+b.no+')',user:S.user.name};delete l.gst;a.charges.push(l)}
  b.status='Cancelled';b.cancel={reason:'Moved to IP account '+a.no,by:S.user.name,t:today()+' '+nowT()};log('ER bill moved to IP',b.no,'→ '+a.no);return a};
const transfer=(a,ward,bed,reason)=>{const last=curStay(a);const s={ward,bed,from:today()};
  if(last.from===today()&&a.stays.length>1)a.stays[a.stays.length-1]=s;else if(last.from===today())a.stays[0]=s;else a.stays.push(s);
  log('Bed transfer',a.no,`${last.bed} → ${bed}${reason?' – '+reason:''}`)};
const stayLines=a=>{
  const end=a.dischargeDate||today();const total=Math.max(1,diffDays(a.date,end));
  let inc=Math.max(0,...a.charges.filter(c=>!c.x&&c.days).map(c=>c.days));
  const out=[];let used=0;
  a.stays.forEach((s,i)=>{const nx=a.stays[i+1];const d=nx?Math.max(0,Math.min(diffDays(s.from,nx.from),total-used)):Math.max(0,total-used);used+=d;
    const inPkg=Math.min(inc,d);inc-=inPkg;const q=d-inPkg;const w=wardOf(s.ward);
    if(q>0){const note=inPkg?` (+${inPkg} day${inPkg>1?'s':''} in package)`:'';
      out.push({code:'BED',name:`Bed charges – ${w.name}, ${s.bed}${note}`,cat:'Room',qty:q,rate:w.bed,amt:r2(q*w.bed),ward:w.code,date:s.from,src:'Auto (per day)'},
        {code:'NUR',name:`Nursing care – ${w.name}`,cat:'Nursing',qty:q,rate:w.nur,amt:r2(q*w.nur),ward:w.code,date:s.from,src:'Auto (per day)'},
        {code:'RMO',name:`Duty medical officer – ${w.name}`,cat:'Consultation',qty:q,rate:w.rmo,amt:r2(q*w.rmo),ward:w.code,date:s.from,src:'Auto (per day)'})}});
  return out};
const claimCalc=(c,lines,gross)=>{
  if(c.kind==='Scheme'&&c.status!=='Rejected'){const pk=pkgOf(c.pkg);const eligible=pk?pk.rate:0;const limit=c.finalApproved!=null?c.finalApproved:(c.approved||0);const insurerPays=r2(Math.max(0,Math.min(eligible,limit)));
    return{scheme:true,pkg:pk,np:0,roomExcess:0,ratio:1,propBase:0,prop:0,admissible:eligible,copay:0,eligible,limit,insurerPays,shortfall:r2(eligible-insurerPays)}}
  if(c.status==='Rejected')return{np:0,roomExcess:0,ratio:1,propBase:0,prop:0,admissible:0,copay:0,eligible:0,limit:0,insurerPays:0,shortfall:0,rejected:true};
  const np=sum(lines.filter(l=>l.np),l=>l.amt);let roomExcess=0,ratio=1;
  for(const l of lines.filter(l=>l.cat==='Room')){const w=wardOf(l.ward);const icu=w.cls==='ICU';const cap=r2(c.si*(icu?c.icuCap:c.roomCap)/100);
    if(cap>0&&l.rate>cap){roomExcess+=(l.rate-cap)*l.qty;if(!icu)ratio=Math.min(ratio,cap/l.rate)}}
  const propBase=sum(lines.filter(l=>PROP_CATS.includes(l.cat)&&!l.np&&!(l.ward&&wardOf(l.ward).cls==='ICU')),l=>l.amt);
  const prop=r2(propBase*(1-ratio));
  const admissible=r2(Math.max(0,gross-np-roomExcess-prop));const copay=r2(admissible*c.copay/100);const eligible=r2(admissible-copay);
  const limit=c.finalApproved!=null?c.finalApproved:(c.approved||0);
  const insurerPays=r2(Math.max(0,Math.min(eligible,limit,c.si||Infinity)));
  return{np,roomExcess:r2(roomExcess),ratio,propBase,prop,admissible,copay,eligible,limit,insurerPays,shortfall:r2(eligible-insurerPays)}};
const ipCalc=a=>{const lines=[...stayLines(a),...a.charges.filter(c=>!c.x)];const gross=sum(lines,l=>l.amt);const disc=r2(Math.min(a.disc?.amt||0,gross));const net=r2(gross-disc);
  const adv=sum(S.receipts.filter(r=>r.admNo===a.no),r=>r.amount);const ref=sum(S.refunds.filter(r=>r.admNo===a.no),r=>r.amount);
  const c=a.claim?claimOf(a.claim):null;const tpa=c?claimCalc(c,lines,gross):null;const insurer=tpa?tpa.insurerPays:0;
  const npAmt=sum(lines.filter(l=>l.np),l=>l.amt);
  const writeOff=c&&c.kind==='Scheme'&&!tpa.rejected?r2(Math.max(0,net-insurer)):0;
  const corp=a.corp?r2(Math.max(0,Math.min(net-npAmt,a.corp.limit>0?a.corp.limit:Infinity))):0;
  const patientShare=r2(Math.max(0,net-insurer-corp-writeOff));const balance=r2(patientShare-adv+ref);
  const byCat={};for(const l of lines)byCat[l.cat]=r2((byCat[l.cat]||0)+l.amt);
  return{lines,gross,disc,net,adv,ref,tpa,insurer,corp,writeOff,patientShare,balance,byCat,days:ipDays(a),claim:c}};
const initDischarge=a=>{a.status='Discharge initiated';a.dischargeDate=today();a.disT=nowT();a.dc={};log('Discharge initiated',a.no,pname(a.uhid))};
/* department clearance: every department confirms its charges are posted before the final bill */
const CLR_DEPTS=a=>['Ward / nursing','Pharmacy','Laboratory','Radiology',...(a.charges.some(c=>!c.x&&['OT','Implants'].includes(c.cat))?['OT']:[])];
const pendingDepts=a=>CLR_DEPTS(a).filter(d=>!(a.dc&&a.dc[d]));
const confirmDept=(a,d,note)=>{a.dc=a.dc||{};a.dc[d]={by:S.user.name,t:today()+' '+nowT(),note:note||'No pending charges'};log('Department clearance',a.no,`${d} – ${note||'no pending charges'}`)};
/* discharge turnaround time (minutes) */
const tmin=s=>{const[d,t]=String(s).split(' ');const x=dOf(d);const[h,m]=(t||'0:0').split(':').map(Number);x.setHours(h,m,0,0);return Math.round(x.getTime()/6e4)};
const fmtMin=m=>m==null?'–':(m<0?'0m':(Math.floor(m/60)?Math.floor(m/60)+'h ':'')+(m%60)+'m');
const tatOf=a=>{if(!a.dischargeDate||!a.disT)return null;const s=tmin(a.dischargeDate+' '+a.disT);const fb=a.finalBill&&billOf(a.finalBill);const bill=fb?tmin(fb.date+' '+fb.time)-s:null;
  const end=a.clrT?tmin(a.clrT):tmin(ymd(new Date())+' '+pad(new Date().getHours())+':'+pad(new Date().getMinutes()));
  return{toBill:bill,toClear:a.clrT&&fb?tmin(a.clrT)-tmin(fb.date+' '+fb.time):null,total:end-s,done:!!a.clrT,target:a.claim?S.cfg.tatIns:S.cfg.tatSelf}};
const bump=m=>{if(!CLK)return;const[h,mm]=CLK.time.split(':').map(Number);const t=Math.min(23*60+59,h*60+mm+m);CLK.time=pad(Math.floor(t/60))+':'+pad(t%60)};
const finalBill=a=>{const c=ipCalc(a);
  const b={no:nextNo('IPB'),type:'IP',admNo:a.no,uhid:a.uhid,date:today(),time:nowT(),items:c.lines.map(l=>({...l})),gross:c.gross,disc:c.disc,discReason:a.disc?.reason||'',net:c.patientShare,insurer:c.insurer,writeOff:c.writeOff,gst:0,ref:docOf(a.doctor)?.name||'',user:S.user.name,returns:[],status:'Active'};
  if(c.corp>0)b.credit={corp:a.corp.code,amt:c.corp,inv:null};
  S.bills.push(b);a.finalBill=b.no;a.status='Final bill';log('IP final bill',b.no,`${pname(a.uhid)} – gross ${money(c.gross)}, insurer ${money(c.insurer)}${c.corp?', corporate '+money(c.corp):''}${c.writeOff?', scheme write-off '+money(c.writeOff):''}, patient ${money(c.patientShare)}`);return b};
const settleIp=(a,mode,ref)=>{const c=ipCalc(a);
  if(c.balance>0.009)return addReceipt({uhid:a.uhid,admNo:a.no,billNo:a.finalBill,kind:'Final settlement',mode,ref,amount:c.balance});
  if(c.balance<-0.009)return addRefund({uhid:a.uhid,admNo:a.no,billNo:a.finalBill,amount:-c.balance,mode,ref,reason:'Excess advance refunded at discharge'})};
const clearIp=a=>{a.status='Discharged';a.clearance=nextNo('CLR');a.clrT=today()+' '+nowT();log('Billing clearance',a.clearance,`${a.no} – ${pname(a.uhid)} cleared for discharge`)};
const claimStep=(c,s,o={})=>{const p=c.status;let label=s;
  if(s==='Query replied'){s=c.qFrom||'Submitted';label='Query replied'}
  if(s==='Query raised')c.qFrom=p;
  if(s==='Approved'&&p==='Enhancement requested'){const e=c.enh[c.enh.length-1];const v=r2(num(o.amt));c.approved=r2(c.approved+v);if(e)e.st=v>0?'Approved '+money(v):'Denied'}
  else if(s==='Approved')c.approved=r2(num(o.amt));
  if(s==='Enhancement requested')c.enh.push({d:today(),amt:r2(num(o.amt)),st:'Requested'});
  if(s==='Final bill sent'){c.claimed=r2(num(o.amt));c.sent=today()}
  if(s==='Final approved')c.finalApproved=r2(num(o.amt));
  if(s==='Settled'){c.settled={amt:r2(num(o.amt)),tds:r2(num(o.tds)),utr:o.utr||'',date:today()};c.settled.disallow=r2((c.finalApproved||0)-c.settled.amt-c.settled.tds)}
  c.status=s;const amt=o.amt!=null&&o.amt!==''?r2(num(o.amt)):null;
  c.log.push({d:today(),t:nowT(),s:label,amt,note:o.note||'',u:S.user.name});
  log('TPA: '+label.toLowerCase(),c.no,(amt!=null?money(amt)+' ':'')+(o.note||''))};

/* ================= corporate credit ================= */
const unbilled=code=>S.bills.filter(b=>b.status!=='Cancelled'&&b.credit&&b.credit.corp===code&&!b.credit.inv);
const raiseInvoice=code=>{const l=unbilled(code);const inv={no:nextNo('CINV'),corp:code,date:today(),time:nowT(),bills:l.map(b=>b.no),total:sum(l,b=>b.credit.amt),received:[],user:S.user.name};
  for(const b of l)b.credit.inv=inv.no;S.corpInv.push(inv);log('Corporate invoice raised',inv.no,`${corpOf(code)?.name} – ${l.length} bills, ${money(inv.total)}`);return inv};
const invRecd=i=>sum(i.received,r=>r.amt+r.tds+(r.disallow||0));
const invBal=i=>r2(i.total-invRecd(i));
const invDue=i=>addDays(i.date,corpOf(i.corp)?.days||30);
const invState=i=>invBal(i)<=0.009?'Paid':today()>invDue(i)?'Overdue':i.received.length?'Part paid':'Open';
const invPay=(i,o)=>{const r={date:today(),amt:r2(num(o.amt)),tds:r2(num(o.tds)),disallow:r2(num(o.disallow)),utr:o.utr||'',user:S.user.name};i.received.push(r);
  log('Corporate payment received',i.no,`${money(r.amt)} + TDS ${money(r.tds)}${r.disallow?' · disallowed '+money(r.disallow):''} · ${r.utr}`)};
const V2={corps:[{code:'CP1',name:'Sample Tech Pvt Ltd',disc:10,days:30,contact:'HR – employee benefits'},{code:'CP2',name:'Sample Logistics Ltd',disc:5,days:45,contact:'Admin – medical claims'}],
  schemes:['CMCHIS (Tamil Nadu)','PM-JAY (Ayushman Bharat)'],
  pkgs:[{code:'SP01',name:'Acute gastroenteritis with dehydration – medical management',rate:12000,days:3},{code:'SP02',name:'Dengue fever with thrombocytopenia – medical management',rate:22000,days:5},{code:'SP03',name:'Caesarean delivery (LSCS)',rate:30000,days:4},{code:'SP04',name:'Laparoscopic cholecystectomy',rate:35000,days:3},{code:'SP05',name:'Fracture fixation (ORIF) with implant',rate:45000,days:5},{code:'SP06',name:'Cataract surgery with foldable IOL',rate:12000,days:1},{code:'SP07',name:'Acute coronary syndrome – medical management',rate:40000,days:5}],
  hsn:{M022:'9018',M023:'9018',M025:'3808',M026:'9619'}};
/* adds corporate and scheme masters + sample records (used by new data and by older saved data) */
const seedV2=()=>{
  S.corps=V2.corps.map(x=>({...x}));S.schemes=V2.schemes.slice();S.pkgs=V2.pkgs.map(x=>({...x}));S.corpInv=[];
  S.insurers=S.insurers.filter(x=>!/CMCHIS/.test(x));
  for(const d of S.drugs)d.hsn=d.hsn||V2.hsn[d.code]||'3004';
  const T0=ymd(new Date());const nowMin=(()=>{const d=new Date();return d.getHours()*60+d.getMinutes()})();
  const at=(k,min)=>{if(k===0)min=Math.min(min,Math.max(0,nowMin-1));CLK={date:addDays(T0,k),time:pad(Math.floor(min/60))+':'+pad(min%60),shift:''}};
  const vac=w=>wardOf(w).beds.find(b=>!occupant(b));
  const EV=[];const ev=(k,m,fn)=>EV.push({k,m,fn});const P={};let ph=20001;
  const reg=(key,name,age,sex,o)=>ev(-45,600+EV.length,()=>{const p={uhid:nextNo('UH'),name,age,sex,phone:'+91 55500 '+(ph++),city:'Chennai',idType:'Aadhaar',idNo:'5555'+String(20000000+ph*7919%79999999).slice(0,8),insurer:'',tpa:'',policy:'',si:0,copay:0,...o,regDate:today(),regT:nowT()};S.patients.push(p);P[key]=p.uhid;log('Patient registered',p.uhid,name)});
  reg('ramesh','Ramesh Babu',44,'M',{payer:'Corporate',corp:'CP1',empId:'ST-55021',rel:'Self'});reg('priya','Priya Ramesh',40,'F',{payer:'Corporate',corp:'CP1',empId:'ST-55021',rel:'Spouse'});
  reg('imran','Imran Sheikh',37,'M',{payer:'Corporate',corp:'CP2',empId:'SL-55108',rel:'Self'});
  reg('selvi','Selvi Murugesan',52,'F',{payer:'Scheme',scheme:'CMCHIS (Tamil Nadu)',schemeId:'TN-CM-55500417'});reg('kumar','Kumaravel Rajan',63,'M',{payer:'Scheme',scheme:'PM-JAY (Ayushman Bharat)',schemeId:'PMJAY-55500321'});
  const corpBill=(type,key,items,ref)=>{const p=pat(P[key]);const c=corpOf(p.corp);const gross=sum(items,i=>i.amt);const disc=r2(gross*c.disc/100);const t=totals(items,disc);const npn=r2(sum(items.filter(i=>i.np),i=>i.amt)*(gross?t.net/gross:1));
    return createBill({type,uhid:p.uhid,items,disc,discPct:c.disc,reason:'Corporate agreement',ref:ref||'',credit:{corp:c.code,amt:r2(t.net-npn)}})};
  ev(-40,640,()=>corpBill('OP','ramesh',[consultLine(S.doctors[0],P.ramesh),svcLine(tarOf('L005')),svcLine(tarOf('L004'))]));
  ev(-38,700,()=>corpBill('DX','priya',[svcLine(tarOf('R003')),svcLine(tarOf('L009'))],'Dr. S. Priya'));
  ev(-35,720,()=>corpBill('OP','imran',[consultLine(S.doctors[2],P.imran),svcLine(tarOf('R002'))]));
  ev(-33,660,()=>corpBill('OP','priya',[consultLine(S.doctors[1],P.priya)]));
  ev(-31,1000,()=>{raiseInvoice('CP1');raiseInvoice('CP2')});
  ev(-6,1100,()=>{const i=S.corpInv.find(x=>x.corp==='CP1'&&!x.received.length);if(i){const tds=r2(i.total*0.1);invPay(i,{amt:i.total-tds,tds,utr:'NEFT'+(55500000+i.total|0)})}});
  ev(-6,650,()=>corpBill('OP','priya',[consultLine(S.doctors[1],P.priya),svcLine(tarOf('R004'))]));
  ev(-2,610,()=>corpBill('OP','ramesh',[consultLine(S.doctors[4],P.ramesh),svcLine(tarOf('R009')),svcLine(tarOf('L008'))]));
  const A={};
  ev(-15,640,()=>{A.k=admit({uhid:P.kumar,ward:'GEN',bed:vac('GEN'),doctor:'D3',dx:'Fracture neck of femur (left) – ORIF',type:'Emergency',payer:'Scheme',pkg:'SP05'});
    ['L001','L007','L016','L018'].forEach(c=>postCharge(A.k,tarOf(c),1,'Laboratory'));postCharge(A.k,tarOf('R002'),2,'Radiology')});
  ev(-15,900,()=>claimStep(claimOf(A.k.claim),'Approved',{amt:45000,note:'Pre-auth approved on portal'}));
  ev(-14,600,()=>{['O002','O003','O004','I001','C002'].forEach(c=>postCharge(A.k,tarOf(c),1,'OT'));issueMed(A.k,drugOf('M006'),3);issueMed(A.k,drugOf('M013'),4)});
  ev(-12,640,()=>{postCharge(A.k,tarOf('P005'),2,'Physiotherapy');postCharge(A.k,tarOf('IPV'),2,'Ward')});
  ev(-11,660,()=>{const a=A.k;initDischarge(a);bump(25);for(const d of CLR_DEPTS(a)){confirmDept(a,d);bump(5)}const c=claimOf(a.claim);claimStep(c,'Final bill sent',{amt:45000,note:'Claim submitted with discharge summary and implant sticker'});bump(140);claimStep(c,'Final approved',{amt:45000,note:'Claim approved on portal'});bump(10);finalBill(a);bump(15);clearIp(a)});
  ev(-3,1000,()=>claimStep(claimOf(A.k.claim),'Settled',{amt:45000,tds:0,utr:'PFMS'+55500123,note:'Payment credited by scheme'}));
  ev(-2,560,()=>{A.s=admit({uhid:P.selvi,ward:'GEN',bed:vac('GEN'),doctor:'D1',dx:'Acute gastroenteritis with dehydration',type:'Emergency',payer:'Scheme',pkg:'SP01'});
    ['L001','L007','L011'].forEach(c=>postCharge(A.s,tarOf(c),1,'Laboratory'));issueMed(A.s,drugOf('M014'),4);issueMed(A.s,drugOf('M005'),2)});
  ev(-2,800,()=>claimStep(claimOf(A.s.claim),'Approved',{amt:12000,note:'Pre-auth approved on portal'}));
  ev(-1,620,()=>{postCharge(A.s,tarOf('IPV'),1,'Ward');issueMed(A.s,drugOf('M013'),3)});
  ev(-1,780,()=>{A.i=admit({uhid:P.imran,ward:'PVT',bed:vac('PVT'),doctor:'D6',dx:'Acute appendicitis – laparoscopic appendicectomy',type:'Emergency',payer:'Corporate',letter:'SL/HR/55/2026-117',limit:60000});
    ['L001','L007','R003'].forEach(c=>postCharge(A.i,tarOf(c),1,'Laboratory'));postCharge(A.i,tarOf('X002'),1,'Ward')});
  ev(0,560,()=>{['O001','O004','C003'].forEach(c=>postCharge(A.i,tarOf(c),1,'OT'));postCharge(A.i,tarOf('O003'),1,'OT');issueMed(A.i,drugOf('M006'),2)});
  EV.sort((a,b)=>a.k-b.k||a.m-b.m);
  const keep=S.user;S.user={name:'Desk 1',role:'Billing Executive'};for(const e of EV){at(e.k,e.m);e.fn()}CLK=null;S.user=keep;
};
const migrate=()=>{if(S.cfg.tatSelf==null){S.cfg.tatSelf=90;S.cfg.tatIns=180}for(const a of S.adms)if(a.status==='Discharge initiated'&&!a.dc)a.dc={};for(const p of S.patients)if(p.idType==='Aadhaar (last 4)')p.idType='Aadhaar';if(!S.corps){seedV2();S.audit.sort((a,b)=>a.t<b.t?1:a.t>b.t?-1:0);log('Update installed','','Corporate credit, government schemes and PDF bills added')}};
/* ================= sample data ================= */
const demo=()=>{
  const T0=ymd(new Date());
  const T=(code,name,cat,rate,v=0,np=0,days=0)=>{const o={code,name,cat,rate,var:!!v};if(np)o.np=1;if(days)o.days=days;return o};
  const M=(code,name,mrp,stock,min,o={})=>({code,name,batch:o.b||'B'+code.slice(1)+'26',exp:o.exp||'2028-0'+(1+Number(code.slice(1))%9)+'-28',mrp,gst:o.gst??5,stock,min,...(o.np?{np:1}:{})});
  const beds=(p,n)=>Array.from({length:n},(_,i)=>p+pad(i+1));
  S={v:1,seq:{},user:{name:'Desk 1',role:'Billing Executive'},
    cfg:{hospital:'Sample Multispeciality Hospital',address:'12 Sample Road, Chennai 600000',gstin:'33ABCDE1234F1Z5',phone:'+91 55500 00000',factors:{GEN:1,SEMI:1.25,PVT:1.5,DLX:1.75,ICU:1.5},followupDays:7,discLimit:10,roomCap:1,icuCap:2,tatSelf:90,tatIns:180},
    doctors:[{id:'D1',name:'Dr. A. Raman',dept:'General Medicine',fee:500},{id:'D2',name:'Dr. S. Priya',dept:'Obstetrics & Gynaecology',fee:600},{id:'D3',name:'Dr. K. Venkatesh',dept:'Orthopaedics',fee:700},{id:'D4',name:'Dr. M. Fathima',dept:'Paediatrics',fee:500},{id:'D5',name:'Dr. R. Suresh',dept:'Cardiology',fee:800},{id:'D6',name:'Dr. L. Anand',dept:'General Surgery',fee:700}],
    tariff:[T('REG01','New patient registration','Registration',150),T('IPREG','IP admission charges','Registration',500,0,1),T('MRD','Medical records & documentation','Registration',200,0,1),
      T('IPV','Consultant visit (IP)','Consultation',800,1),T('XCON','Cross consultation (IP)','Consultation',1000,1),
      T('ER01','Emergency consultation','Emergency',800),T('ER02','ER observation bed (up to 6 hours)','Emergency',1500),T('ER03','Nebulisation','Emergency',300),T('ER04','IV cannulation','Emergency',250),T('ER05','Wound dressing – small','Emergency',300),T('ER06','Suturing (up to 5 cm)','Emergency',1200),T('ER07','Injection administration','Emergency',100),
      T('L001','Complete blood count (CBC)','Laboratory',350),T('L002','ESR','Laboratory',120),T('L003','Random blood sugar','Laboratory',80),T('L004','Fasting & post-prandial blood sugar','Laboratory',160),T('L005','HbA1c','Laboratory',550),T('L006','Liver function test','Laboratory',750),T('L007','Renal function test','Laboratory',700),T('L008','Lipid profile','Laboratory',650),T('L009','Thyroid profile (T3, T4, TSH)','Laboratory',600),T('L010','Urine routine','Laboratory',150),T('L011','Serum electrolytes','Laboratory',500),T('L012','Dengue NS1 antigen + IgM','Laboratory',1200),T('L013','C-reactive protein','Laboratory',450),T('L014','Blood culture & sensitivity','Laboratory',900),T('L015','Troponin I','Laboratory',1100),T('L016','PT / INR','Laboratory',400),T('L017','Platelet count','Laboratory',150),T('L018','Blood group & Rh typing','Laboratory',120),
      T('R001','X-ray chest PA view','Radiology',450),T('R002','X-ray – single view','Radiology',400),T('R003','USG abdomen & pelvis','Radiology',1400),T('R004','USG obstetric','Radiology',1600),T('R005','CT brain – plain','Radiology',3200),T('R006','CT abdomen – contrast','Radiology',6500),T('R007','MRI brain','Radiology',7500),T('R008','MRI lumbar spine','Radiology',8000),T('R009','ECG','Radiology',300),T('R010','2D echocardiogram','Radiology',2200),T('R011','Treadmill test (TMT)','Radiology',2500),
      T('P001','Minor procedure','Procedure',2500,1),T('P002','Urinary catheterisation','Procedure',600,1),T('P003',"Ryle's tube insertion",'Procedure',500,1),T('P004','Blood / platelet transfusion charges','Procedure',1500,1),T('P005','Physiotherapy session','Procedure',500,1),T('P006','Haemodialysis session','Procedure',3000),T('P007','Plaster application – below elbow','Procedure',1800,1),
      T('O001','OT charges – minor','OT',8000,1),T('O002','OT charges – major','OT',25000,1),T('O003','Surgeon fee – major','OT',35000,1),T('O004','Anaesthetist fee','OT',12000,1),T('O005','Assistant surgeon fee','OT',8000,1),
      T('N001','Cardiac monitor (per day)','Nursing',800,1),T('N002','Oxygen (per day)','Nursing',1200,1),T('N003','Ventilator (per day)','Nursing',4000,1),T('N004','Infusion pump (per day)','Nursing',500,1),
      T('C001','Ward consumables kit','Consumables',1200),T('C002','Surgical consumables – major','Consumables',5500),T('C003','Surgical consumables – minor','Consumables',1800),
      T('I001','Locking plate & screws (radius)','Implants',28000),T('I002','Total knee implant','Implants',95000),T('I003','DJ stent','Implants',6500),
      T('K001','Normal delivery package – general ward (2 days)','Package',25000,0,0,2),T('K002','LSCS package – semi-private (3 days)','Package',55000,0,0,3),T('K003','Cataract package – monofocal IOL (1 day)','Package',22000,0,0,1),T('K004','Laparoscopic cholecystectomy package (2 days)','Package',75000,0,0,2),
      T('X001','Attendant diet (per day)','Other',300,0,1),T('X002','Admission kit & toiletries','Other',450,0,1),T('X003','Medical certificate','Other',300,0,1),T('X004','Ambulance – within city','Other',1500),T('X005','Patient diet (per day)','Other',400)],
    wards:[{code:'GEN',name:'General ward',cls:'GEN',bed:1200,nur:400,rmo:300,beds:beds('G-',10)},{code:'SEMI',name:'Semi-private',cls:'SEMI',bed:2500,nur:600,rmo:400,beds:beds('S-',6)},{code:'PVT',name:'Private room',cls:'PVT',bed:4000,nur:800,rmo:500,beds:beds('P-',6)},{code:'DLX',name:'Deluxe suite',cls:'DLX',bed:6500,nur:1000,rmo:600,beds:beds('D-',3)},{code:'ICU',name:'ICU',cls:'ICU',bed:6000,nur:1500,rmo:1000,beds:beds('ICU-',6)}],
    drugs:[M('M001','Paracetamol 650 mg tablet',2.1,2400,300),M('M002','Amoxicillin + clavulanic acid 625 mg tablet',22.5,600,100),M('M003','Pantoprazole 40 mg tablet',9.8,900,150),M('M004','Pantoprazole 40 mg injection',58,180,40),M('M005','Ondansetron 4 mg injection',21.5,220,40),M('M006','Ceftriaxone 1 g injection',64,260,50),M('M007','Metformin 500 mg tablet',2,1500,200),M('M008','Atorvastatin 10 mg tablet',6.2,800,150),M('M009','Amlodipine 5 mg tablet',3.1,900,150),M('M010','Azithromycin 500 mg tablet',23.8,300,60),M('M011','Cetirizine 10 mg tablet',1.9,1200,200),M('M012','ORS sachet',21,400,80),M('M013','Normal saline 500 ml IV',34,500,100),M('M014','Ringer lactate 500 ml IV',38,400,80),M('M015','Dextrose normal saline 500 ml IV',37,300,80),M('M016','Human insulin regular 40 IU/ml vial',178,60,15),M('M017','Enoxaparin 40 mg injection',379,80,20),M('M018','Salbutamol 2.5 mg respule',11.5,300,60),M('M019','Budesonide 0.5 mg respule',27.8,240,50),M('M020','Diclofenac 75 mg injection',17.6,200,40),M('M021','Tramadol 50 mg injection',24.5,150,30),M('M022','IV cannula 22G',94,250,50),M('M023','Disposable syringe 5 ml',11,1200,200),M('M024','Dry cough syrup 100 ml',96,90,20),M('M025','Hand sanitiser 100 ml',120,60,10,{np:1}),M('M026','Adult diaper (each)',45,140,30,{np:1}),M('M027','Aspirin 75 mg tablet',0.6,700,100,{exp:addDays(T0,45)}),M('M028','Vitamin B-complex capsule',2.5,300,50,{exp:addDays(T0,-12)}),M('M029','Clopidogrel 75 mg tablet',8.5,500,100),M('M030','Heparin 5000 IU injection',145,70,15)],
    insurers:['Star Health','New India Assurance','United India Insurance','HDFC ERGO','ICICI Lombard','Niva Bupa','Care Health','CMCHIS (Govt scheme)'],
    tpas:['Medi Assist','MDIndia','Paramount Health','Vidal Health','Health India','FHPL','Direct (insurer desk)'],
    patients:[],bills:[],receipts:[],refunds:[],adms:[],claims:[],shifts:[],audit:[]};
  let sd=11;const rnd=()=>(sd=sd*16807%2147483647)/2147483647;const pick=a=>a[Math.floor(rnd()*a.length)];
  const nowMin=(()=>{const d=new Date();return d.getHours()*60+d.getMinutes()})();
  const at=(k,min)=>{if(k===0)min=Math.min(min,Math.max(0,nowMin-1));const date=addDays(T0,k);let sh=S.shifts.find(s=>s.date===date);
    if(!sh){sh={id:'SH'+(S.seq.SH=(S.seq.SH||0)+1),user:'Desk 1',date,openT:k===0?pad(Math.floor(Math.min(480,min)/60))+':'+pad(Math.min(480,min)%60):'08:00',float:2000,status:k<0?'Closed':'Open'};S.shifts.push(sh)}
    CLK={date,time:pad(Math.floor(min/60))+':'+pad(min%60),shift:sh.id}};
  const EV=[];const ev=(k,min,fn)=>EV.push({k,min,fn});
  const refFor=m=>m==='Card'?'XX'+(1000+Math.floor(rnd()*9000)):m==='UPI'?'4'+String(Math.floor(rnd()*1e11)).padStart(11,'0'):m==='Online'?'UTR'+Math.floor(rnd()*1e9):m==='Cheque'?'Chq '+(100000+Math.floor(rnd()*899999))+' SBI':'';
  const P={};let ph=10001;
  const reg=(key,name,age,sex,city,o={})=>{P[key]=null;ev(-60,540+Object.keys(P).length*7,()=>{const p={uhid:nextNo('UH'),name,age,sex,phone:'+91 55500 '+(ph++),city,idType:'Aadhaar',idNo:'5555'+String(10000000+Math.floor(rnd()*8999)*9973%89999999).slice(0,8),payer:o.ins?'Insurance':'Self',insurer:o.ins||'',tpa:o.tpa||'',policy:o.pol||'',si:o.si||0,copay:o.cp||0,regDate:today(),regT:nowT()};S.patients.push(p);P[key]=p.uhid;log('Patient registered',p.uhid,name)})};
  reg('lak','Lakshmi Narayanan',67,'F','Chennai');reg('arun','Arun Kumar',34,'M','Chennai');reg('meena','Meena Sundaram',45,'F','Tambaram');reg('farhan','Farhan Ali',29,'M','Chennai');reg('divya','Divya Ramesh',31,'F','Porur');
  reg('gopal','Gopal Krishnan',58,'M','Chennai',{ins:'Star Health',tpa:'Medi Assist',pol:'SH/55501/2391',si:300000});reg('saranya','Saranya Murugan',28,'F','Avadi');reg('joseph','Joseph Daniel',51,'M','Chennai');
  reg('kavitha','Kavitha Rajan',46,'F','Velachery',{ins:'Niva Bupa',tpa:'Direct (insurer desk)',pol:'NB-55507-118',si:500000});reg('prakash','Prakash Iyer',39,'M','Mylapore',{ins:'HDFC ERGO',tpa:'Paramount Health',pol:'HE/555/88412',si:200000});
  reg('revathi','Revathi Selvam',62,'F','Ambattur',{ins:'New India Assurance',tpa:'MDIndia',pol:'NIA-55531-7720',si:200000,cp:10});reg('irfan','Mohammed Irfan',8,'M','Chennai');reg('anitha','Anitha Babu',36,'F','Guindy');reg('senthil','Senthil Kumar',72,'M','Chennai');
  const A={};const adv=(key,amt,mode)=>addReceipt({uhid:A[key].uhid,admNo:A[key].no,kind:'Advance',mode,ref:refFor(mode),amount:amt});
  const pc=(key,code,qty=1,src='Ward')=>postCharge(A[key],tarOf(code),qty,src);
  const im=(key,code,qty)=>issueMed(A[key],drugOf(code),qty);
  const close=(key,mode,fa)=>{const a=A[key];initDischarge(a);bump(20);for(const d of CLR_DEPTS(a)){confirmDept(a,d);bump(6)}
    if(a.claim){const c=claimOf(a.claim);const e=ipCalc(a).tpa.eligible;claimStep(c,'Final bill sent',{amt:e,note:'Final bill and discharge summary sent'});bump(110);claimStep(c,'Final approved',{amt:fa?Math.min(e,fa(e)):e,note:'Final approval received'})}
    bump(12);finalBill(a);bump(18);const s=settleIp(a,mode,refFor(mode));if(s&&s.reason)s.approvedBy='Supervisor';clearIp(a)};
  /* past discharges */
  ev(-40,600,()=>{A.kav=admit({uhid:P.kavitha,ward:'PVT',bed:'P-04',doctor:'D6',dx:'Symptomatic gallstones – laparoscopic cholecystectomy',payer:'Insurance',estimate:85000});adv('kav',5000,'Card');pc('kav','K004',1,'OT');['L001','L006','L007','R003','L016'].forEach(c=>pc('kav',c,1,'Laboratory'));pc('kav','O004',1,'OT')});
  ev(-40,900,()=>claimStep(claimOf(A.kav.claim),'Approved',{amt:70000,note:'Initial approval'}));
  ev(-39,620,()=>{pc('kav','IPV');im('kav','M006',2);im('kav','M004',2);im('kav','M013',4);pc('kav','X001',1,'Dietary')});
  ev(-38,620,()=>{pc('kav','IPV');im('kav','M006',2);im('kav','M001',6);pc('kav','X001',1,'Dietary');im('kav','M025',1)});
  ev(-37,660,()=>close('kav','UPI',e=>e-1500));
  ev(-30,700,()=>{A.pk=admit({uhid:P.prakash,ward:'GEN',bed:'G-02',doctor:'D1',dx:'Acute gastroenteritis with dehydration',type:'Emergency',payer:'Insurance',estimate:35000});adv('pk',3000,'Cash');['L001','L007','L011','L010'].forEach(c=>pc('pk',c,1,'Laboratory'));im('pk','M014',6);im('pk','M005',4);im('pk','M004',3)});
  ev(-30,960,()=>claimStep(claimOf(A.pk.claim),'Approved',{amt:30000,note:'Initial approval'}));
  ev(-29,620,()=>{pc('pk','IPV');im('pk','M013',4);pc('pk','L011',1,'Laboratory')});
  ev(-28,620,()=>{pc('pk','IPV');im('pk','M003',10)});
  ev(-27,640,()=>close('pk','Cash'));
  ev(-8,1000,()=>{const c=claimOf(A.pk.claim);const tds=r2(c.finalApproved*0.1);claimStep(c,'Settled',{amt:r2(c.finalApproved-tds),tds,utr:'UTR'+Math.floor(rnd()*1e9),note:'Payment received from insurer'})});
  ev(-9,630,()=>{A.jo=admit({uhid:P.joseph,ward:'SEMI',bed:'S-02',doctor:'D1',dx:'Community-acquired pneumonia',payer:'Self'});adv('jo',15000,'Cash');['L001','L013','L014','R001'].forEach(c=>pc('jo',c,1,'Laboratory'));im('jo','M006',2);im('jo','M013',3);pc('jo','N002',1,'Ward')});
  ev(-8,640,()=>{pc('jo','IPV');im('jo','M006',2);im('jo','M018',6);pc('jo','N002',1,'Ward');pc('jo','X005',1,'Dietary')});
  ev(-7,640,()=>{pc('jo','IPV');im('jo','M006',2);im('jo','M010',3);pc('jo','X005',1,'Dietary');pc('jo','R001',1,'Radiology')});
  ev(-6,700,()=>close('jo','Card'));
  /* current in-patients */
  ev(-4,690,()=>{A.go=admit({uhid:P.gopal,ward:'PVT',bed:'P-02',doctor:'D5',dx:'Unstable angina – evaluation',type:'Emergency',payer:'Insurance',estimate:150000});adv('go',10000,'UPI');['L001','L015','L007','L008','L011'].forEach(c=>pc('go',c,1,'Laboratory'));pc('go','R009',1,'Radiology');pc('go','N001',1,'Ward');im('go','M017',2);im('go','M029',4);im('go','M027',4);im('go','M008',2)});
  ev(-4,900,()=>claimStep(claimOf(A.go.claim),'Approved',{amt:100000,note:'Initial approval for medical management'}));
  ev(-3,640,()=>{pc('go','IPV');pc('go','R010',1,'Radiology');pc('go','N001',1,'Ward');pc('go','L015',1,'Laboratory');im('go','M017',2);im('go','M030',2)});
  ev(-2,640,()=>{pc('go','IPV');pc('go','XCON',1,'Ward');pc('go','N001',1,'Ward');pc('go','R011',1,'Radiology');im('go','M029',2)});
  ev(-1,700,()=>{pc('go','IPV');pc('go','N001',1,'Ward');claimStep(claimOf(A.go.claim),'Enhancement requested',{amt:50000,note:'Extended stay and cardiology work-up'})});
  ev(0,600,()=>{pc('go','IPV');pc('go','L001',1,'Laboratory')});
  ev(-3,540,()=>{A.re=admit({uhid:P.revathi,ward:'GEN',bed:'G-07',doctor:'D3',dx:'Fracture distal radius (right) – ORIF',payer:'Insurance',estimate:95000});adv('re',5000,'Cash');['L001','L016','L018','L007'].forEach(c=>pc('re',c,1,'Laboratory'));pc('re','R002',2,'Radiology')});
  ev(-3,720,()=>claimStep(claimOf(A.re.claim),'Approved',{amt:90000,note:'Approved for ORIF with implant'}));
  ev(-2,660,()=>{['O002','O003','O004','I001','C002'].forEach(c=>pc('re',c,1,'OT'));im('re','M006',2);im('re','M021',2);im('re','M013',3);pc('re','X001',1,'Dietary')});
  ev(-1,640,()=>{pc('re','IPV');pc('re','P005',1,'Physiotherapy');im('re','M001',6);pc('re','R002',1,'Radiology');im('re','M026',4)});
  ev(0,560,()=>{initDischarge(A.re);confirmDept(A.re,'Ward / nursing','Consumables and physiotherapy posted');confirmDept(A.re,'Laboratory');const c=claimOf(A.re.claim);claimStep(c,'Final bill sent',{amt:ipCalc(A.re).tpa.eligible,note:'Final bill and discharge summary sent'})});
  ev(-2,480,()=>{A.sa=admit({uhid:P.saranya,ward:'SEMI',bed:'S-03',doctor:'D2',dx:'Term pregnancy – elective LSCS',payer:'Self'});adv('sa',40000,'Online');pc('sa','K002',1,'OT');['L001','L018','L016'].forEach(c=>pc('sa',c,1,'Laboratory'))});
  ev(-1,620,()=>{pc('sa','IPV');im('sa','M006',2);im('sa','M013',2);pc('sa','X001',1,'Dietary')});
  ev(0,620,()=>{pc('sa','IPV');im('sa','M001',6)});
  ev(-2,1290,()=>{const b=createBill({type:'ER',uhid:P.arun,items:[svcLine(tarOf('ER01')),svcLine(tarOf('L012')),svcLine(tarOf('L001')),svcLine(tarOf('ER04')),medLine(drugOf('M013'),2),medLine(drugOf('M001'),2)],ref:'Dr. A. Raman',extra:{triage:'Yellow',mlc:false}});A.ar=erToIp(b,{ward:'ICU',bed:'ICU-02',doctor:'D1',dx:'Dengue fever with thrombocytopenia',payer:'Self'});adv('ar',20000,'Cash');pc('ar','N001',1,'ICU');pc('ar','L017',1,'Laboratory')});
  ev(-1,600,()=>{pc('ar','P004',1,'Blood bank');pc('ar','L017',1,'Laboratory');pc('ar','IPV');im('ar','M013',4);im('ar','M004',2);transfer(A.ar,'GEN','G-04','Platelets stable, stepped down from ICU');adv('ar',10000,'UPI')});
  ev(0,640,()=>{pc('ar','IPV');pc('ar','L017',1,'Laboratory');im('ar','M001',6)});
  /* OP, diagnostics and pharmacy counter activity */
  const opPool=['lak','arun','meena','farhan','divya','joseph','irfan','anitha','senthil','kavitha','prakash'];
  for(let k=-7;k<=0;k++){
    let m=530;const n=k===0?5:5+Math.floor(rnd()*4);
    for(let i=0;i<n;i++){m+=22+Math.floor(rnd()*28);const kk=pick(opPool);const d=kk==='irfan'?S.doctors[3]:pick(S.doctors);const lab=rnd()<.45?pick(['L001','L003','L008','L009','L010','R009','L004']):null;const mode=pick(['Cash','Cash','UPI','UPI','Card']);
      ev(k,m,()=>{const items=[consultLine(d,P[kk])];if(lab)items.push(svcLine(tarOf(lab)));const age=pat(P[kk]).age;const dp=age>=60?10:0;
        createBill({type:'OP',uhid:P[kk],items,disc:dp?r2(sum(items,x=>x.amt)*dp/100):0,discPct:dp,reason:dp?'Senior citizen':'',pays:[{mode,amount:'FULL',ref:refFor(mode)}]})})}
    let md=560;for(let i=0;i<2+Math.floor(rnd()*2);i++){md+=40+Math.floor(rnd()*50);const kk=pick(opPool);const tests=[pick(['L001','L005','L006','L009']),pick(['R003','R001','L008','R005','R010'])];const mode=pick(['Cash','UPI','Card']);
      ev(k,md,()=>createBill({type:'DX',uhid:P[kk],items:tests.map(c=>svcLine(tarOf(c))),ref:pick(['Self','Dr. N. Kannan (external)','Dr. A. Raman']),pays:[{mode,amount:'FULL',ref:refFor(mode)}]}))}
    let mp=575;for(let i=0;i<3+Math.floor(rnd()*2);i++){mp+=35+Math.floor(rnd()*45);const walk=rnd()<.4;const kk=pick(opPool);const ds=[pick(['M001','M002','M003','M011']),pick(['M007','M008','M009','M024','M012'])];const q=[10,15,6,5,1];const mode=pick(['Cash','UPI']);
      ev(k,mp,()=>createBill({type:'PH',uhid:walk?'':P[kk],walk:walk?{name:pick(['Ravi S.','Kumar P.','Jaya M.','Bala R.']),phone:''}:null,items:ds.map((c,j)=>medLine(drugOf(c),c==='M024'||c==='M012'?1+j:q[j%3])),ref:pick(['Dr. A. Raman','Dr. M. Fathima','Outside prescription']),pays:[{mode,amount:'FULL',ref:refFor(mode)}]}))}
  }
  ev(-1,800,()=>createBill({type:'OP',uhid:P.anitha,items:[consultLine(S.doctors[1],P.anitha),svcLine(tarOf('R004'))],pays:[{mode:'Cash',amount:1000}]}));
  ev(-3,700,()=>{const b=createBill({type:'DX',uhid:P.meena,items:[svcLine(tarOf('R006'))],ref:'Dr. L. Anand',pays:[{mode:'Cash',amount:'FULL'}]});S.user.role='Billing Supervisor';S.user.name='Supervisor';cancelBill(b,'Wrong test selected – re-billed as plain CT');S.user={name:'Desk 1',role:'Billing Executive'};createBill({type:'DX',uhid:P.meena,items:[svcLine(tarOf('R005'))],ref:'Dr. L. Anand',pays:[{mode:'Cash',amount:'FULL'}]})});
  ev(-2,760,()=>{const b=createBill({type:'PH',uhid:P.divya,items:[medLine(drugOf('M002'),10),medLine(drugOf('M011'),10)],ref:'Dr. A. Raman',pays:[{mode:'Cash',amount:'FULL'}]});returnItems(b,[{i:0,qty:4}],'Cash')});
  ev(0,650,()=>createBill({type:'ER',uhid:P.farhan,items:[svcLine(tarOf('ER01')),svcLine(tarOf('ER05')),svcLine(tarOf('ER07')),medLine(drugOf('M020'),1)],ref:'Dr. A. Raman',extra:{triage:'Green',mlc:true},pays:[{mode:'Card',amount:'FULL',ref:refFor('Card')}]}));
  EV.sort((a,b)=>a.k-b.k||a.min-b.min);
  for(const e of EV){at(e.k,e.min);e.fn()}
  CLK=null;
  seedV2();
  for(const sh of S.shifts.filter(s=>s.status==='Closed')){const x=shiftExp(sh);const short=sh===S.shifts[S.shifts.length-3]?20:0;sh.counted=r2(x.cash-short);sh.variance=-short;sh.closeT='20:05';sh.remarks=short?'Short by ₹20 – change shortage, noted in register':'Tallied and handed over to Accounts';sh.denoms=null}
  S.audit.sort((a,b)=>a.t<b.t?1:a.t>b.t?-1:0);
  S.user={name:'Desk 1',role:'Billing Executive'};
  log('Sample data loaded','','Demo records created for practice');
};
/* ================= UI helpers ================= */
const opt=(v,l,sel)=>`<option value="${esc(v)}"${String(v)===String(sel??'')?' selected':''}>${esc(l)}</option>`;
const field=(l,inner,cls='')=>`<label class="f ${cls}"><span>${l}</span>${inner}</label>`;
const kpi=(l,v,s='',hot)=>`<div class="kpi${hot?' hot':''}"><span>${l}</span><b>${v}</b>${s?`<small>${s}</small>`:''}</div>`;
const tag=s=>`<span class="tag t-${slug(s)}">${esc(s)}</span>`;
const table=(heads,rows,o={})=>`<div class="scroll"><table class="${o.cls??'stack'}"><thead><tr>${heads.map(h=>{const n=h.startsWith('#');return`<th${n?' class="n"':''}>${n?h.slice(1):h}</th>`}).join('')}</tr></thead><tbody>${rows.length?rows.join(''):`<tr><td colspan="${heads.length}" class="empty">${o.empty||'Nothing to show yet'}</td></tr>`}</tbody>${o.foot||''}</table></div>`;
const td=(v,n)=>`<td${n?' class="n"':''}>${v}</td>`;
const bars=(rows,fmt=m0)=>{rows=rows.filter(r=>r.v>0);const mx=Math.max(1,...rows.map(r=>r.v));
  return rows.length?`<div class="bars">${rows.sort((a,b)=>b.v-a.v).map(r=>`<div class="bar"><span>${esc(r.l)}</span><i style="--w:${(r.v/mx*100).toFixed(1)}%"></i><b>${fmt(r.v)}</b></div>`).join('')}</div>`:'<p class="mut">No amounts for this period.</p>'};
const payFields=(o,mode='Cash',amount='',refOnly)=>`<div class="row2">${field('Payment mode',`<select name="mode">${(refOnly||MODES).map(m=>opt(m,m,mode)).join('')}</select>`)}${field('Amount (₹)',`<input name="amount" type="number" step="0.01" min="0" value="${amount}" required>`)}</div>${field('Reference (card / UPI / cheque / UTR)',`<input name="ref" placeholder="Not needed for cash">`)}`;
const modeCheck=(mode,ref)=>mode!=='Cash'&&!String(ref||'').trim()?`Enter the ${REF_LABEL[mode]} for the ${mode} payment`:'';
const supNote='Needs Billing Supervisor approval. Switch the role at the top to approve.';
const picker=(k,uhid)=>{const p=pat(uhid);
  return p?`<div class="pchip"><div><b>${esc(p.name)}</b> <span class="mut">${p.uhid} · ${p.age}/${p.sex} · ${esc(p.phone)}</span><br><span class="mut">${esc(payerText(p))}</span></div><button type="button" class="ghost sm" data-act="pick-clear" data-k="${k}">Change</button></div>`
  :`<div class="pick"><input id="pk-${k}" data-in="pick" data-k="${k}" placeholder="Search UHID, name or phone" autocomplete="off" aria-label="Search patient"><button type="button" class="ghost" data-act="new-patient" data-k="${k}">New patient</button><div class="res" id="pkr-${k}"></div></div>`};
const findPatients=q=>{q=q.trim().toLowerCase();if(!q)return[];const dg=q.replace(/\D/g,'');
  return S.patients.filter(p=>p.uhid.toLowerCase().includes(q)||p.name.toLowerCase().includes(q)||(dg.length>=3&&p.phone.replace(/\D/g,'').includes(dg))).slice(0,8)};
const activeAdms=()=>S.adms.filter(a=>a.status!=='Discharged');

/* ================= dashboard ================= */
const catRevenue=(from,to)=>{const m={};
  for(const b of S.bills)if(b.status!=='Cancelled'&&b.date>=from&&b.date<=to){const f=b.gross?(b.gross-b.disc)/b.gross:1;b.items.forEach((i,k)=>{const ret=b.returns.filter(x=>x.i===k).reduce((s,x)=>s+x.amt,0);m[i.cat]=(m[i.cat]||0)+i.amt*f-ret})}
  return Object.entries(m).map(([l,v])=>({l,v:r2(v)}))};
const bedBoard=()=>S.wards.map(w=>`<div class="ward"><h4>${esc(w.name)} <span class="mut">· ${m0(w.bed)} per day · ${w.beds.filter(b=>occupant(b)).length}/${w.beds.length} occupied</span></h4><div class="beds">${w.beds.map(b=>{const a=occupant(b);
  if(!a)return`<div class="bed"><b>${b}</b>Vacant</div>`;const p=pat(a.uhid);
  return`<button type="button" class="bed ${a.status==='Admitted'?'occ':'dis'}" data-act="open-adm" data-no="${a.no}" aria-label="${esc(p.name)}, bed ${b}"><b>${b}</b><span>${esc(p.name.split(' ')[0])}</span>${a.status==='Admitted'?'Day '+ipDays(a)+(a.claim?' · TPA':''):esc(a.status)}</button>`}).join('')}</div></div>`).join('');
const dash=()=>{const t=today();const rc=S.receipts.filter(r=>r.date===t),rf=S.refunds.filter(r=>r.date===t);const coll=r2(sum(rc,r=>r.amount)-sum(rf,r=>r.amount));
  const bt=S.bills.filter(b=>b.date===t&&b.status!=='Cancelled');const act=activeAdms();const beds=S.wards.reduce((n,w)=>n+w.beds.length,0);
  const pend=act.filter(a=>a.status!=='Admitted').length;
  const recv=sum(S.claims.filter(c=>['Final bill sent','Final approved'].includes(c.status)),c=>c.finalApproved??c.claimed??0);
  const dues=sum(S.bills.filter(b=>b.type!=='IP'),billDue);
  const low=act.filter(a=>{const c=ipCalc(a);return a.status==='Admitted'&&c.patientShare>0&&c.adv/c.patientShare<.5}).length;
  const sh=curShift();
  return`<div class="head"><div><h1>Billing desk</h1><p class="mut">${fmtD(t)} · ${sh?`Cash shift ${sh.id} open since ${sh.openT}`:'No cash shift open – open one on the Cashier page before collecting money'}</p></div>
  <div class="acts"><a class="btn" href="#op">New OP bill</a><button type="button" class="ghost" data-act="new-adm">Admit patient</button></div></div>
  <div class="kpis">${kpi("Today's net collection",m0(coll),`${rc.length} receipts · ${rf.length} refunds`,1)}${kpi('Bills today',bt.length,['OP','ER','DX','PH','IP'].map(x=>x+' '+bt.filter(b=>b.type===x).length).join(' · '))}${kpi('Beds occupied',`${act.length} / ${beds}`,Math.round(act.length/beds*100)+'% occupancy')}${(()=>{const inP=act.filter(a=>a.status!=='Admitted').map(tatOf).filter(Boolean);const lw=inP.length?Math.max(...inP.map(t=>t.total)):null;const past=S.adms.filter(a=>a.clrT&&diffDays(a.clrT.slice(0,10),t)<=30).map(tatOf).filter(Boolean);const avg=past.length?Math.round(past.reduce((s,x)=>s+x.total,0)/past.length):null;return kpi('Discharges in process',pend,`longest waiting ${fmtMin(lw)} · 30-day avg ${fmtMin(avg)}`,lw!=null&&inP.some(x=>x.total>x.target))})()}${kpi('Low deposit alerts',low,'advance under 50% of patient share')}${kpi('TPA receivable',m0(recv),'final bills with insurers')}${kpi('Corporate receivable',m0(sum(S.corpInv,invBal)+sum(S.corps,c=>sum(unbilled(c.code),b=>b.credit.amt))),'invoiced + not yet invoiced')}${kpi('OP & diagnostic dues',m0(dues),'unpaid balances')}</div>
  <section class="panel"><div class="ph"><h2>Bed board</h2><span class="mut">Navy = admitted, outlined = discharge in process. Select a bed to open the IP account.</span></div>${bedBoard()}</section>
  <div class="g2"><section class="panel"><h2>Today's collection by payment mode</h2>${bars(MODES.map(m=>({l:m,v:r2(sum(rc.filter(r=>r.mode===m),r=>r.amount)-sum(rf.filter(r=>r.mode===m),r=>r.amount))})))}</section>
  <section class="panel"><h2>Today's billed revenue by department</h2>${bars(catRevenue(t,t))}</section></div>
  <section class="panel"><div class="ph"><h2>Recent activity</h2><a href="#audit">Full audit log</a></div>${auditTable(S.audit.slice(0,8))}</section>`};

/* ================= registration ================= */
const regForm=ctx=>`<form data-form="reg" data-ctx="${ctx}">
  <div class="row2">${field('Full name',`<input name="name" required autocomplete="off">`)}${field('Age (years)',`<input name="age" type="number" min="0" max="120" required>`)}</div>
  <div class="row2">${field('Sex',`<select name="sex">${['M','F','Other'].map(s=>opt(s,s==='M'?'Male':s==='F'?'Female':'Other')).join('')}</select>`)}${field('Mobile number',`<input name="phone" inputmode="tel" required placeholder="10-digit mobile">`)}</div>
  <div class="row2">${field('City / area',`<input name="city">`)}${field('ID proof',`<select name="idType" data-ch="idtype">${ID_TYPES.map(s=>opt(s,s)).join('')}</select>`)}${field(`<span data-idlabel>${ID_RULES.Aadhaar.label}</span>`,`<input name="idNo" maxlength="20" autocomplete="off" placeholder="${ID_RULES.Aadhaar.ph}" required>`)}</div>
  <fieldset><legend>Payer</legend>${field('Payer type',`<select name="payer" data-ch="regpayer">${Object.entries(PAYERS).map(([k,v])=>opt(k,v)).join('')}</select>`)}
  <div data-p="Corporate" hidden><div class="row2">${field('Corporate',`<select name="corp"><option value="">–</option>${S.corps.map(c=>opt(c.code,c.name)).join('')}</select>`)}${field('Employee ID',`<input name="empId">`)}${field('Relation to employee',`<select name="rel">${['Self','Spouse','Child','Parent'].map(x=>opt(x,x)).join('')}</select>`)}</div><p class="mut">Corporate patients are billed on credit at the agreed discount. The patient pays only non-payable items.</p></div>
  <div data-p="Scheme" hidden><div class="row2">${field('Scheme',`<select name="scheme"><option value="">–</option>${S.schemes.map(s=>opt(s,s)).join('')}</select>`)}${field('Beneficiary card / family ID',`<input name="schemeId">`)}</div><label class="cb"><input type="checkbox" name="verified"> Card and identity verified at the scheme desk</label><p class="mut">Scheme beneficiaries are treated cashless under fixed package rates for admissions. Nothing is collected from them.</p></div>
  <div data-p="Insurance" hidden><div class="row2">${field('Insurance company',`<select name="insurer"><option value="">–</option>${S.insurers.map(s=>opt(s,s)).join('')}</select>`)}${field('TPA',`<select name="tpa"><option value="">–</option>${S.tpas.map(s=>opt(s,s)).join('')}</select>`)}</div>
  <div class="row2">${field('Policy / card number',`<input name="policy">`)}${field('Sum insured (₹)',`<input name="si" type="number" min="0">`)}${field('Co-pay %',`<input name="copay" type="number" min="0" max="50" value="0">`)}</div></div></fieldset>
  <label class="cb"><input type="checkbox" name="fee" checked> Collect registration fee (${m0(tarOf('REG01')?.rate||0)})</label>
  <div class="row2">${field('Fee payment mode',`<select name="mode">${MODES.map(m=>opt(m,m)).join('')}</select>`)}${field('Reference',`<input name="ref" placeholder="Not needed for cash">`)}</div>
  <button class="pri">Register patient &amp; issue UHID</button></form>`;
const patientsList=()=>{const q=(UI.q.patients||'').trim();const list=q?findPatients(q).concat([]):S.patients.slice().reverse().slice(0,25);
  return table(['UHID','Name','Age/sex','Mobile','Payer',''],list.map(p=>`<tr>${td(p.uhid)}${td(esc(p.name))}${td(p.age+'/'+p.sex)}${td(esc(p.phone))}${td(esc(payerText(p)))}${td(`<button type="button" class="ghost sm" data-act="ledger" data-u="${p.uhid}">Ledger</button>`)}</tr>`),{empty:'No patient matches. Check the spelling or register a new patient.'})};
const patientsV=()=>`<div class="head"><div><h1>Patient registration</h1><p class="mut">${S.patients.length} patients registered. The UHID is issued automatically and duplicates are checked by name and mobile.</p></div></div>
  <div class="g2"><section class="panel"><h2>Register a new patient</h2>${regForm('page')}</section>
  <section class="panel"><h2>Find a patient</h2>${field('Search',`<input id="pq" data-in="list" data-l="patients" placeholder="UHID, name or mobile" value="${esc(UI.q.patients||'')}" autocomplete="off">`)}<div id="list-patients">${patientsList()}</div></section></div>`;
const ledger=u=>{const p=pat(u);const bills=S.bills.filter(b=>b.uhid===u);const rc=S.receipts.filter(r=>r.uhid===u);const rf=S.refunds.filter(r=>r.uhid===u);const adms=S.adms.filter(a=>a.uhid===u);
  const due=sum(bills.filter(b=>b.type!=='IP'),billDue)+sum(adms.filter(a=>a.status!=='Discharged'),a=>Math.max(0,ipCalc(a).balance));
  return`<div class="info"><div><span>UHID</span>${p.uhid}</div><div><span>Age / sex</span>${p.age} / ${p.sex}</div><div><span>Mobile</span>${esc(p.phone)}</div><div><span>ID proof</span>${esc(idShow(p))}</div><div><span>Payer</span>${esc(payerText(p))}</div>${p.policy?`<div><span>Policy · sum insured</span>${esc(p.policy)} · ${m0(p.si)}${p.copay?' · co-pay '+p.copay+'%':''}</div>`:''}<div><span>Registered</span>${fmtD(p.regDate)}</div></div>
  <div class="kpis">${kpi('Total paid',m0(sum(rc,r=>r.amount)-sum(rf,r=>r.amount)))}${kpi('Outstanding',m0(due),'',due>0)}${kpi('Visits',bills.filter(b=>b.type!=='IP').length+adms.length)}</div>
  <h3>Bills</h3>${table(['Bill no','Date','Type','#Net','#Due','Status'],bills.slice().reverse().map(b=>`<tr>${td(`<button type="button" class="ghost sm" data-act="view-bill" data-no="${b.no}">${b.no}</button>`)}${td(fmtD(b.date))}${td(BT[b.type][1])}${td(money(b.type==='IP'?b.net:billNet(b)),1)}${td(money(billDue(b)),1)}${td(tag(billState(b)))}</tr>`))}
  <h3>Admissions</h3>${table(['Adm no','Admitted','Ward','Status',''],adms.map(a=>`<tr>${td(a.no)}${td(fmtD(a.date))}${td(wardOf(curStay(a).ward).name+' '+curStay(a).bed)}${td(tag(a.status))}${td(`<button type="button" class="ghost sm" data-act="open-adm" data-no="${a.no}">Open</button>`)}</tr>`))}
  <h3>Receipts &amp; refunds</h3>${table(['No','Date','Kind','Mode','#Amount'],[...rc.map(r=>`<tr>${td(r.no)}${td(fmtD(r.date))}${td(r.kind)}${td(r.mode)}${td(money(r.amount),1)}</tr>`),...rf.map(r=>`<tr>${td(r.no)}${td(fmtD(r.date))}${td('Refund')}${td(r.mode)}${td(money(-r.amount),1)}</tr>`)])}`};

/* ================= bill composer (OP / ER / DX / PH) ================= */
const CF={OP:{title:'Out-patient billing',sub:'Consultation, investigations and procedures for OP visits. Follow-up visits within the free period are billed at zero automatically.',cats:['Consultation','Laboratory','Radiology','Procedure','Consumables','Registration','Other'],med:false},
  ER:{title:'Emergency billing',sub:'Casualty services with triage and medico-legal (MLC) marking. An unpaid ER bill can be moved to an IP account when the patient is admitted.',cats:['Emergency','Laboratory','Radiology','Procedure','Consumables'],med:true},
  DX:{title:'Diagnostics billing',sub:'Laboratory and radiology billing for walk-in and referred patients.',cats:['Laboratory','Radiology'],med:false},
  PH:{title:'Pharmacy billing',sub:'Counter sales are GST tax invoices at MRP (GST included). Issues to in-patients post to the IP account at MRP, without a separate bill. Expired batches are blocked.',cats:[],med:true}};
const newDraft=t=>({uhid:'',items:[],disc:'',reason:'',pays:[{mode:'Cash',amount:'',ref:''}],src:t==='PH'?'med':'svc',ref:'',triage:'Green',mlc:false,walk:'',walkPh:'',phMode:'OP',admNo:''});
const draft=t=>UI.draft[t]||(UI.draft[t]=newDraft(t));
const creditCorp=t=>{const d=draft(t);const p=pat(d.uhid);return p&&p.payer==='Corporate'&&d.credit!==false&&!(t==='PH'&&d.phMode==='IP')?corpOf(p.corp):null};
const dTot=t=>{const d=draft(t);const cc=creditCorp(t);const pct=cc?cc.disc:Math.min(100,Math.max(0,num(d.disc)));const gross=sum(d.items,i=>i.amt);const disc=r2(gross*pct/100);const tt=totals(d.items,disc);
  const npn=r2(sum(d.items.filter(i=>i.np),i=>i.amt)*(gross?tt.net/gross:1));const credit=cc?r2(tt.net-npn):0;return{...tt,pct,cc,credit,payable:r2(tt.net-credit),paid:sum(d.pays,p=>num(p.amount))}};
const admSelect=no=>field('In-patient account',`<select data-ch="admsel"><option value="">Select admitted patient…</option>${activeAdms().filter(a=>a.status!=='Final bill').map(a=>opt(a.no,`${pname(a.uhid)} – ${curStay(a).bed} – ${a.no}`,no)).join('')}</select>`);
const itemRows=t=>{const d=draft(t);return d.items.map((i,k)=>`<tr><td>${esc(i.name)}${i.med?`<br><small class="mut">Batch ${esc(i.batch)} · exp ${expFmt(i.exp)}${i.gst!=null&&!(t==='PH'&&d.phMode==='IP')?' · GST '+i.gst+'%':''}</small>`:''}${i.np?' <span class="tag">Non-payable</span>':''}</td><td class="n"><input type="number" min="1" step="1" value="${i.qty}" data-in="qty" data-t="${t}" data-i="${k}" aria-label="Quantity"></td>${td(money(i.rate),1)}<td class="n" id="a-${t}-${k}">${money(i.amt)}</td><td><button type="button" class="ghost sm" data-act="rm" data-t="${t}" data-i="${k}" aria-label="Remove">✕</button></td></tr>`)};
const composer=t=>{const c=CF[t],d=draft(t);const ip=t==='PH'&&d.phMode==='IP';
  const src=c.med&&c.cats.length?`<div class="seg">${[['svc','Services'],['med','Medicines & consumables']].map(([k,l])=>`<button type="button" data-act="src" data-t="${t}" data-s="${k}" class="${d.src===k?'on':''}">${l}</button>`).join('')}</div>`:'';
  const docList=`<datalist id="docs">${S.doctors.map(x=>`<option value="${esc(x.name)}">`).join('')}</datalist>`;
  return`<div class="head"><div><h1>${c.title}</h1><p class="mut">${c.sub}</p></div></div>
  <div class="comp"><section class="panel">
  ${t==='PH'?`<div class="seg">${[['OP','Counter sale (OP)'],['IP','Issue to in-patient']].map(([m,l])=>`<button type="button" data-act="ph-mode" data-m="${m}" class="${d.phMode===m?'on':''}">${l}</button>`).join('')}</div>`:''}
  <h3 style="margin-top:0">${ip?'In-patient':'Patient'}</h3>
  ${ip?admSelect(d.admNo):picker(t,d.uhid)}
  ${t==='PH'&&!ip&&!d.uhid?`<div class="row2">${field('Or walk-in customer name',`<input data-in="dr" data-t="PH" data-f="walk" value="${esc(d.walk)}" autocomplete="off">`)}${field('Walk-in mobile',`<input data-in="dr" data-t="PH" data-f="walkPh" value="${esc(d.walkPh)}" inputmode="tel">`)}</div>`:''}
  ${(()=>{if(ip)return'';const p=pat(d.uhid);if(!p)return'';if(p.payer==='Corporate'){const c=corpOf(p.corp);return`<label class="cb"><input type="checkbox" data-ch="credit" data-t="${t}" ${d.credit!==false?'checked':''}> Bill to ${esc(c?.name)} on credit (${c?.disc}% agreed discount, non-payable items paid by patient)</label>`}if(p.payer==='Scheme')return'<p class="note">Scheme covers in-patient packages only. OP, diagnostics and pharmacy are billed as self pay.</p>';if(p.payer==='Insurance')return'<p class="note">OP bills are self pay. The policy is used for cashless admissions.</p>';return''})()}
  ${t==='OP'?field('Add consultation',`<select data-ch="doc" data-t="OP"><option value="">Choose consultant…</option>${S.doctors.map(x=>opt(x.id,`${x.name} – ${x.dept} (${m0(x.fee)})`)).join('')}</select>`):''}
  ${t==='ER'?`<div class="row2">${field('Triage',`<select data-ch="dr" data-t="ER" data-f="triage">${['Red','Yellow','Green'].map(x=>opt(x,x,d.triage)).join('')}</select>`)}${field('Treating doctor',`<input list="docs" data-in="dr" data-t="ER" data-f="ref" value="${esc(d.ref)}">`)}</div><label class="cb"><input type="checkbox" data-ch="mlc" ${d.mlc?'checked':''}> Medico-legal case (MLC) – police intimation recorded</label>`:''}
  ${t==='DX'?field('Referred by',`<input list="docs" data-in="dr" data-t="DX" data-f="ref" value="${esc(d.ref)}" placeholder="Self, in-house or external doctor">`):''}
  ${t==='PH'?field('Prescribed by',`<input list="docs" data-in="dr" data-t="PH" data-f="ref" value="${esc(d.ref)}" placeholder="Doctor name or outside prescription">`):''}
  ${docList}
  <h3>Add items</h3>${src}
  <div class="pick"><input id="q-${t}" data-in="search" data-t="${t}" placeholder="${d.src==='med'?'Search medicine name or code':'Search service name or code'}" autocomplete="off" aria-label="Search items"><div class="res" id="qr-${t}"></div></div>
  <div style="margin-top:12px">${table(['Particulars','#Qty','#Rate','#Amount',''],itemRows(t),{cls:'',empty:'No items yet. Search above to add services or medicines.'})}</div>
  </section>
  <aside class="panel tot"><h2>${ip?'Issue summary':'Bill summary'}</h2>
  <div class="ln"><span>Gross amount</span><b id="g-${t}"></b></div>
  ${ip?'':creditCorp(t)?`<div class="ln"><span>Corporate agreement discount ${creditCorp(t).disc}%</span><b id="d-${t}"></b></div>`:`<div class="row2">${field('Discount %',`<input type="number" min="0" max="100" step="0.5" value="${esc(d.disc)}" data-in="disc" data-t="${t}">`)}${field('Reason',`<select data-ch="dr" data-t="${t}" data-f="reason"><option value="">–</option>${DISC_REASONS.map(x=>opt(x,x,d.reason)).join('')}</select>`)}</div>
  <div class="ln"><span>Discount</span><b id="d-${t}"></b></div>`}
  <div class="ln big"><span>${ip?'Posts to IP account':'Net payable'}</span><b id="n-${t}"></b></div>
  ${t==='PH'&&!ip?'<div class="ln mut"><span>GST included in MRP</span><span id="gst-'+t+'"></span></div>':''}
  ${creditCorp(t)?`<div class="ln"><span>Billed to corporate (credit)</span><b id="cr-${t}"></b></div><div class="ln"><span>Patient pays</span><b id="pp-${t}"></b></div>`:''}
  ${ip?`<button type="button" class="pri" data-act="ph-issue">Issue to IP account</button>`:`<h3>Payment</h3>
  ${d.pays.map((p,k)=>`<div class="payrow"><select data-in="pay" data-t="${t}" data-i="${k}" data-f="mode" aria-label="Mode">${MODES.map(m=>opt(m,m,p.mode)).join('')}</select><input type="number" min="0" step="0.01" placeholder="Amount" value="${esc(p.amount)}" data-in="pay" data-t="${t}" data-i="${k}" data-f="amount" aria-label="Amount"><button type="button" class="ghost sm" data-act="rm-pay" data-t="${t}" data-i="${k}" aria-label="Remove payment row" ${d.pays.length<2?'disabled':''}>✕</button>${p.mode!=='Cash'?`<input placeholder="${REF_LABEL[p.mode]}" value="${esc(p.ref)}" data-in="pay" data-t="${t}" data-i="${k}" data-f="ref">`:''}</div>`).join('')}
  <div class="btnrow"><button type="button" class="ghost sm" data-act="full-pay" data-t="${t}">Fill full amount</button><button type="button" class="ghost sm" data-act="add-pay" data-t="${t}">Split payment</button></div>
  <div class="ln"><span>Paid now</span><b id="pd-${t}"></b></div><div class="ln"><span>Balance (due)</span><b id="bal-${t}"></b></div>
  <button type="button" class="pri" data-act="gen" data-t="${t}">Generate bill &amp; receipt</button>`}
  <div class="btnrow"><button type="button" class="ghost sm" data-act="clear-draft" data-t="${t}">Clear</button><a href="#bills" class="mut" style="align-self:center">Bill register</a></div>
  </aside></div>`};
const refreshTotals=t=>{const d=draft(t),x=dTot(t);const set=(id,v)=>{const e=document.getElementById(id);if(e)e.textContent=v};
  d.items.forEach((i,k)=>set(`a-${t}-${k}`,money(i.amt)));set('g-'+t,money(x.gross));set('d-'+t,money(-x.disc));set('n-'+t,money(x.net));set('gst-'+t,`${money(x.gst)} (CGST ${money(x.gst/2)} + SGST ${money(x.gst/2)})`);set('cr-'+t,money(x.credit));set('pp-'+t,money(x.payable));set('pd-'+t,money(x.paid));set('bal-'+t,money(x.payable-x.paid))};
const searchRes=t=>{const d=draft(t);const q=($('#q-'+t)?.value||'').trim().toLowerCase();if(!q)return'';
  if(d.src==='med')return S.drugs.filter(x=>x.name.toLowerCase().includes(q)||x.code.toLowerCase().includes(q)).slice(0,8).map(x=>{const exp=x.exp<today();return`<button type="button" data-act="add" data-t="${t}" data-c="${x.code}" data-m="1"><span>${esc(x.name)} <small>${x.code} · batch ${esc(x.batch)} · exp ${expFmt(x.exp)}${exp?' · EXPIRED':''} · stock ${x.stock}</small></span><b>${money(x.mrp)}</b></button>`}).join('');
  const cats=CF[t].cats;return S.tariff.filter(x=>cats.includes(x.cat)&&(x.name.toLowerCase().includes(q)||x.code.toLowerCase().includes(q))).slice(0,8).map(x=>`<button type="button" data-act="add" data-t="${t}" data-c="${x.code}"><span>${esc(x.name)} <small>${x.code} · ${x.cat}</small></span><b>${money(x.rate)}</b></button>`).join('')};

/* ================= paper documents ================= */
const docHead=(title,no)=>`<div class="dh"><div><span class="hn">${esc(S.cfg.hospital)}</span><br>${esc(S.cfg.address)}<br>GSTIN ${esc(S.cfg.gstin)} · ${esc(S.cfg.phone)}</div><div class="dtitle"><b>${title}</b><br>${no}</div></div>`;
const tl=(l,v,b)=>`<div class="tl${b?' b':''}"><span>${l}</span><span>${money(v)}</span></div>`;
const billDoc=b=>{if(b.type==='IP')return ipDoc(admOf(b.admNo),'final');const p=pat(b.uhid);const med=b.items.some(i=>i.med);
  const pays=S.receipts.filter(r=>r.billNo===b.no&&!r.admNo),refs=S.refunds.filter(r=>r.billNo===b.no&&!r.admNo);
  return`<div class="doc">${docHead(BT[b.type][1],b.no)}
  <div class="dmeta"><span>Date: ${fmtD(b.date)} ${b.time}</span><span>Patient: ${p?`${esc(p.name)} (${p.uhid}) · ${p.age}/${p.sex}`:esc(b.walk?.name||'Walk-in')+' (walk-in)'}</span>${p?`<span>Payer: ${esc(payerText(p))}</span>`:''}${b.ref?`<span>${b.type==='DX'?'Referred by':b.type==='PH'?'Prescribed by':'Doctor'}: ${esc(b.ref)}</span>`:''}${b.extra?.triage?`<span>Triage: ${esc(b.extra.triage)}${b.extra.mlc?' · MLC case':''}</span>`:''}</div>
  <div class="scroll"><table><thead><tr><th>#</th><th>Particulars</th>${med?'<th>Batch / exp</th><th>HSN</th><th>GST</th>':''}<th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead><tbody>${b.items.map((i,k)=>`<tr><td>${k+1}</td><td>${esc(i.name)}${retQ(b,k)?` <em>(returned ${retQ(b,k)})</em>`:''}</td>${med?`<td>${i.med?esc(i.batch)+' / '+expFmt(i.exp):''}</td><td>${esc(i.hsn||'')}</td><td>${i.gst!=null?i.gst+'%':''}</td>`:''}<td class="n">${i.qty}</td><td class="n">${money(i.rate)}</td><td class="n">${money(i.amt)}</td></tr>`).join('')}</tbody></table></div>
  <div class="dtot">${tl('Gross amount',b.gross)}${b.disc?tl(`Discount (${esc(b.discReason)})`,-b.disc):''}${tl('Net amount',b.net,1)}${b.returns.length?tl('Less returns',-sum(b.returns,x=>x.amt)):''}${b.gst?`<div class="tl"><span>GST included: CGST ${money(b.gst/2)} + SGST ${money(b.gst/2)}</span></div>`:''}${b.credit?tl(`Billed to ${esc(corpOf(b.credit.corp)?.name)} (credit${b.credit.inv?', invoice '+b.credit.inv:''})`,-b.credit.amt)+tl('Payable by patient',billNet(b)-b.credit.amt,1):''}${tl('Paid',billPaid(b))}${tl('Balance due',billDue(b),1)}</div>
  <p class="words">${words(billNet(b))}</p>
  <div class="dpay">${pays.map(r=>`<span>Receipt ${r.no} · ${fmtD(r.date)} ${r.time} · ${r.mode}${r.ref?' ('+esc(r.ref)+')':''} · ${money(r.amount)}</span>`).join('')}${refs.map(r=>`<span>Refund ${r.no} · ${r.mode} · ${money(r.amount)} – ${esc(r.reason)}</span>`).join('')}</div>
  ${b.status==='Cancelled'?`<p class="void">CANCELLED – ${esc(b.cancel.reason)} (by ${esc(b.cancel.by)}, ${b.cancel.t})</p>`:''}
  <p class="foot">Computer-generated document · Prepared by ${esc(b.user)} · Status: ${billState(b)}</p></div>`};
const ipDoc=(a,kind)=>{const c=ipCalc(a),p=pat(a.uhid),st=curStay(a),fb=a.finalBill&&billOf(a.finalBill);const title=kind==='final'?'IP final bill':'Interim bill (provisional)';
  const groups=CATS.filter(k=>c.byCat[k]);const tp=c.tpa,cl=c.claim;
  return`<div class="doc">${docHead(title,kind==='final'&&fb?fb.no:a.no)}
  <div class="dmeta"><span>Patient: ${esc(p.name)} (${p.uhid}) · ${p.age}/${p.sex}</span><span>Admission: ${a.no} · ${fmtD(a.date)} ${a.time}</span><span>Ward / bed: ${esc(wardOf(st.ward).name)} ${st.bed}</span><span>Consultant: ${esc(docOf(a.doctor)?.name||'')}</span><span>Diagnosis: ${esc(a.dx)}</span><span>${a.dischargeDate?'Discharge: '+fmtD(a.dischargeDate)+' '+(a.disT||''):'As of: '+fmtD(today())} · ${c.days} day${c.days>1?'s':''}</span><span>Payer: ${esc(payerText(p))}${cl?' · claim '+cl.no:''}</span></div>
  <h4>Summary by department</h4><div class="scroll"><table><thead><tr><th>Department</th><th class="n">Amount</th></tr></thead><tbody>${groups.map(k=>`<tr><td>${k}</td><td class="n">${money(c.byCat[k])}</td></tr>`).join('')}</tbody></table></div>
  <details><summary>Itemised charges (${c.lines.length} lines)</summary><div class="scroll"><table><thead><tr><th>Date</th><th>Particulars</th><th>Dept</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead><tbody>${c.lines.slice().sort((x,y)=>(x.date||'')<(y.date||'')?-1:1).map(l=>`<tr><td>${fmtD(l.date)}</td><td>${esc(l.name)}${l.np?' (non-payable)':''}</td><td>${l.cat}</td><td class="n">${l.qty}</td><td class="n">${money(l.rate)}</td><td class="n">${money(l.amt)}</td></tr>`).join('')}</tbody></table></div></details>
  <div class="dtot">${tl('Gross bill',c.gross)}${c.disc?tl(`Discount (${esc(a.disc.reason)})`,-c.disc):''}${tl('Net bill',c.net,1)}
  ${tp&&tp.scheme?`${tl(`Scheme package ${tp.pkg?.code} – ${esc(tp.pkg?.name||'')}`,tp.eligible)}${tl(`Payable by ${esc(cl.insurer)} (${cl.finalApproved!=null?'final approval':'approved so far'})`,-c.insurer,1)}${tl('Hospital write-off (not charged to beneficiary)',-c.writeOff)}`:''}
  ${c.corp?tl(`Billed to ${esc(corpOf(a.corp.code)?.name)} (letter ${esc(a.corp.letter||'pending')}${a.corp.limit?', limit '+m0(a.corp.limit):''})`,-c.corp,1):''}
  ${tp&&!tp.scheme?`${tl('Non-payable items',-tp.np)}${tp.roomExcess?tl('Room rent above eligible limit',-tp.roomExcess):''}${tp.prop?tl(`Proportionate deduction (${Math.round(tp.ratio*100)}% eligible)`,-tp.prop):''}${tp.copay?tl(`Co-pay ${cl.copay}%`,-tp.copay):''}${tl('Eligible claim',tp.eligible)}${tl(`Insurer payable (${cl.finalApproved!=null?'final approval':'approved so far'})`,-c.insurer,1)}`:''}
  ${tl('Patient share',c.patientShare,1)}${tl('Advances received',-c.adv)}${c.ref?tl('Refunded',c.ref):''}${tl(c.balance>=0?'Balance payable by patient':'Refundable to patient',Math.abs(c.balance),1)}</div>
  <p class="words">Patient share: ${words(c.patientShare)}</p>
  ${a.clearance?`<p class="foot">Billing clearance ${a.clearance} issued ${a.clrT}.</p>`:''}
  <p class="foot">Computer-generated document · ${kind==='final'?'Prepared by '+esc(fb?.user||S.user.name):'Provisional – charges may change until discharge'}</p></div>`};

/* ================= bill register ================= */
const billsList=()=>{const f=UI.bf;const q=f.q.trim().toLowerCase();
  const list=S.bills.filter(b=>(!f.from||b.date>=f.from)&&(!f.to||b.date<=f.to)&&(!f.type||b.type===f.type)&&(!f.status||billState(b)===f.status)&&(!q||b.no.toLowerCase().includes(q)||(pname(b.uhid)||b.walk?.name||'').toLowerCase().includes(q)||b.uhid.toLowerCase().includes(q))).slice().reverse();
  const rows=list.slice(0,200).map(b=>`<tr>${td(`<button type="button" class="ghost sm" data-act="view-bill" data-no="${b.no}">${b.no}</button>`)}${td(fmtD(b.date)+' '+b.time)}${td(BT[b.type][1])}${td(esc(pname(b.uhid)||b.walk?.name||'Walk-in'))}${td(money(b.type==='IP'?b.net:billNet(b)),1)}${td(money(billDue(b)),1)}${td(tag(billState(b)))}</tr>`);
  return`<p class="mut">${list.length} bills · net ${money(sum(list.filter(b=>b.status!=='Cancelled'),b=>b.type==='IP'?b.net:billNet(b)))} · due ${money(sum(list,billDue))}${list.length>200?' · showing latest 200':''}</p>`+table(['Bill no','Date','Type','Patient','#Net','#Due','Status'],rows,{empty:'No bills match these filters.'})};
const billsV=()=>{const f=UI.bf;return`<div class="head"><div><h1>Bill register</h1><p class="mut">Every bill raised at the desk. Open one to reprint, collect a due, record a pharmacy return or cancel it (supervisor).</p></div></div>
  <section class="panel"><div class="row2">${field('From',`<input type="date" data-in="bf" data-f="from" value="${f.from}">`)}${field('To',`<input type="date" data-in="bf" data-f="to" value="${f.to}">`)}${field('Type',`<select data-ch="bf" data-f="type"><option value="">All types</option>${Object.entries(BT).map(([k,v])=>opt(k,v[1],f.type)).join('')}</select>`)}${field('Status',`<select data-ch="bf" data-f="status"><option value="">All</option>${['Paid','Due','Cancelled'].map(s=>opt(s,s,f.status)).join('')}</select>`)}${field('Search',`<input data-in="bf" data-f="q" value="${esc(f.q)}" placeholder="Bill no, UHID or name">`)}</div>
  <div id="list-bills">${billsList()}</div></section>`};

/* ================= in-patients ================= */
const ipList=()=>{const act=activeAdms();const beds=S.wards.reduce((n,w)=>n+w.beds.length,0);const tAdv=sum(act,a=>ipCalc(a).adv);
  const rows=act.map(a=>{const c=ipCalc(a);const low=a.status==='Admitted'&&c.patientShare>0&&c.adv/c.patientShare<.5;return`<tr>${td(`<button type="button" class="ghost sm" data-act="open-adm" data-no="${a.no}">${a.no}</button>`)}${td(esc(pname(a.uhid))+'<br><small class="mut">'+a.uhid+'</small>')}${td(curStay(a).bed+' · '+wardOf(curStay(a).ward).name)}${td(c.days)}${td(esc(a.payer==='Scheme'?'Scheme':a.payer))}${td(money(c.gross),1)}${td(money(c.adv),1)}${td(`<span class="${c.balance>0?'':'mut'}">${money(c.balance)}</span>${low?' <span class="tag t-due">Low deposit</span>':''}`,1)}${td(tag(a.status))}</tr>`});
  const past=S.adms.filter(a=>a.status==='Discharged').slice(-8).reverse();
  return`<div class="head"><div><h1>In-patient billing</h1><p class="mut">Running accounts from admission to billing clearance. Bed, nursing and duty-doctor charges post automatically for each day of stay.</p></div><div class="acts"><button type="button" data-act="new-adm">New admission</button></div></div>
  <div class="kpis">${kpi('Beds occupied',`${act.length} / ${beds}`)}${kpi('Admitted today',S.adms.filter(a=>a.date===today()).length)}${kpi('Discharges in process',act.filter(a=>a.status!=='Admitted').length)}${kpi('Advances held',m0(tAdv))}</div>
  <section class="panel"><h2>Current in-patients</h2>${table(['Adm no','Patient','Bed','Days','Payer','#Running bill','#Advance','#Balance','Status'],rows,{empty:'No patients admitted.'})}</section>
  <section class="panel"><h2>Bed board</h2>${bedBoard()}</section>
  <section class="panel"><h2>Recent discharges</h2>${table(['Adm no','Patient','Admitted','Discharged','Final bill','Clearance'],past.map(a=>`<tr>${td(`<button type="button" class="ghost sm" data-act="open-adm" data-no="${a.no}">${a.no}</button>`)}${td(esc(pname(a.uhid)))}${td(fmtD(a.date))}${td(fmtD(a.dischargeDate))}${td(a.finalBill||'')}${td(a.clearance||'')}</tr>`))}</section>`};
const ipDetail=a=>{const c=ipCalc(a),p=pat(a.uhid),st=curStay(a),w=wardOf(st.ward),cl=c.claim;const open=a.status==='Admitted'||a.status==='Discharge initiated';
  const btn=(act,l,cls='ghost',dis)=>`<button type="button" class="${cls}" data-act="${act}" data-no="${a.no}"${dis?' disabled':''}>${l}</button>`;
  const sch=cl&&cl.kind==='Scheme';
  const acts=a.status==='Admitted'?[btn('pc','Post charges',''),btn('med-issue','Issue medicines'),...(sch?[]:[btn('adv','Collect advance')]),btn('xfer','Transfer bed'),...(sch||a.claim?[]:[btn('disc','Discount')]),btn('interim','Interim bill'),btn('init-dis','Initiate discharge','warn')]
    :a.status==='Discharge initiated'?[btn('pc','Post late charges'),...(sch?[]:[btn('adv','Collect advance')]),btn('interim','Draft final bill'),btn('final','Generate final bill',''),btn('undo-dis','Revert to admitted','warn')]
    :a.status==='Final bill'?[btn('view-final','View final bill'),btn('settle',c.balance>0.009?`Collect ${money(c.balance)}`:c.balance<-0.009?`Refund ${money(-c.balance)}`:'Balance settled','',Math.abs(c.balance)<0.01),btn('clear-ip','Issue billing clearance','',Math.abs(c.balance)>0.009)]
    :[btn('view-final','View final bill')];
  acts.push(`<button type="button" class="ghost" data-act="pdf" data-k="ip" data-no="${a.no}">${a.finalBill?'Final bill PDF':'Interim bill PDF'}</button>`);
  const rows=[...c.lines.filter(l=>!l.id),...a.charges].sort((x,y)=>(x.date||'')<(y.date||'')?-1:(x.date||'')>(y.date||'')?1:0).map(l=>`<tr class="${l.x?'x':''}">${td(fmtD(l.date))}${td(esc(l.name)+(l.np?' <span class="tag">Non-payable</span>':'')+(l.x?`<br><small>Reversed: ${esc(l.x.reason)} (${esc(l.x.by)})</small>`:''))}${td(l.cat)}${td(esc(l.src||''))}${td(l.qty,1)}${td(money(l.rate),1)}${td(money(l.amt),1)}${td(l.id&&!l.x&&open?`<button type="button" class="ghost sm" data-act="x-line" data-no="${a.no}" data-id="${l.id}">Reverse</button>`:'')}</tr>`);
  const pays=[...S.receipts.filter(r=>r.admNo===a.no).map(r=>`<tr>${td(r.no)}${td(fmtD(r.date)+' '+r.time)}${td(r.kind)}${td(r.mode+(r.ref?' · '+esc(r.ref):''))}${td(money(r.amount),1)}</tr>`),...S.refunds.filter(r=>r.admNo===a.no).map(r=>`<tr>${td(r.no)}${td(fmtD(r.date)+' '+r.time)}${td('Refund – '+esc(r.reason))}${td(r.mode)}${td(money(-r.amount),1)}</tr>`)];
  return`<div class="head"><div><button type="button" class="ghost sm" data-act="adm-back">← All in-patients</button><h1 style="margin-top:10px">${esc(p.name)}</h1><p class="mut">${a.no} · ${p.uhid} · ${p.age}/${p.sex} · ${tag(a.status)}</p></div></div>
  <div class="info"><div><span>Ward / bed</span>${esc(w.name)} ${st.bed} (${m0(w.bed)}/day)</div><div><span>Admitted</span>${fmtD(a.date)} ${a.time} · ${esc(a.type)}</div><div><span>Length of stay</span>${c.days} day${c.days>1?'s':''}${a.dischargeDate?' (discharge '+fmtD(a.dischargeDate)+')':''}</div><div><span>Consultant</span>${esc(docOf(a.doctor)?.name||'')}</div><div><span>Diagnosis</span>${esc(a.dx)}</div><div><span>Payer</span>${esc(payerText(p))}${cl?` · <button type="button" class="ghost sm" data-act="claim" data-no="${cl.no}">${cl.no}</button>`:''}</div>${a.stays.length>1?`<div><span>Bed history</span>${a.stays.map(s=>s.bed+' from '+fmtD(s.from)).join(' → ')}</div>`:''}${a.clearance?`<div><span>Clearance</span>${a.clearance}</div>`:''}</div>
  <div class="kpis">${kpi('Running bill',m0(c.gross),c.disc?'after discount '+m0(c.net):'')}${cl?kpi(sch?'Scheme pays':'Insurer share',m0(c.insurer),`${cl.status} · limit ${m0(c.tpa.limit)}`):''}${a.corp?kpi('Corporate share',m0(c.corp),`${esc(corpOf(a.corp.code)?.name)}${a.corp.limit?' · limit '+m0(a.corp.limit):''}`):''}${sch?kpi('Hospital write-off',m0(c.writeOff),'bill above package rate'):''}${kpi('Patient share',m0(c.patientShare))}${kpi('Advances (net)',m0(c.adv-c.ref))}${kpi(c.balance>=0?'Balance due from patient':'Refundable to patient',m0(Math.abs(c.balance)),'',c.balance>0)}</div>
  <div class="btnrow">${acts.join('')}</div>
  ${a.status!=='Admitted'?(()=>{const tt=tatOf(a);const pd=pendingDepts(a);return`<section class="panel"><div class="ph"><h2>Discharge progress</h2><span class="${tt&&tt.total>tt.target?'tag t-due':'mut'}">${tt?(tt.done?'Completed in ':'Running for ')+fmtMin(tt.total)+' · target '+fmtMin(tt.target):''}</span></div>
    ${a.status==='Discharge initiated'?`<p class="mut">Each department confirms that all its charges for this patient are posted. The final bill unlocks when none are pending (${pd.length} pending).</p>`:''}
    ${table(['Department','Status','Confirmed by',''],CLR_DEPTS(a).map(d=>{const x=a.dc&&a.dc[d];return`<tr>${td(d)}${td(x?tag('Cleared')+' <small class="mut">'+esc(x.note)+'</small>':tag('Pending'))}${td(x?esc(x.by)+'<br><small class="mut">'+x.t+'</small>':'')}${td(!x&&a.status==='Discharge initiated'?`<button type="button" class="ghost sm" data-act="dclr" data-no="${a.no}" data-d="${esc(d)}">Confirm no pending charges</button>`:'')}</tr>`}),{cls:''})}
    ${tt&&tt.toBill!=null?`<p class="mut">Initiation to final bill ${fmtMin(tt.toBill)}${tt.toClear!=null?' · final bill to clearance '+fmtMin(tt.toClear):''}</p>`:''}</section>`})():''}
  ${cl&&cl.status!=='Final approved'&&cl.status!=='Settled'&&a.status==='Discharge initiated'?`<p class="note">Final bill is blocked until the insurer's final approval is recorded on the TPA desk (claim ${cl.no} is "${cl.status}").</p>`:''}
  ${sch?`<p class="note">Scheme beneficiary: cashless under package ${esc(c.tpa.pkg?.code)} (${m0(c.tpa.eligible)}). No advance or balance is collected; charges above the package are written off by the hospital.</p>`:''}
  ${a.corp&&a.corp.limit&&c.net-c.corp>0.5&&c.corp>=a.corp.limit?`<p class="note">The bill has crossed the corporate authorization limit of ${m0(a.corp.limit)}. Ask the corporate for an extended letter, or collect the excess from the patient.</p>`:''}
  ${cl&&c.tpa.roomExcess?`<p class="note">Room rent ${m0(w.bed)}/day is above the policy limit of ${m0(cl.si*cl.roomCap/100)}/day (${cl.roomCap}% of sum insured). The insurer pays only ${Math.round(c.tpa.ratio*100)}% of room-linked charges; the patient pays the rest.</p>`:''}
  <div class="g2"><section class="panel"><h2>Charges by department</h2>${bars(Object.entries(c.byCat).map(([l,v])=>({l,v})))}</section>
  <section class="panel"><h2>Advances, settlements &amp; refunds</h2>${table(['No','Date','Kind','Mode','#Amount'],pays,{empty:'No money received yet.'})}</section></div>
  <section class="panel"><h2>Charge sheet</h2>${table(['Date','Particulars','Dept','Posted by','#Qty','#Rate','#Amount',''],rows)}</section>`};
const ipV=()=>{const a=UI.adm&&admOf(UI.adm);return a?ipDetail(a):ipList()};
const admModal=()=>{const o=UI.ad;const p=pat(o.uhid);const w=wardOf(o.ward);const vac=w?w.beds.filter(b=>!occupant(b)):[];
  return`<form data-form="adm">${o.fromEr?`<p class="note">Moving emergency bill ${o.fromEr} into the new IP account.</p>`:''}
  ${field('Patient',o.fromEr?`<b>${esc(p?.name)}</b>`:picker('ad',o.uhid))}
  <div class="row2">${field('Ward',`<select data-ch="mr" data-o="ad" data-f="ward">${S.wards.map(x=>opt(x.code,`${x.name} – ${m0(x.bed)}/day (${x.beds.filter(b=>!occupant(b)).length} free)`,o.ward)).join('')}</select>`)}${field('Bed',`<select data-ch="m" data-o="ad" data-f="bed">${vac.map(b=>opt(b,b,o.bed)).join('')||'<option value="">No vacant bed</option>'}</select>`)}</div>
  <div class="row2">${field('Admitting consultant',`<select data-ch="m" data-o="ad" data-f="doctor">${S.doctors.map(x=>opt(x.id,x.name+' – '+x.dept,o.doctor)).join('')}</select>`)}${field('Admission type',`<select data-ch="m" data-o="ad" data-f="type">${['Planned','Emergency','Day care'].map(x=>opt(x,x,o.type)).join('')}</select>`)}</div>
  ${field('Provisional diagnosis',`<input data-in="m" data-o="ad" data-f="dx" value="${esc(o.dx||'')}" required>`)}
  ${field('Payer',`<select data-ch="mr" data-o="ad" data-f="payer">${Object.entries(PAYERS).map(([k,v])=>opt(k,v,o.payer)).join('')}</select>`)}
  ${o.payer==='Corporate'?`<fieldset><legend>Corporate authorization</legend>${p&&p.corp?`<p class="mut">${esc(corpOf(p.corp)?.name)} · employee ${esc(p.empId)} (${esc(p.rel)})</p>`:'<p class="note bad">This patient is not linked to a corporate. Update the patient in Registration first.</p>'}<div class="row2">${field('Authorization letter number',`<input data-in="m" data-o="ad" data-f="letter" value="${esc(o.letter||'')}">`)}${field('Approved limit (₹, blank = open)',`<input type="number" min="0" data-in="m" data-o="ad" data-f="limit" value="${esc(o.limit||'')}">`)}</div></fieldset>`:''}
  ${o.payer==='Scheme'?`<fieldset><legend>Scheme package</legend>${p&&p.scheme?`<p class="mut">${esc(p.scheme)} · card ${esc(p.schemeId)}</p>`:'<p class="note bad">This patient has no scheme card on file. Update the patient in Registration first.</p>'}${field('Package',`<select data-ch="m" data-o="ad" data-f="pkg">${S.pkgs.map(k=>opt(k.code,`${k.code} – ${k.name} (${m0(k.rate)}, ${k.days} days)`,o.pkg)).join('')}</select>`)}<p class="mut">Pre-auth for this package is raised automatically. No advance is collected from scheme beneficiaries.</p></fieldset>`:''}
  ${o.payer==='Insurance'?`<fieldset><legend>Pre-authorization</legend>${p&&p.policy?`<p class="mut">${esc(p.insurer)} via ${esc(p.tpa)} · policy ${esc(p.policy)} · sum insured ${m0(p.si)}${p.copay?' · co-pay '+p.copay+'%':''}</p>`:'<p class="note bad">This patient has no policy on file. Update the patient in Registration first, or admit as self pay.</p>'}${field('Estimated cost for pre-auth (₹)',`<input type="number" min="0" data-in="m" data-o="ad" data-f="estimate" value="${esc(o.estimate||'')}">`)}</fieldset>`:''}
  ${o.payer==='Scheme'?'':`<fieldset><legend>Initial advance (optional)</legend><div class="row2">${field('Amount (₹)',`<input type="number" min="0" data-in="m" data-o="ad" data-f="adv" value="${esc(o.adv||'')}">`)}${field('Mode',`<select data-ch="m" data-o="ad" data-f="mode">${MODES.map(m=>opt(m,m,o.mode)).join('')}</select>`)}</div>${field('Reference',`<input data-in="m" data-o="ad" data-f="ref" value="${esc(o.ref||'')}" placeholder="Not needed for cash">`)}</fieldset>`}
  <p class="mut">IP admission and medical-records charges post automatically.</p><button class="pri">Admit patient</button></form>`};
const pcModal=a=>{const o=UI.pc;const cls=wardOf(curStay(a).ward).cls;const items=S.tariff.filter(t=>t.cat===o.cat);
  return`<form data-form="pc" data-no="${a.no}"><p class="mut">Rates follow the patient's current ward class (${cls}${S.cfg.factors[cls]!==1?', ×'+S.cfg.factors[cls]+' on ward-linked services':''}).</p>
  ${field('Department',`<select data-ch="mr" data-o="pc" data-f="cat">${IP_CATS.map(c=>opt(c,c,o.cat)).join('')}</select>`)}
  ${field('Service',`<select data-ch="m" data-o="pc" data-f="code">${items.map(t=>opt(t.code,`${t.name} – ${money(rateFor(t,cls))}${t.np?' (non-payable)':''}`,o.code)).join('')}</select>`)}
  <div class="row2">${field('Quantity',`<input type="number" min="1" step="1" data-in="m" data-o="pc" data-f="qty" value="${esc(o.qty)}">`)}${field('Service date',`<input type="date" data-in="m" data-o="pc" data-f="date" value="${esc(o.date)}" min="${a.date}" max="${today()}">`)}${field('Ordering point',`<select data-ch="m" data-o="pc" data-f="src">${['Ward','ICU','Laboratory','Radiology','OT','Blood bank','Physiotherapy','Dietary','Billing'].map(x=>opt(x,x,o.src)).join('')}</select>`)}</div>
  <button class="pri">Post charge</button></form>`};
const xferModal=a=>{const o=UI.tr;const w=wardOf(o.ward);const vac=w.beds.filter(b=>!occupant(b));
  return`<form data-form="xfer" data-no="${a.no}"><p class="mut">Current: ${wardOf(curStay(a).ward).name} ${curStay(a).bed}. The new ward rate applies from today.</p>
  <div class="row2">${field('New ward',`<select data-ch="mr" data-o="tr" data-f="ward">${S.wards.map(x=>opt(x.code,`${x.name} – ${m0(x.bed)}/day`,o.ward)).join('')}</select>`)}${field('Bed',`<select data-ch="m" data-o="tr" data-f="bed">${vac.map(b=>opt(b,b,o.bed)).join('')||'<option value="">No vacant bed</option>'}</select>`)}</div>
  ${field('Reason',`<input data-in="m" data-o="tr" data-f="reason" value="${esc(o.reason||'')}" placeholder="e.g. stepped down from ICU, patient request">`)}<button class="pri">Transfer</button></form>`};

/* ================= TPA desk ================= */
const claimAge=c=>c.sent?diffDays(c.sent,today()):diffDays(c.log[0].d,today());
const tpaV=()=>{const pend=S.claims.filter(c=>['Submitted','Query raised','Enhancement requested'].includes(c.status));
  const recv=S.claims.filter(c=>['Final bill sent','Final approved'].includes(c.status));
  const set30=S.claims.filter(c=>c.settled&&diffDays(c.settled.date,today())<=30);
  const buckets=[['0–30 days',0,30],['31–60 days',31,60],['61–90 days',61,90],['Over 90 days',91,1e9]].map(([l,a,b])=>({l,v:sum(recv.filter(c=>{const d=claimAge(c);return d>=a&&d<=b}),c=>c.finalApproved??c.claimed??0)}));
  const rows=S.claims.slice().reverse().map(c=>{const a=admOf(c.admNo);return`<tr>${td(`<button type="button" class="ghost sm" data-act="claim" data-no="${c.no}">${c.no}</button>`)}${td(esc(pname(c.uhid))+'<br><small class="mut">'+c.admNo+(a?' · '+a.status:'')+'</small>')}${td(esc(c.insurer)+'<br><small class="mut">'+esc(c.kind==='Scheme'?'Scheme · '+c.pkg:c.tpa)+'</small>')}${td(money(c.requested),1)}${td(money(c.approved),1)}${td(c.finalApproved!=null?money(c.finalApproved):'–',1)}${td(claimAge(c)+' d',1)}${td(tag(c.status))}</tr>`});
  return`<div class="head"><div><h1>TPA, insurance &amp; schemes</h1><p class="mut">Cashless claims from pre-authorization to settlement: queries, enhancements, final approval, payment with TDS and disallowance. Government scheme claims follow the same steps at fixed package rates.</p></div></div>
  <div class="kpis">${kpi('Awaiting insurer decision',pend.length,'pre-auth, query or enhancement')}${kpi('Approved for current in-patients',m0(sum(S.claims.filter(c=>{const a=admOf(c.admNo);return a&&a.status!=='Discharged'}),c=>c.approved)))}${kpi('Receivable from insurers',m0(sum(recv,c=>c.finalApproved??c.claimed??0)),recv.length+' claims',1)}${kpi('Settled in last 30 days',m0(sum(set30,c=>c.settled.amt)),set30.length?'TDS '+m0(sum(set30,c=>c.settled.tds))+' · disallowed '+m0(sum(set30,c=>c.settled.disallow)):'')}</div>
  <div class="g2"><section class="panel"><h2>Receivable ageing</h2>${bars(buckets)}<p class="mut">Counted from the day the final bill was sent to the insurer.</p></section>
  <section class="panel"><h2>Deduction rules applied</h2><p>Non-payable items (admission, records, toiletries, attendant diet) are excluded. If the room rate is above the policy limit (default ${S.cfg.roomCap}% of sum insured per day, ICU ${S.cfg.icuCap}%), the excess room rent and a proportionate share of room-linked charges (consultation, nursing, procedures, OT) are deducted. Medicines, consumables, implants and diagnostics are not cut proportionately. Co-pay applies last.</p></section></div>
  <section class="panel"><h2>All claims</h2>${table(['Claim','Patient','Insurer / TPA','#Requested','#Approved','#Final','#Age','Status'],rows)}</section>`};
const CLAIM_ACTS={'Submitted':[['Approved','Record approval','amt'],['Query raised','Insurer raised a query','note'],['Rejected','Record rejection','note']],
  'Query raised':[['Query replied','Query answered and resubmitted','note']],
  'Approved':[['Enhancement requested','Request enhancement','amt'],['Final bill sent','Send final bill to insurer','auto']],
  'Enhancement requested':[['Approved','Record enhancement decision (0 if denied)','amt']],
  'Final bill sent':[['Final approved','Record final approval','amt'],['Query raised','Insurer raised a query','note']],
  'Final approved':[['Settled','Record payment received','settle']],'Settled':[],'Rejected':[]};
const claimModal=c=>{const a=admOf(c.admNo);const k=ipCalc(a);const t=k.tpa;const acts=CLAIM_ACTS[c.status]||[];
  const dl=(l,v)=>`<div class="tl"><span>${l}</span><span>${money(v)}</span></div>`;
  return`<div class="info"><div><span>Patient</span>${esc(pname(c.uhid))} · ${c.uhid}</div><div><span>Admission</span>${c.admNo} · ${esc(a.status)}</div><div><span>Insurer / TPA</span>${esc(c.insurer)} / ${esc(c.tpa)}</div><div><span>Policy</span>${esc(c.policy)}</div><div><span>Status</span>${tag(c.status)}</div><div><span>Requested · approved</span>${m0(c.requested)} · ${m0(c.approved)}</div>${c.finalApproved!=null?`<div><span>Final approved</span>${m0(c.finalApproved)}</div>`:''}${c.settled?`<div><span>Settlement</span>${m0(c.settled.amt)} + TDS ${m0(c.settled.tds)} · disallowed ${m0(c.settled.disallow)} · ${esc(c.settled.utr)}</div>`:''}</div>
  <div class="g2"><div>${t.scheme?`<h3>Package claim</h3><div class="dtot" style="max-width:none;margin:0">${dl('Hospital bill at tariff',k.gross)}${dl(`Package ${t.pkg?.code} – ${esc(t.pkg?.name||'')}`,t.eligible)}${dl('Approval limit',t.limit)}<div class="tl b"><span>Scheme pays</span><span>${money(t.insurerPays)}</span></div>${dl('Hospital write-off',k.writeOff)}<div class="tl b"><span>Beneficiary pays</span><span>${money(0)}</span></div></div><p class="mut">Package rates are sample figures. Load the hospital's empanelled package list in Masters.</p>`:`<h3>Claim calculation on current bill</h3><div class="dtot" style="max-width:none;margin:0">${dl('Gross bill',k.gross)}${dl('Less non-payable items',-t.np)}${dl('Less room rent above limit',-t.roomExcess)}${dl(`Less proportionate deduction (on ${m0(t.propBase)} room-linked)`,-t.prop)}${dl('Admissible amount',t.admissible)}${dl(`Less co-pay ${c.copay}%`,-t.copay)}<div class="tl b"><span>Eligible claim</span><span>${money(t.eligible)}</span></div>${dl('Approval limit',t.limit)}<div class="tl b"><span>Insurer pays</span><span>${money(t.insurerPays)}</span></div>${dl('Patient pays',k.patientShare)}</div>
  <form data-form="claimEdit" data-no="${c.no}"><h3>Policy terms</h3><div class="row2">${field('Sum insured (₹)',`<input name="si" type="number" min="0" value="${c.si}">`)}${field('Co-pay %',`<input name="copay" type="number" min="0" max="50" value="${c.copay}">`)}${field('Room cap % of SI',`<input name="roomCap" type="number" min="0" step="0.5" value="${c.roomCap}">`)}${field('ICU cap % of SI',`<input name="icuCap" type="number" min="0" step="0.5" value="${c.icuCap}">`)}</div><button class="ghost">Save terms</button></form>`}</div>
  <div><h3>Timeline</h3><ul class="timeline">${c.log.map(l=>`<li><b>${esc(l.s)}</b>${l.amt!=null?' · '+money(l.amt):''}<br><span class="mut">${fmtD(l.d)} ${l.t} · ${esc(l.u)}${l.note?' · '+esc(l.note):''}</span></li>`).join('')}</ul>
  ${acts.length?`<form data-form="claimAct" data-no="${c.no}"><h3>Next step</h3>${field('Action',`<select name="s">${acts.map(([s,l])=>opt(s,l)).join('')}</select>`)}
  <div class="row2">${field(c.status==='Approved'?'Amount (enhancement asked / final bill = eligible)':'Amount (₹)',`<input name="amt" type="number" min="0" step="0.01" placeholder="${c.status==='Approved'?t.eligible:c.status==='Final bill sent'?c.claimed:c.status==='Final approved'?c.finalApproved:''}">`)}${c.status==='Final approved'?field('TDS deducted (₹)',`<input name="tds" type="number" min="0" step="0.01" value="${r2(c.finalApproved*0.1)}">`):''}</div>
  ${c.status==='Final approved'?field('UTR / payment reference',`<input name="utr">`):''}${field('Note',`<input name="note" placeholder="Query details, approval letter ref, etc.">`)}<button class="pri">Save step</button></form>`:'<p class="mut">This claim is closed.</p>'}</div></div>`};

/* ================= cashier ================= */
const DENOMS=[500,200,100,50,20,10,5,2,1];
const cashV=()=>{const sh=curShift();
  const hist=S.shifts.filter(s=>s.status==='Open'||shiftExp(s).rc.length||s.denoms).slice().reverse().slice(0,15).map(s=>{const x=shiftExp(s);return`<tr>${td(s.id)}${td(esc(s.user))}${td(fmtD(s.date))}${td(s.openT+(s.closeT?' – '+s.closeT:''))}${td(money(x.total),1)}${td(money(x.cash),1)}${td(s.status==='Closed'?money(s.counted):'–',1)}${td(s.status==='Closed'?money(s.variance):'–',1)}${td(tag(s.status))}${td(`<button type="button" class="ghost sm" data-act="pdf" data-k="shift" data-no="${s.id}">Cash report PDF</button>`)}</tr>`});
  if(!sh)return`<div class="head"><div><h1>Cashier &amp; day-end</h1><p class="mut">Open a shift with the cash float before collecting money. Every receipt and refund is tied to the open shift.</p></div></div>
  <section class="panel"><h2>Open a cash shift for ${esc(S.user.name)}</h2><form data-form="shiftOpen">${field('Opening float (₹)',`<input name="float" type="number" min="0" value="2000">`)}<button class="pri">Open shift</button></form></section>
  <section class="panel"><h2>Shift history</h2>${table(['Shift','User','Date','Time','#Net collection','#Cash expected','#Cash counted','#Variance','Status',''],hist)}</section>`;
  const x=shiftExp(sh);const counted=r2(DENOMS.reduce((s,d)=>s+d*num(UI.den[d]),0));
  return`<div class="head"><div><h1>Cashier &amp; day-end</h1><p class="mut">Shift ${sh.id} · ${esc(sh.user)} · opened ${fmtD(sh.date)} ${sh.openT} with ${money(sh.float)} float</p></div></div>
  <div class="kpis">${kpi('Net collection this shift',m0(x.total),`${x.rc.length} receipts · ${x.rf.length} refunds`,1)}${kpi('Cash expected in drawer',money(x.cash),'float + cash in − cash refunds')}${kpi('Non-cash to reconcile',m0(sum(MODES.filter(m=>m!=='Cash'),m=>x.by[m].in-x.by[m].out)),'card, UPI, cheque, online')}</div>
  <div class="g2"><section class="panel"><h2>Expected by payment mode</h2>${table(['Mode','#Received','#Refunded','#Net'],MODES.map(m=>`<tr>${td(m)}${td(money(x.by[m].in),1)}${td(money(x.by[m].out),1)}${td(money(x.by[m].in-x.by[m].out),1)}</tr>`),{cls:''})}<p class="mut">Match card totals with the POS settlement slip, UPI with the merchant app statement, and cheques with the deposit slip before closing.</p></section>
  <section class="panel"><h2>Cash count by denomination</h2><div class="den">${DENOMS.map(d=>`<label>₹${d} × <input type="number" min="0" step="1" data-in="den" data-v="${d}" value="${esc(UI.den[d]||'')}"></label>`).join('')}</div>
  <div class="tot" style="margin-top:12px"><div class="ln"><span>Cash counted</span><b id="den-c">${money(counted)}</b></div><div class="ln"><span>Expected</span><b>${money(x.cash)}</b></div><div class="ln big"><span>Variance</span><b id="den-v">${money(counted-x.cash)}</b></div></div>
  <form data-form="shiftClose">${field('Remarks (required if there is a variance)',`<input name="remarks">`)}<button class="pri">Close shift &amp; submit to Accounts</button></form></section></div>
  <section class="panel"><h2>Receipts in this shift</h2>${table(['Receipt','Time','Patient','Kind','Mode','#Amount'],x.rc.slice().reverse().map(r=>`<tr>${td(r.no)}${td(r.time)}${td(esc(pname(r.uhid)||'Walk-in'))}${td(esc(r.kind)+(r.billNo?' · '+r.billNo:r.admNo?' · '+r.admNo:''))}${td(r.mode)}${td(money(r.amount),1)}</tr>`))}</section>
  ${x.rf.length?`<section class="panel"><h2>Refunds in this shift</h2>${table(['Refund','Time','Patient','Reason','Mode','#Amount'],x.rf.map(r=>`<tr>${td(r.no)}${td(r.time)}${td(esc(pname(r.uhid)))}${td(esc(r.reason))}${td(r.mode)}${td(money(r.amount),1)}</tr>`))}</section>`:''}
  <section class="panel"><h2>Shift history</h2>${table(['Shift','User','Date','Time','#Net collection','#Cash expected','#Cash counted','#Variance','Status',''],hist)}</section>`};

/* ================= reports ================= */
const inR=d=>d>=UI.rf&&d<=UI.rt;
const REPORTS={
  collection:['Daily collection',()=>{const rc=S.receipts.filter(r=>inR(r.date)),rf=S.refunds.filter(r=>inR(r.date));const kinds=[...new Set(rc.map(r=>r.kind))];
    const rows=MODES.map(m=>[m,...kinds.map(k=>sum(rc.filter(r=>r.mode===m&&r.kind===k),r=>r.amount)),sum(rf.filter(r=>r.mode===m),r=>r.amount)]).map(r=>[...r,r2(r.slice(1,-1).reduce((s,v)=>s+v,0)-r[r.length-1])]);
    const tot=['Total',...rows[0].slice(1).map((_,i)=>sum(rows,r=>r[i+1]))];
    const heads=['Mode',...kinds,'Refunds','Net'];
    return{html:`<div class="kpis">${kpi('Gross receipts',m0(sum(rc,r=>r.amount)),rc.length+' receipts')}${kpi('Refunds',m0(sum(rf,r=>r.amount)),rf.length+' refunds')}${kpi('Net collection',m0(tot[tot.length-1]),'',1)}</div>`+table(heads.map((h,i)=>i?'#'+h:h),[...rows,tot].map((r,i)=>`<tr${i===rows.length?' style="font-weight:700"':''}>${r.map((v,j)=>td(j?money(v):v,j)).join('')}</tr>`),{cls:''})+`<h3>Day-wise</h3>`+bars([...new Set(rc.map(r=>r.date))].sort().map(d=>({l:fmtD(d),v:r2(sum(rc.filter(r=>r.date===d),r=>r.amount)-sum(rf.filter(r=>r.date===d),r=>r.amount))}))),
      csv:[heads,...rows,tot]}}],
  revenue:['Department revenue',()=>{const rv=catRevenue(UI.rf,UI.rt).sort((a,b)=>b.v-a.v);const bt=Object.keys(BT).map(k=>{const l=S.bills.filter(b=>b.type===k&&b.status!=='Cancelled'&&inR(b.date));return[BT[k][1],l.length,sum(l,b=>b.gross),sum(l,b=>b.disc),sum(l,b=>b.type==='IP'?b.gross-b.disc:billNet(b))]});
    return{html:`<p class="mut">Billed revenue (after discounts and returns) on bills raised in the period. IP revenue is counted when the final bill is raised.</p>${bars(rv)}<h3>By bill type</h3>`+table(['Bill type','#Bills','#Gross','#Discount','#Net'],bt.map(r=>`<tr>${td(r[0])}${td(r[1],1)}${td(money(r[2]),1)}${td(money(r[3]),1)}${td(money(r[4]),1)}</tr>`),{cls:''}),csv:[['Department','Revenue'],...rv.map(r=>[r.l,r.v]),[],['Bill type','Bills','Gross','Discount','Net'],...bt]}}],
  census:['Census & MIS',()=>{const b=S.bills.filter(x=>x.status!=='Cancelled'&&inR(x.date));const cnt=k=>b.filter(x=>x.type===k).length;const adm=S.adms.filter(a=>inR(a.date));const dis=S.adms.filter(a=>a.dischargeDate&&a.status!=='Admitted'&&inR(a.dischargeDate));
    const alos=dis.length?r2(sum(dis,a=>ipDays(a))/dis.length):0;const opv=b.filter(x=>x.type==='OP');const beds=S.wards.reduce((n,w)=>n+w.beds.length,0);const days=Math.max(1,diffDays(UI.rf,UI.rt<today()?UI.rt:today())+1);
    let bedDays=0;for(let d=UI.rf;d<=UI.rt&&d<=today();d=addDays(d,1))bedDays+=S.adms.filter(a=>a.date<=d&&(!a.dischargeDate||a.dischargeDate>d)).length;
    const m=[['OP bills',cnt('OP')],['Emergency visits',cnt('ER')+S.adms.filter(a=>a.type==='Emergency'&&inR(a.date)).length],['Diagnostics bills',cnt('DX')],['Pharmacy counter bills',cnt('PH')],['Admissions',adm.length],['Insured admissions',adm.filter(a=>a.claim).length],['Discharges',dis.length],['Average length of stay (days)',alos],['Bed occupancy %',Math.min(100,r2(bedDays/(beds*days)*100))],['Average OP bill (₹)',opv.length?r2(sum(opv,x=>x.net)/opv.length):0],['Discount given (₹)',sum(b,x=>x.disc)]];
    return{html:`<div class="kpis">${m.map(([l,v])=>kpi(l,typeof v==='number'&&l.includes('₹')?m0(v):v)).join('')}</div><h3>OP visits by consultant</h3>${bars(S.doctors.map(d=>({l:d.name,v:opv.filter(x=>x.items.some(i=>i.doc===d.id)).length})),v=>v)}`,csv:[['Measure','Value'],...m]}}],
  discounts:['Discounts',()=>{const l=S.bills.filter(b=>b.disc>0&&inR(b.date));const ipd=S.adms.filter(a=>a.disc&&inR(a.disc.date||a.date));
    const rows=[...l.map(b=>[b.no,b.date,BT[b.type][1],pname(b.uhid)||b.walk?.name||'',b.gross,b.disc,b.discReason,b.user]),...ipd.map(a=>[a.no,a.disc.date||a.date,'IP discount',pname(a.uhid),ipCalc(a).gross,a.disc.amt,a.disc.reason,a.disc.by])];
    return{html:`<p class="mut">Total discount ${money(sum(rows,r=>r[5]))} on ${rows.length} bills.</p>`+table(['Ref','Date','Type','Patient','#Gross','#Discount','Reason','By'],rows.map(r=>`<tr>${td(r[0])}${td(fmtD(r[1]))}${td(r[2])}${td(esc(r[3]))}${td(money(r[4]),1)}${td(money(r[5]),1)}${td(esc(r[6]))}${td(esc(r[7]))}</tr>`)),csv:[['Ref','Date','Type','Patient','Gross','Discount','Reason','By'],...rows]}}],
  refunds:['Refunds & cancellations',()=>{const rf=S.refunds.filter(r=>inR(r.date));const cb=S.bills.filter(b=>b.status==='Cancelled'&&b.cancel&&inR(b.cancel.t.slice(0,10)));
    return{html:`<h3>Refunds</h3>`+table(['Refund','Date','Patient','Against','Reason','Mode','Approved by','#Amount'],rf.map(r=>`<tr>${td(r.no)}${td(fmtD(r.date))}${td(esc(pname(r.uhid)))}${td(r.billNo||r.admNo||'')}${td(esc(r.reason))}${td(r.mode)}${td(esc(r.approvedBy))}${td(money(r.amount),1)}</tr>`))+`<h3>Cancelled bills</h3>`+table(['Bill','Bill date','Patient','#Net','Reason','By'],cb.map(b=>`<tr>${td(b.no)}${td(fmtD(b.date))}${td(esc(pname(b.uhid)))}${td(money(b.net),1)}${td(esc(b.cancel.reason))}${td(esc(b.cancel.by))}</tr>`)),
      csv:[['Refund','Date','Patient','Against','Reason','Mode','Approved by','Amount'],...rf.map(r=>[r.no,r.date,pname(r.uhid),r.billNo||r.admNo||'',r.reason,r.mode,r.approvedBy,r.amount]),[],['Cancelled bill','Date','Patient','Net','Reason','By'],...cb.map(b=>[b.no,b.date,pname(b.uhid),b.net,b.cancel.reason,b.cancel.by])]}}],
  dues:['Outstanding & deposits',()=>{const due=S.bills.filter(b=>b.type!=='IP'&&billDue(b)>0.009);const ip=activeAdms().map(a=>({a,c:ipCalc(a)}));
    return{html:`<h3>Unpaid OP, ER, diagnostics and pharmacy bills</h3>`+table(['Bill','Date','Patient','#Net','#Paid','#Due','#Age'],due.map(b=>`<tr>${td(`<button type="button" class="ghost sm" data-act="view-bill" data-no="${b.no}">${b.no}</button>`)}${td(fmtD(b.date))}${td(esc(pname(b.uhid)))}${td(money(billNet(b)),1)}${td(money(billPaid(b)),1)}${td(money(billDue(b)),1)}${td(diffDays(b.date,today())+' d',1)}</tr>`),{empty:'No unpaid bills.'})+
      `<h3>In-patient deposit coverage</h3>`+table(['Adm','Patient','#Patient share','#Advance','#Coverage','#Balance'],ip.map(({a,c})=>`<tr>${td(`<button type="button" class="ghost sm" data-act="open-adm" data-no="${a.no}">${a.no}</button>`)}${td(esc(pname(a.uhid)))}${td(money(c.patientShare),1)}${td(money(c.adv-c.ref),1)}${td(c.patientShare?Math.round((c.adv-c.ref)/c.patientShare*100)+'%':'–',1)}${td(money(c.balance),1)}</tr>`)),
      csv:[['Bill','Date','Patient','Net','Paid','Due'],...due.map(b=>[b.no,b.date,pname(b.uhid),billNet(b),billPaid(b),billDue(b)]),[],['Adm','Patient','Patient share','Advance','Balance'],...ip.map(({a,c})=>[a.no,pname(a.uhid),c.patientShare,r2(c.adv-c.ref),c.balance])]}}],
  corp:['Corporate receivables',()=>{const inv=S.corpInv.slice().reverse();const ub=S.corps.map(c=>[c.name,unbilled(c.code).length,sum(unbilled(c.code),b=>b.credit.amt),sum(S.corpInv.filter(i=>i.corp===c.code),invBal)]);
    return{html:`<h3>By corporate</h3>`+table(['Corporate','#Bills not invoiced','#Not invoiced','#Invoiced, unpaid'],ub.map(r=>`<tr>${td(esc(r[0]))}${td(r[1],1)}${td(money(r[2]),1)}${td(money(r[3]),1)}</tr>`),{cls:''})+`<h3>Invoices</h3>`+table(['Invoice','Corporate','Date','Due','#Amount','#Received','#Balance','Status'],inv.map(i=>`<tr>${td(i.no)}${td(esc(corpOf(i.corp)?.name))}${td(fmtD(i.date))}${td(fmtD(invDue(i)))}${td(money(i.total),1)}${td(money(invRecd(i)),1)}${td(money(invBal(i)),1)}${td(tag(invState(i)))}</tr>`)),
      csv:[['Corporate','Bills not invoiced','Not invoiced','Invoiced unpaid'],...ub,[],['Invoice','Corporate','Date','Due','Amount','Received','Balance','Status'],...inv.map(i=>[i.no,corpOf(i.corp)?.name,i.date,invDue(i),i.total,invRecd(i),invBal(i),invState(i)])]}}],
  tpa:['TPA & scheme receivables',()=>{const l=S.claims.filter(c=>!['Rejected'].includes(c.status));
    const rows=l.map(c=>[c.no,pname(c.uhid),c.insurer,c.tpa,c.status,c.approved,c.finalApproved??'',c.settled?.amt??'',c.settled?.tds??'',c.settled?.disallow??'',claimAge(c)]);
    return{html:table(['Claim','Patient','Insurer','TPA','Status','#Approved','#Final','#Received','#TDS','#Disallowed','#Age (d)'],rows.map(r=>`<tr>${r.map((v,i)=>td(i>=5&&i<=9&&v!==''?money(v):esc(v),i>=5)).join('')}</tr>`)),csv:[['Claim','Patient','Insurer','TPA','Status','Approved','Final approved','Received','TDS','Disallowed','Age days'],...rows]}}],
  tat:['Discharge turnaround',()=>{const l=S.adms.filter(a=>a.clrT&&inR(a.clrT.slice(0,10))).map(a=>({a,t:tatOf(a)})).filter(x=>x.t);const run=activeAdms().filter(a=>a.status!=='Admitted').map(a=>({a,t:tatOf(a)})).filter(x=>x.t);
    const avg=l.length?Math.round(l.reduce((s,x)=>s+x.t.total,0)/l.length):null;const ok=l.filter(x=>x.t.total<=x.t.target).length;
    const rows=l.map(({a,t})=>[a.no,pname(a.uhid),a.claim?'Insurance / scheme':a.corp?'Corporate':'Self pay',a.dischargeDate+' '+a.disT,t.toBill,t.toClear,t.total,t.target,t.total<=t.target?'Within target':'Over target']);
    return{html:`<div class="kpis">${kpi('Discharges cleared',l.length)}${kpi('Average turnaround',fmtMin(avg),'initiation to billing clearance',1)}${kpi('Within target',l.length?Math.round(ok/l.length*100)+'%':'–',`targets: self pay ${fmtMin(S.cfg.tatSelf)}, insured ${fmtMin(S.cfg.tatIns)}`)}${kpi('In progress now',run.length,run.length?'longest '+fmtMin(Math.max(...run.map(x=>x.t.total))):'')}</div>`+
      table(['Adm','Patient','Payer','Initiated','#To final bill','#Bill to clearance','#Total','#Target','Status'],rows.map(r=>`<tr>${td(r[0])}${td(esc(r[1]))}${td(r[2])}${td(fmtD(r[3].slice(0,10))+' '+r[3].slice(11))}${td(fmtMin(r[4]),1)}${td(fmtMin(r[5]),1)}${td(fmtMin(r[6]),1)}${td(fmtMin(r[7]),1)}${td(tag(r[8]))}</tr>`),{empty:'No discharges cleared in this period.'})+
      (run.length?`<h3>In progress</h3>`+table(['Adm','Patient','Stage','#Running','Pending departments'],run.map(({a,t})=>`<tr>${td(`<button type="button" class="ghost sm" data-act="open-adm" data-no="${a.no}">${a.no}</button>`)}${td(esc(pname(a.uhid)))}${td(tag(a.status))}${td(fmtMin(t.total),1)}${td(esc(pendingDepts(a).join(', ')||'None'))}</tr>`)):''),
      csv:[['Adm','Patient','Payer','Initiated','Minutes to final bill','Minutes bill to clearance','Total minutes','Target minutes','Status'],...rows]}}],
  stock:['Pharmacy stock & expiry',()=>{const t=today();const st=d=>d.exp<t?'Expired':diffDays(t,d.exp)<=90?'Near expiry':d.stock<=d.min?'Reorder':'OK';const l=S.drugs.slice().sort((a,b)=>a.exp<b.exp?-1:1);
    return{html:`<div class="kpis">${kpi('Expired batches',l.filter(d=>st(d)==='Expired').length,'',1)}${kpi('Expiring within 90 days',l.filter(d=>st(d)==='Near expiry').length)}${kpi('At or below reorder level',l.filter(d=>d.stock<=d.min).length)}${kpi('Stock value at MRP',m0(sum(l,d=>d.stock*d.mrp)))}</div>`+table(['Code','Medicine','Batch','Expiry','#Stock','#Reorder at','#MRP','Status'],l.map(d=>`<tr>${td(d.code)}${td(esc(d.name))}${td(esc(d.batch))}${td(fmtD(d.exp))}${td(d.stock,1)}${td(d.min,1)}${td(money(d.mrp),1)}${td(tag(st(d)))}</tr>`)),csv:[['Code','Medicine','Batch','Expiry','Stock','Reorder','MRP','Status'],...l.map(d=>[d.code,d.name,d.batch,d.exp,d.stock,d.min,d.mrp,st(d)])]}}]};
const repV=()=>{if(!UI.rf){UI.rt=today();UI.rf=addDays(today(),-6)}const [title,fn]=REPORTS[UI.rep];const r=fn();UI.csv=r.csv;
  return`<div class="head"><div><h1>Reports &amp; MIS</h1><p class="mut">Daily billing, collection and MIS reports for the Accounts department and management.</p></div><div class="acts"><button type="button" data-act="xlsx">Download Excel workbook</button></div></div>
  <div class="seg scroll">${Object.entries(REPORTS).map(([k,[l]])=>`<button type="button" data-act="rep" data-r="${k}" class="${UI.rep===k?'on':''}">${l}</button>`).join('')}</div>
  <section class="panel"><div class="row2">${field('From',`<input type="date" data-ch="rd" data-f="rf" value="${UI.rf}">`)}${field('To',`<input type="date" data-ch="rd" data-f="rt" value="${UI.rt}">`)}<div class="f"><span>&nbsp;</span><div class="btnrow" style="margin:0"><button type="button" class="ghost" data-act="rq" data-d="0">Today</button><button type="button" class="ghost" data-act="rq" data-d="6">7 days</button><button type="button" class="ghost" data-act="rq" data-d="29">30 days</button></div></div></div>
  <div class="ph"><h2>${title} · ${fmtD(UI.rf)} to ${fmtD(UI.rt)}</h2><div class="btnrow" style="margin:0"><button type="button" class="ghost sm" data-act="save-csv">Download CSV</button><button type="button" class="ghost sm" data-act="copy-csv">Copy as CSV</button></div></div>${r.html}</section>`};

/* ================= masters ================= */
const tariffList=()=>{const q=(UI.q.tariff||'').toLowerCase();const c=UI.q.tcat||'';const ed=sup();
  return table(['Code','Service','Department','#Base rate (₹)','Ward-linked','Non-payable'],S.tariff.filter(t=>(!c||t.cat===c)&&(!q||t.name.toLowerCase().includes(q)||t.code.toLowerCase().includes(q))).map(t=>`<tr>${td(t.code)}${td(esc(t.name))}${td(t.cat)}<td class="n"><input type="number" min="0" step="1" value="${t.rate}" data-ch="trate" data-c="${t.code}" ${ed?'':'disabled'} aria-label="Rate for ${esc(t.name)}"></td>${td(t.var?'Yes':'')}${td(t.np?'Yes':'')}</tr>`))};
const MST={tariff:['Tariff',()=>`<p class="mut">${sup()?'Edit a rate and it saves immediately (logged in the audit trail).':'Rates are read-only for your role. '+supNote}</p><div class="row2">${field('Search',`<input data-in="list" data-l="tariff" value="${esc(UI.q.tariff||'')}" placeholder="Name or code">`)}${field('Department',`<select data-ch="tcat"><option value="">All</option>${CATS.filter(c=>!['Room','Pharmacy'].includes(c)).map(c=>opt(c,c,UI.q.tcat)).join('')}</select>`)}</div><div id="list-tariff">${tariffList()}</div>
  <form data-form="tariffAdd"><h3>Add a service</h3><div class="row2">${field('Code',`<input name="code" required maxlength="8">`)}${field('Service name',`<input name="name" required>`)}${field('Department',`<select name="cat">${CATS.filter(c=>!['Room','Pharmacy'].includes(c)).map(c=>opt(c,c)).join('')}</select>`)}${field('Base rate (₹)',`<input name="rate" type="number" min="0" required>`)}</div><label class="cb"><input type="checkbox" name="var"> Rate varies by ward class</label><label class="cb"><input type="checkbox" name="np"> Non-payable by insurance</label><button ${sup()?'':'disabled'}>Add service</button></form>`],
  doctors:['Consultants',()=>table(['ID','Name','Department','#OP fee (₹)'],S.doctors.map(d=>`<tr>${td(d.id)}${td(esc(d.name))}${td(esc(d.dept))}<td class="n"><input type="number" min="0" value="${d.fee}" data-ch="dfee" data-c="${d.id}" ${sup()?'':'disabled'} aria-label="Fee"></td></tr>`))+`<form data-form="docAdd"><h3>Add a consultant</h3><div class="row2">${field('Name',`<input name="name" required placeholder="Dr. …">`)}${field('Department',`<input name="dept" required>`)}${field('OP fee (₹)',`<input name="fee" type="number" min="0" required>`)}</div><button ${sup()?'':'disabled'}>Add consultant</button></form>`],
  wards:['Wards & beds',()=>`<p class="mut">Ward-linked services are multiplied by the class factor (Settings). Bed, nursing and duty-doctor charges post per day.</p>`+table(['Ward','Class','Beds','#Bed / day','#Nursing / day','#Duty doctor / day'],S.wards.map(w=>`<tr>${td(esc(w.name))}${td(w.cls+' (×'+S.cfg.factors[w.cls]+')')}${td(w.beds.length)}${['bed','nur','rmo'].map(f=>`<td class="n"><input type="number" min="0" value="${w[f]}" data-ch="wrate" data-c="${w.code}" data-f="${f}" ${sup()?'':'disabled'} aria-label="${f}"></td>`).join('')}</tr>`))],
  stock:['Pharmacy stock',()=>`<p class="mut">GST rates and HSN codes are set per item. Check them against the current GST notification before use${sup()?'':' – '+supNote}.</p>`+table(['Code','Medicine','Batch','Expiry','#Stock','#MRP','HSN','GST'],S.drugs.map(d=>`<tr>${td(d.code)}${td(esc(d.name)+(d.np?' <span class="tag">Non-payable</span>':''))}${td(esc(d.batch))}${td(`<span class="${d.exp<today()?'tag t-expired':''}">${fmtD(d.exp)}</span>`)}${td(d.stock,1)}${td(money(d.mrp),1)}<td><input value="${esc(d.hsn||'')}" data-ch="dhsn" data-c="${d.code}" maxlength="8" ${sup()?'':'disabled'} aria-label="HSN"></td><td><select data-ch="dgst" data-c="${d.code}" ${sup()?'':'disabled'} aria-label="GST">${[0,5,12,18].map(g=>opt(g,g+'%',d.gst)).join('')}</select></td></tr>`))+`<form data-form="grn"><h3>Receive stock (GRN)</h3><p class="mut">Receiving a new batch replaces the batch number, expiry and MRP shown for sale.</p><div class="row2">${field('Medicine',`<select name="code">${S.drugs.map(d=>opt(d.code,d.name)).join('')}</select>`)}${field('Quantity',`<input name="qty" type="number" min="1" required>`)}${field('Batch',`<input name="batch" required>`)}${field('Expiry',`<input name="exp" type="date" required>`)}${field('MRP per unit (₹)',`<input name="mrp" type="number" min="0" step="0.01" required>`)}</div><button>Save GRN</button></form>`],
  corps:['Corporates',()=>`<p class="mut">Agreed discount applies to every credit bill. Credit days set the invoice due date.</p>`+table(['Code','Corporate','Contact','#Discount %','#Credit days'],S.corps.map(c=>`<tr>${td(c.code)}${td(esc(c.name))}${td(esc(c.contact||''))}<td class="n"><input type="number" min="0" max="50" value="${c.disc}" data-ch="cdisc" data-c="${c.code}" data-f="disc" ${sup()?'':'disabled'} aria-label="Discount"></td><td class="n"><input type="number" min="0" value="${c.days}" data-ch="cdisc" data-c="${c.code}" data-f="days" ${sup()?'':'disabled'} aria-label="Credit days"></td></tr>`))+`<form data-form="corpAdd"><h3>Add a corporate</h3><div class="row2">${field('Name',`<input name="name" required>`)}${field('Contact',`<input name="contact">`)}${field('Discount %',`<input name="disc" type="number" min="0" max="50" value="0">`)}${field('Credit days',`<input name="days" type="number" min="0" value="30">`)}</div><button ${sup()?'':'disabled'}>Add corporate</button></form>`],
  pkgs:['Scheme packages',()=>`<p class="mut">Sample package rates for practice. Replace them with the hospital's empanelled CMCHIS / PM-JAY package list.</p>`+table(['Code','Package','#Days','#Rate (₹)'],S.pkgs.map(k=>`<tr>${td(k.code)}${td(esc(k.name))}${td(k.days,1)}<td class="n"><input type="number" min="0" value="${k.rate}" data-ch="prate" data-c="${k.code}" ${sup()?'':'disabled'} aria-label="Rate"></td></tr>`))+`<form data-form="pkgAdd"><h3>Add a package</h3><div class="row2">${field('Code',`<input name="code" required maxlength="8">`)}${field('Package name',`<input name="name" required>`)}${field('Days',`<input name="days" type="number" min="0" value="3">`)}${field('Rate (₹)',`<input name="rate" type="number" min="0" required>`)}</div><button ${sup()?'':'disabled'}>Add package</button></form>`],
  payers:['Insurers & TPAs',()=>`<div class="g2"><div><h3>Government schemes</h3><ul>${S.schemes.map(i=>`<li>${esc(i)}</li>`).join('')}</ul></div><div><h3>Insurance companies</h3><ul>${S.insurers.map(i=>`<li>${esc(i)}</li>`).join('')}</ul></div><div><h3>TPAs</h3><ul>${S.tpas.map(i=>`<li>${esc(i)}</li>`).join('')}</ul></div></div><form data-form="payerAdd"><div class="row2">${field('Type',`<select name="kind">${opt('insurers','Insurance company')}${opt('tpas','TPA')}${opt('schemes','Government scheme')}</select>`)}${field('Name',`<input name="name" required>`)}</div><button>Add</button></form>`],
  settings:['Settings & backup',()=>{const c=S.cfg;return`<form data-form="settings"><div class="row2">${field('Hospital name (prints on bills)',`<input name="hospital" value="${esc(c.hospital)}">`)}${field('Address',`<input name="address" value="${esc(c.address)}">`)}${field('GSTIN',`<input name="gstin" value="${esc(c.gstin)}">`)}${field('Phone',`<input name="phone" value="${esc(c.phone)}">`)}${field('Your desk name',`<input name="user" value="${esc(S.user.name)}">`)}</div>
  <div class="row2">${field('Free follow-up period (days)',`<input name="followupDays" type="number" min="0" value="${c.followupDays}">`)}${field('Discount limit without supervisor (%)',`<input name="discLimit" type="number" min="0" max="100" value="${c.discLimit}">`)}${field('Default room cap (% of SI per day)',`<input name="roomCap" type="number" min="0" step="0.5" value="${c.roomCap}">`)}${field('Default ICU cap (% of SI per day)',`<input name="icuCap" type="number" min="0" step="0.5" value="${c.icuCap}">`)}${field('Discharge target – self pay (minutes)',`<input name="tatSelf" type="number" min="10" value="${c.tatSelf}">`)}${field('Discharge target – insured (minutes)',`<input name="tatIns" type="number" min="10" value="${c.tatIns}">`)}</div>
  <div class="row2">${Object.keys(c.factors).map(k=>field(`Ward factor ${k}`,`<input name="f_${k}" type="number" min="0.5" step="0.05" value="${c.factors[k]}">`)).join('')}</div><button ${sup()?'':'disabled'}>Save settings</button>${sup()?'':`<p class="mut">${supNote}</p>`}</form>
  <h3>Backup</h3><p class="mut">Data lives in this browser only. Copy the backup and keep it somewhere safe; paste it back to restore on another device.</p><div class="btnrow"><button type="button" class="ghost" data-act="export">Copy backup</button><button type="button" class="warn" data-act="reset">Reset to sample data</button></div>
  <form data-form="import">${field('Restore from backup',`<textarea name="json" placeholder="Paste backup text here"></textarea>`)}<button class="ghost">Restore</button></form>`}]};
const mstV=()=>`<div class="head"><div><h1>Masters</h1><p class="mut">Tariff, consultants, wards, pharmacy stock, payers and desk settings.</p></div></div>
  <div class="seg scroll">${Object.entries(MST).map(([k,[l]])=>`<button type="button" data-act="mst" data-m="${k}" class="${UI.mst===k?'on':''}">${l}</button>`).join('')}</div>
  <section class="panel">${MST[UI.mst][1]()}</section>`;

/* ================= audit ================= */
const auditTable=l=>table(['Time','User','Action','Reference','Detail'],l.map(a=>`<tr>${td(fmtD(a.t.slice(0,10))+' '+a.t.slice(11))}${td(esc(a.user)+'<br><small class="mut">'+esc(a.role)+'</small>')}${td(esc(a.action))}${td(esc(a.ref))}${td(esc(a.detail))}</tr>`));
const auditList=()=>{const q=(UI.q.audit||'').toLowerCase();const l=S.audit.filter(a=>!q||(a.action+a.ref+a.detail+a.user).toLowerCase().includes(q));return`<p class="mut">${l.length} entries${l.length>300?' · showing latest 300':''}</p>`+auditTable(l.slice(0,300))};
const auditV=()=>`<div class="head"><div><h1>Audit log</h1><p class="mut">Every bill, receipt, refund, discount, reversal, rate change and claim step, with user and role. Entries cannot be edited.</p></div></div>
  <section class="panel">${field('Search',`<input data-in="list" data-l="audit" value="${esc(UI.q.audit||'')}" placeholder="Action, number, user or detail">`)}<div id="list-audit">${auditList()}</div></section>`;
/* ================= corporate credit desk ================= */
const creditV=()=>{const inv=S.corpInv.slice().reverse();const open=inv.filter(i=>invBal(i)>0.009);const od=open.filter(i=>invState(i)==='Overdue');
  const ipc=activeAdms().filter(a=>a.corp);
  return`<div class="head"><div><h1>Corporate credit desk</h1><p class="mut">Employer-paid patients are billed on credit at the agreed discount. Bills are collected into a monthly invoice to each corporate, then payments are matched with TDS and any disallowed amount.</p></div></div>
  <div class="kpis">${kpi('Not yet invoiced',m0(sum(S.corps,c=>sum(unbilled(c.code),b=>b.credit.amt))),sum(S.corps,c=>unbilled(c.code).length)+' credit bills',1)}${kpi('Invoiced, unpaid',m0(sum(open,invBal)),open.length+' invoices')}${kpi('Overdue',m0(sum(od,invBal)),od.length+' past credit days')}${kpi('Corporate in-patients',ipc.length,m0(sum(ipc,a=>ipCalc(a).corp))+' running share')}</div>
  <section class="panel"><h2>Corporates</h2>${table(['Corporate','Terms','#Bills not invoiced','#Amount','#Unpaid invoices',''],S.corps.map(c=>{const u=unbilled(c.code);return`<tr>${td(esc(c.name)+'<br><small class="mut">'+esc(c.contact||'')+'</small>')}${td(c.disc+'% discount · '+c.days+' days')}${td(u.length,1)}${td(money(sum(u,b=>b.credit.amt)),1)}${td(money(sum(S.corpInv.filter(i=>i.corp===c.code),invBal)),1)}${td(`<button type="button" class="ghost sm" data-act="cinv-list" data-c="${c.code}" ${u.length?'':'disabled'}>Review &amp; invoice</button>`)}</tr>`}))}</section>
  <section class="panel"><h2>Invoices</h2>${table(['Invoice','Corporate','Date','Due','#Amount','#Balance','Status',''],inv.map(i=>`<tr>${td(i.no)}${td(esc(corpOf(i.corp)?.name))}${td(fmtD(i.date))}${td(fmtD(invDue(i)))}${td(money(i.total),1)}${td(money(invBal(i)),1)}${td(tag(invState(i)))}${td(`<button type="button" class="ghost sm" data-act="cinv" data-no="${i.no}">Open</button>`)}</tr>`),{empty:'No invoices raised yet.'})}</section>`};
const invDoc=i=>{const c=corpOf(i.corp);const bills=i.bills.map(billOf);
  return`<div class="doc">${docHead('Corporate credit invoice',i.no)}<div class="dmeta"><span>To: ${esc(c?.name)}</span><span>Attention: ${esc(c?.contact||'')}</span><span>Invoice date: ${fmtD(i.date)}</span><span>Due date: ${fmtD(invDue(i))} (${c?.days} days)</span></div>
  <div class="scroll"><table><thead><tr><th>#</th><th>Bill no</th><th>Date</th><th>Patient</th><th>Employee ID</th><th class="n">Bill net</th><th class="n">Credit amount</th></tr></thead><tbody>${bills.map((b,k)=>{const p=pat(b.uhid);return`<tr><td>${k+1}</td><td>${b.no}</td><td>${fmtD(b.date)}</td><td>${esc(p?.name)}${p?.rel&&p.rel!=='Self'?' ('+esc(p.rel)+')':''}</td><td>${esc(p?.empId||'')}</td><td class="n">${money(b.type==='IP'?b.gross-b.disc:billNet(b))}</td><td class="n">${money(b.credit.amt)}</td></tr>`}).join('')}</tbody></table></div>
  <div class="dtot">${tl('Invoice total',i.total,1)}${i.received.map(r=>tl(`Received ${fmtD(r.date)} · ${esc(r.utr)}`,-r.amt)+(r.tds?tl('TDS deducted',-r.tds):'')+(r.disallow?tl('Disallowed by corporate',-r.disallow):'')).join('')}${tl('Balance',invBal(i),1)}</div>
  <p class="words">${words(i.total)}</p><p class="foot">Computer-generated invoice · Prepared by ${esc(i.user)} · Status: ${invState(i)}</p></div>`};
const LISTS={patients:patientsList,tariff:tariffList,audit:auditList};
/* ================= modal, toast, copy ================= */
const dlg=()=>$('#dlg');
const openM=(title,html,wide)=>{const d=dlg();d.className=wide?'wide':'';d.innerHTML=`<div class="mh"><h2>${title}</h2><button type="button" class="x" data-act="close" aria-label="Close">✕</button></div><div class="mb">${html}</div>`;if(!d.open)d.showModal()};
const closeM=()=>{UI.mref=null;const d=dlg();if(d.open)d.close()};
const remodal=()=>{if(UI.mref){const sc=dlg().scrollTop;UI.mref();dlg().scrollTop=sc}};
let tt=0;const toast=(m,bad)=>{const t=$('#toast');t.textContent=m;t.className='on'+(bad?' bad':'');clearTimeout(tt);tt=setTimeout(()=>t.className='',bad?4200:2600);return false};
const copyText=s=>{const fb=()=>openM('Copy this text',`<textarea readonly style="min-height:300px">${esc(s)}</textarea><p class="mut">Select all and copy.</p>`);
  try{navigator.clipboard.writeText(s).then(()=>toast('Copied to clipboard'),fb)}catch(e){fb()}};
const csvText=rows=>rows.map(r=>r.map(v=>{v=v==null?'':String(v);return/[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(',')).join('\n');
/* ---- PDF bills (jsPDF + AutoTable, loaded on first use) ---- */
let DL=null;
/* inside Claude the downloads capability saves files; on any normal web host (e.g. GitHub Pages) the browser downloads them directly */
const nativeDL={save:async({filename,data})=>{const blob=data instanceof Blob?data:new Blob([data],{type:filename.endsWith('.pdf')?'application/pdf':filename.endsWith('.xlsx')?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);return{status:'saved'}}};
if(typeof window.claude?.use==='function'){try{window.claude.use('downloads').then(d=>{DL=d},()=>{})}catch(e){}}else DL=nativeDL;
const loadJs=src=>new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('Could not load the PDF library. Check the connection.'));document.head.appendChild(s)});
let pdfLib=null;const pdfReady=()=>pdfLib||(pdfLib=loadJs('https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js').then(()=>loadJs('https://cdn.jsdelivr.net/npm/jspdf-autotable@5.0.9/dist/jspdf.plugin.autotable.min.js')).catch(e=>{pdfLib=null;throw e}));
const cl_=s=>String(s??'').replace(/₹/g,'Rs. ').replace(/[−–—]/g,'-').replace(/→/g,'->').replace(/×/g,'x').replace(/·/g,'|').replace(/[^\x20-\x7E\n]/g,'');
const R=n=>(r2(n)<0?'-':'')+'Rs. '+Math.abs(r2(n)).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const pdfDoc=(title,no,meta,tables,totalRows,notes)=>{const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'pt',format:'a4'});const W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight();
  doc.setFont('helvetica','bold');doc.setFontSize(15);doc.setTextColor(11,31,75);doc.text(cl_(S.cfg.hospital),40,46);
  doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(70);doc.text([cl_(S.cfg.address),cl_('GSTIN '+S.cfg.gstin+'   Phone '+S.cfg.phone)],40,60);
  doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(224,17,95);doc.text(cl_(title),W-40,46,{align:'right'});doc.setFontSize(9);doc.setTextColor(30);doc.text(cl_(no),W-40,60,{align:'right'});
  doc.setDrawColor(11,31,75);doc.setLineWidth(1.4);doc.line(40,80,W-40,80);
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(20);let y=96;
  for(let i=0;i<meta.length;i+=2){const a=doc.splitTextToSize(cl_(meta[i]),W/2-52),b=meta[i+1]!=null?doc.splitTextToSize(cl_(meta[i+1]),W/2-52):[];doc.text(a,40,y);if(b.length)doc.text(b,W/2+8,y);y+=11*Math.max(a.length,b.length,1)+3}
  for(const t of tables){if(t.title){doc.setFont('helvetica','bold');doc.setFontSize(10);doc.setTextColor(11,31,75);doc.text(cl_(t.title),40,y+12);y+=16}
    const cs={};(t.num||[]).forEach(i=>cs[i]={halign:'right'});
    window.autoTable(doc,{startY:y+4,head:[t.head.map(cl_)],body:t.body.map(r=>r.map(cl_)),theme:'grid',styles:{fontSize:8,cellPadding:3.5,textColor:20,lineColor:[210,214,222]},headStyles:{fillColor:[11,31,75],textColor:255},columnStyles:cs,margin:{left:40,right:40}});
    y=doc.lastAutoTable.finalY+10}
  doc.setFontSize(9.5);for(const [l,v,b] of totalRows){doc.setFont('helvetica',b?'bold':'normal');const ln=doc.splitTextToSize(cl_(l),v?165:220);if(y+ln.length*12>H-50){doc.addPage();y=50}doc.setTextColor(20);doc.text(ln,W-260,y+10);if(v)doc.text(cl_(v),W-40,y+10,{align:'right'});y+=12*ln.length+3}
  doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(60);y+=8;
  for(const n of notes){const ln=doc.splitTextToSize(cl_(n),W-80);if(y+ln.length*11>H-40){doc.addPage();y=50}doc.text(ln,40,y+8);y+=ln.length*11+2}
  const pages=doc.getNumberOfPages();for(let i=1;i<=pages;i++){doc.setPage(i);doc.setFontSize(7.5);doc.setTextColor(120);doc.text(cl_(`Computer-generated document | ${no} | page ${i} of ${pages}`),W/2,H-22,{align:'center'})}
  return doc};
const PDF={
  bill:no=>{const b=billOf(no);if(b.type==='IP')return PDF.ip(b.admNo);const p=pat(b.uhid);const med=b.items.some(i=>i.med);
    const meta=[`Date: ${fmtD(b.date)} ${b.time}`,`Patient: ${p?`${p.name} (${p.uhid}) ${p.age}/${p.sex}`:(b.walk?.name||'Walk-in')+' (walk-in)'}`];if(p)meta.push('Payer: '+payerText(p));if(b.ref)meta.push((b.type==='DX'?'Referred by: ':b.type==='PH'?'Prescribed by: ':'Doctor: ')+b.ref);if(b.extra?.triage)meta.push('Triage: '+b.extra.triage+(b.extra.mlc?' | MLC case':''));
    const head=['#','Particulars',...(med?['Batch / exp','HSN','GST']:[]),'Qty','Rate','Amount'];const n=head.length;
    const body=b.items.map((i,k)=>[k+1,i.name+(retQ(b,k)?` (returned ${retQ(b,k)})`:''),...(med?[i.med?i.batch+' / '+expFmt(i.exp):'',i.hsn||'',i.gst!=null?i.gst+'%':'']:[]),i.qty,R(i.rate),R(i.amt)]);
    const tr=[['Gross amount',R(b.gross)]];if(b.disc)tr.push([`Discount (${b.discReason})`,R(-b.disc)]);tr.push(['Net amount',R(b.net),1]);if(b.returns.length)tr.push(['Less returns',R(-sum(b.returns,x=>x.amt))]);
    if(b.gst)tr.push([`GST included: CGST ${R(b.gst/2)} + SGST ${R(b.gst/2)}`,'']);if(b.credit){tr.push([`Billed to ${corpOf(b.credit.corp)?.name} (credit)`,R(-b.credit.amt)]);tr.push(['Payable by patient',R(billNet(b)-b.credit.amt),1])}
    tr.push(['Paid',R(billPaid(b))],['Balance due',R(billDue(b)),1]);
    const notes=[words(billNet(b)),...S.receipts.filter(r=>r.billNo===b.no&&!r.admNo).map(r=>`Receipt ${r.no} | ${fmtD(r.date)} ${r.time} | ${r.mode}${r.ref?' ('+r.ref+')':''} | ${R(r.amount)}`),...S.refunds.filter(r=>r.billNo===b.no&&!r.admNo).map(r=>`Refund ${r.no} | ${r.mode} | ${R(r.amount)} | ${r.reason}`)];
    if(b.status==='Cancelled')notes.push(`CANCELLED - ${b.cancel.reason} (by ${b.cancel.by}, ${b.cancel.t})`);notes.push(`Prepared by ${b.user} | Status: ${billState(b)}`);
    return[pdfDoc(BT[b.type][1],b.no,meta,[{head,body,num:[n-3,n-2,n-1]}],tr,notes),b.no]},
  ip:no=>{const a=admOf(no),c=ipCalc(a),p=pat(a.uhid),st=curStay(a),fb=a.finalBill&&billOf(a.finalBill),cl=c.claim,tp=c.tpa;
    const meta=[`Patient: ${p.name} (${p.uhid}) ${p.age}/${p.sex}`,`Admission: ${a.no} | ${fmtD(a.date)} ${a.time}`,`Ward / bed: ${wardOf(st.ward).name} ${st.bed}`,`Consultant: ${docOf(a.doctor)?.name||''}`,`Diagnosis: ${a.dx}`,`${a.dischargeDate?'Discharge: '+fmtD(a.dischargeDate):'As of: '+fmtD(today())} | ${c.days} day(s)`,`Payer: ${payerText(p)}${cl?' | claim '+cl.no:''}`];
    const sumT={title:'Summary by department',head:['Department','Amount'],body:CATS.filter(k=>c.byCat[k]).map(k=>[k,R(c.byCat[k])]),num:[1]};
    const det={title:'Itemised charges',head:['Date','Particulars','Dept','Qty','Rate','Amount'],body:c.lines.slice().sort((x,y)=>(x.date||'')<(y.date||'')?-1:1).map(l=>[fmtD(l.date),l.name+(l.np?' (non-payable)':''),l.cat,l.qty,R(l.rate),R(l.amt)]),num:[3,4,5]};
    const tr=[['Gross bill',R(c.gross)]];if(c.disc)tr.push([`Discount (${a.disc.reason})`,R(-c.disc)]);tr.push(['Net bill',R(c.net),1]);
    if(tp&&tp.scheme)tr.push([`Scheme package ${tp.pkg?.code}`,R(tp.eligible)],[`Payable by ${cl.insurer}`,R(-c.insurer),1],['Hospital write-off',R(-c.writeOff)]);
    else if(tp){tr.push(['Non-payable items',R(-tp.np)]);if(tp.roomExcess)tr.push(['Room rent above limit',R(-tp.roomExcess)]);if(tp.prop)tr.push([`Proportionate deduction (${Math.round(tp.ratio*100)}% eligible)`,R(-tp.prop)]);if(tp.copay)tr.push([`Co-pay ${cl.copay}%`,R(-tp.copay)]);tr.push(['Eligible claim',R(tp.eligible)],['Insurer payable',R(-c.insurer),1])}
    if(c.corp)tr.push([`Billed to ${corpOf(a.corp.code)?.name}`,R(-c.corp),1]);
    tr.push(['Patient share',R(c.patientShare),1],['Advances received',R(-c.adv)]);if(c.ref)tr.push(['Refunded',R(c.ref)]);tr.push([c.balance>=0?'Balance payable by patient':'Refundable to patient',R(Math.abs(c.balance)),1]);
    const notes=['Patient share: '+words(c.patientShare)];if(a.clearance)notes.push(`Billing clearance ${a.clearance} issued ${a.clrT}.`);notes.push(fb?`Prepared by ${fb.user}`:'Provisional - charges may change until discharge');
    return[pdfDoc(fb?'IP final bill':'Interim bill (provisional)',fb?fb.no:a.no,meta,[sumT,det],tr,notes),fb?fb.no:a.no+'-interim']},
  inv:no=>{const i=invOf(no),c=corpOf(i.corp);const body=i.bills.map(billOf).map((b,k)=>{const p=pat(b.uhid);return[k+1,b.no,fmtD(b.date),(p?.name||'')+(p?.rel&&p.rel!=='Self'?' ('+p.rel+')':''),p?.empId||'',R(b.credit.amt)]});
    const tr=[['Invoice total',R(i.total),1]];for(const r of i.received){tr.push([`Received ${fmtD(r.date)} ${r.utr}`,R(-r.amt)]);if(r.tds)tr.push(['TDS deducted',R(-r.tds)]);if(r.disallow)tr.push(['Disallowed',R(-r.disallow)])}tr.push(['Balance',R(invBal(i)),1]);
    return[pdfDoc('Corporate credit invoice',i.no,[`To: ${c?.name}`,`Attention: ${c?.contact||''}`,`Invoice date: ${fmtD(i.date)}`,`Due date: ${fmtD(invDue(i))} (${c?.days} days)`],[{head:['#','Bill no','Date','Patient','Employee ID','Credit amount'],body,num:[5]}],tr,[words(i.total),`Prepared by ${i.user} | Status: ${invState(i)}`]),i.no]},
  shift:id=>{const sh=S.shifts.find(s=>s.id===id);const x=shiftExp(sh);
    const t1={title:'Collection by payment mode',head:['Mode','Received','Refunded','Net'],body:MODES.map(m=>[m,R(x.by[m].in),R(x.by[m].out),R(x.by[m].in-x.by[m].out)]),num:[1,2,3]};
    const t2={title:'Receipts',head:['Receipt','Time','Patient','Kind','Mode','Amount'],body:x.rc.map(r=>[r.no,r.time,pname(r.uhid)||'Walk-in',r.kind+(r.billNo?' '+r.billNo:r.admNo?' '+r.admNo:''),r.mode,R(r.amount)]),num:[5]};
    const tabs=[t1,t2];if(x.rf.length)tabs.push({title:'Refunds',head:['Refund','Time','Patient','Reason','Mode','Amount'],body:x.rf.map(r=>[r.no,r.time,pname(r.uhid),r.reason,r.mode,R(r.amount)]),num:[5]});
    if(sh.denoms)tabs.push({title:'Cash count',head:['Denomination','Count','Value'],body:DENOMS.filter(d=>num(sh.denoms[d])).map(d=>['Rs. '+d,num(sh.denoms[d]),R(d*num(sh.denoms[d]))]),num:[1,2]});
    const tr=[['Opening float',R(sh.float)],['Net collection',R(x.total),1],['Cash expected',R(x.cash)]];if(sh.status==='Closed')tr.push(['Cash counted',R(sh.counted)],['Variance',R(sh.variance),1]);
    return[pdfDoc('Cash report to Accounts',sh.id,[`Cashier: ${sh.user}`,`Date: ${fmtD(sh.date)}`,`Opened: ${sh.openT}${sh.closeT?' | closed '+sh.closeT:''}`,`Status: ${sh.status}`],tabs,tr,[sh.remarks?'Remarks: '+sh.remarks:'','Cashier signature: ____________________      Accounts: ____________________']),'cash-report-'+sh.id+'-'+sh.date]}};
const savePdf=async(k,no)=>{if(!DL)return toast('Saving files works when you are signed in to Claude. Use Copy bill text here instead.',1);
  try{toast('Preparing PDF…');await pdfReady();const [doc,name]=PDF[k](no);await DL.save({filename:name.replace(/[\/\s]+/g,'-')+'.pdf',data:doc.output('arraybuffer')});toast('PDF saved')}
  catch(e){if(e?.code==='declined')return;toast(e?.code==='unavailable'||e?.code==='not_granted'?'Downloads are not available in this view':'Could not make the PDF: '+(e?.message||e),1)}};
const saveCsv=async()=>{if(!DL)return toast('Saving files works when you are signed in to Claude. Use Copy as CSV instead.',1);
  try{await DL.save({filename:`${UI.rep}-${UI.rf}-to-${UI.rt}.csv`,data:csvText(UI.csv||[])});toast('CSV saved')}catch(e){if(e?.code!=='declined')toast('Could not save: '+(e?.message||e?.code),1)}};
/* ---- Excel export: writes live data into excel/template.xlsx (values only; every total stays an Excel formula) ---- */
let zipLib=null;const zipReady=()=>zipLib||(zipLib=loadJs('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js').catch(e=>{zipLib=null;throw e}));
const XNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main',RNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const XL_CAP={coll:2000,bills:2000,claims:200};
const xlDate=s=>{if(!s)return null;const[y,m,d]=String(s).slice(0,10).split('-').map(Number);return(Date.UTC(y,m-1,d)-Date.UTC(1899,11,30))/864e5};
const colNum=c=>[...c].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
const XL_DEPT={OP:'OPD',ER:'Emergency',DX:'Diagnostics',PH:'Pharmacy',IP:'In-patient'};
const xlPayer=b=>{if(b.type!=='IP')return b.credit?'Corporate':'Self pay';const a=admOf(b.admNo);const c=a&&a.claim&&claimOf(a.claim);return c?(c.kind==='Scheme'?'Government scheme':'Insurance / TPA'):a&&a.corp?'Corporate':'Self pay'};
const xlRows=()=>{
  const who=(u,b)=>pname(u)||b?.walk?.name||'Walk-in';
  const dept=x=>x.admNo?'In-patient':XL_DEPT[billOf(x.billNo)?.type]||'OPD';
  const key=x=>x.date+' '+x.time+' '+x.no;
  const coll=[...S.receipts.map(r=>({...r})),...S.refunds.map(r=>({...r,kind:'Refund'}))].sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0)
    .map(r=>[xlDate(r.date),r.time,r.no,r.uhid||'',who(r.uhid,billOf(r.billNo)),dept(r),r.kind,r.mode,r.ref||'',r2(r.amount),undefined,r.user,r.admNo||r.billNo||'']);
  const bills=S.bills.slice().sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0)
    .map(b=>[xlDate(b.date),b.time,b.no,b.uhid||'',who(b.uhid,b),XL_DEPT[b.type],xlPayer(b),r2(b.gross),r2(b.disc),r2(sum(b.returns,x=>x.amt)),undefined,b.status==='Cancelled'?'Cancelled':'Active',b.user]);
  const claims=S.claims.map(c=>{const a=admOf(c.admNo);const st=c.settled;
    return[c.no,pname(c.uhid),c.uhid,c.insurer,c.tpa,xlDate(a?.date),a&&a.status!=='Admitted'?xlDate(a.dischargeDate):null,xlDate(c.sent),c.claimed!=null?r2(c.claimed):null,c.finalApproved!=null?r2(c.finalApproved):null,c.status,st?xlDate(st.date):null,st?r2(st.amt):null,st?r2(st.tds):null,st?r2(st.disallow):null,undefined,undefined,undefined,
      `${c.kind==='Scheme'?'Package '+c.pkg+'; ':''}requested ${r2(c.requested)}; approved ${r2(c.approved)}${st&&st.utr?'; '+st.utr:''}`]});
  return{coll,bills,claims}};
const sheetWriter=doc=>{const sd=doc.getElementsByTagNameNS(XNS,'sheetData')[0];const rows=new Map();for(const r of [...sd.getElementsByTagNameNS(XNS,'row')])rows.set(+r.getAttribute('r'),r);
  const getRow=n=>{let r=rows.get(n);if(r)return r;r=doc.createElementNS(XNS,'row');r.setAttribute('r',String(n));let next=null,nk=Infinity;for(const[k,el]of rows)if(k>n&&k<nk){nk=k;next=el}sd.insertBefore(r,next);rows.set(n,r);return r};
  return(ref,v)=>{const m=/^([A-Z]+)(\d+)$/.exec(ref);const row=getRow(+m[2]);let c=null,next=null;
    for(const x of [...row.getElementsByTagNameNS(XNS,'c')]){const cr=x.getAttribute('r');if(cr===ref){c=x;break}if(!next&&colNum(cr.replace(/\d+/,''))>colNum(m[1]))next=x}
    if(!c){c=doc.createElementNS(XNS,'c');c.setAttribute('r',ref);row.insertBefore(c,next)}
    if(c.getElementsByTagNameNS(XNS,'f').length)throw new Error('Template cell '+ref+' holds a formula; export stopped.');
    while(c.firstChild)c.removeChild(c.firstChild);c.removeAttribute('t');
    if(v==null||v==='')return;
    if(typeof v==='number'){if(!isFinite(v))throw new Error('Invalid number for '+ref);const e=doc.createElementNS(XNS,'v');e.textContent=String(v);c.appendChild(e)}
    else{c.setAttribute('t','inlineStr');const is=doc.createElementNS(XNS,'is'),t=doc.createElementNS(XNS,'t');t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');t.textContent=String(v);is.appendChild(t);c.appendChild(is)}}};
const COLS='ABCDEFGHIJKLMNOPQRS';
const buildXlsx=async()=>{
  const d=xlRows();
  if(d.coll.length>XL_CAP.coll||d.bills.length>XL_CAP.bills||d.claims.length>XL_CAP.claims)throw new Error(`Too much data for one workbook (limits: ${XL_CAP.coll} receipts and refunds, ${XL_CAP.bills} bills, ${XL_CAP.claims} claims). Nothing was exported, so no rows are missing.`);
  await zipReady();let tpl=null;
  try{const res=await fetch('excel/template.xlsx');if(res.ok)tpl=await res.arrayBuffer()}catch(e){}
  if(!tpl){const res=await fetch('excel/template.b64.txt');if(!res.ok)throw new Error('Could not load the workbook template');tpl=Uint8Array.from(atob((await res.text()).trim()),ch=>ch.charCodeAt(0)).buffer}
  const zip=await window.JSZip.loadAsync(tpl);const P=new DOMParser();
  const wd=P.parseFromString(await zip.file('xl/workbook.xml').async('string'),'application/xml');const rd=P.parseFromString(await zip.file('xl/_rels/workbook.xml.rels').async('string'),'application/xml');
  const rel={};for(const r of [...rd.getElementsByTagName('Relationship')])rel[r.getAttribute('Id')]=r.getAttribute('Target');
  const path={};for(const s of [...wd.getElementsByTagNameNS(XNS,'sheet')]){const t=rel[s.getAttributeNS(RNS,'id')];path[s.getAttribute('name')]=t.startsWith('/')?t.slice(1):'xl/'+t}
  const edit=async(name,fn)=>{const p=path[name];if(!p)throw new Error('Template is missing the sheet '+name);const doc=P.parseFromString(await zip.file(p).async('string'),'application/xml');fn(sheetWriter(doc));zip.file(p,new XMLSerializer().serializeToString(doc))};
  const grid=(put,rows,first)=>rows.forEach((row,i)=>row.forEach((v,j)=>{if(v!==undefined)put(COLS[j]+(first+i),v)}));
  await edit('Daily Collection',put=>grid(put,d.coll,5));
  await edit('Bill Register',put=>grid(put,d.bills,5));
  await edit('TPA Claims Tracker',put=>grid(put,d.claims,7));
  const t=today();const sh=S.shifts.filter(s=>s.date===t);
  await edit('Day-End Reconciliation',put=>{put('B4',xlDate(t));put('B5',r2(sum(sh,s=>s.float)));put('B6',[...new Set(sh.map(s=>s.user))].join(', '));
    if(sh.length&&sh.every(s=>s.status==='Closed'&&s.denoms))DENOMS.forEach((dn,i)=>put('B'+(18+i),sum(sh,s=>num(s.denoms[dn]))));
    put('B29',sh.map(s=>s.remarks).filter(Boolean).join(' | '))});
  await edit('MIS Summary',put=>put('B4',xlDate(t.slice(0,8)+'01')));
  await edit('Read me',put=>put('B19',`${fmtD(t)} ${nowT()} by ${S.user.name} – ${d.coll.length} receipts and refunds, ${d.bills.length} bills, ${d.claims.length} claims`));
  return{buf:await zip.generateAsync({type:'arraybuffer',compression:'DEFLATE'}),d}};
const saveXlsx=async()=>{if(!DL)return toast('Saving files works when you are signed in to Claude, or on the GitHub site.',1);
  try{toast('Building the Excel workbook…');const {buf,d}=await buildXlsx();await DL.save({filename:`hospital-billing-workbook-${today()}.xlsx`,data:buf});log('Excel workbook exported','',`${d.coll.length} receipts/refunds, ${d.bills.length} bills, ${d.claims.length} claims`);save();toast('Excel workbook saved')}
  catch(e){if(e?.code==='declined')return;toast('Excel export stopped: '+(e?.message||e?.code||e),1)}};
const requireShift=()=>{if(curShift())return true;openM('Open a cash shift first',`<p>Money can only be received or refunded inside an open cash shift for ${esc(S.user.name)}.</p><form data-form="shiftOpen">${field('Opening float (₹)',`<input name="float" type="number" min="0" value="2000">`)}<button class="pri">Open shift</button></form>`);return false};
const needSup=()=>sup()||toast(supNote,1);
const commit=(m)=>{save();render();if(m)toast(m)};

/* ================= modals that open from many places ================= */
const showBill=no=>{const b=billOf(no);if(!b)return;
  const due=billDue(b),acts=[`<button type="button" data-act="pdf" data-k="bill" data-no="${b.no}">Download PDF</button>`,`<button type="button" class="ghost" data-act="copy-doc">Copy bill text</button>`];
  if(b.type==='IP'){acts.push(`<button type="button" class="ghost" data-act="open-adm" data-no="${b.admNo}">Open IP account</button>`)}
  else if(b.status!=='Cancelled'){
    if(due>0.009)acts.push(`<button type="button" data-act="due" data-no="${b.no}">Collect due ${money(due)}</button>`);
    if(b.type==='PH'&&b.items.some((i,k)=>i.qty>retQ(b,k)))acts.push(`<button type="button" class="ghost" data-act="ret" data-no="${b.no}">Medicine return</button>`);
    if(b.type==='ER'&&billPaid(b)<0.01&&b.uhid)acts.push(`<button type="button" class="ghost" data-act="er-ip" data-no="${b.no}">Admit &amp; move to IP</button>`);
    if(!b.credit?.inv)acts.push(`<button type="button" class="warn" data-act="cancel-bill" data-no="${b.no}">Cancel bill</button>`)}
  UI.mref=()=>showBill(no);openM(b.no,`<div class="btnrow">${acts.join('')}</div>${billDoc(b)}`,1)};
const showLedger=u=>{UI.mref=()=>showLedger(u);openM(esc(pname(u))+' – patient ledger',ledger(u),1)};
const showClaim=no=>{UI.mref=()=>showClaim(no);openM('Claim '+no,claimModal(claimOf(no)),1)};
const showAdmit=()=>{UI.mref=showAdmit;openM('New admission',admModal())};
const startAdmit=(o={})=>{const w=S.wards[0];const p=pat(o.uhid);UI.ad={uhid:'',ward:w.code,bed:w.beds.find(b=>!occupant(b))||'',doctor:S.doctors[0].id,type:'Planned',dx:'',payer:p?.payer||'Self',estimate:'',adv:'',mode:'Cash',ref:'',letter:'',limit:'',pkg:S.pkgs[0]?.code,...o};showAdmit()};
const showInv=no=>{const i=invOf(no);const bal=invBal(i);UI.mref=()=>showInv(no);
  openM(no,`<div class="btnrow"><button type="button" data-act="pdf" data-k="inv" data-no="${no}">Download PDF</button><button type="button" class="ghost" data-act="copy-doc">Copy invoice text</button></div>${bal>0.009?`<form data-form="cpay" data-no="${no}" class="panel"><h3 style="margin-top:0">Record payment from ${esc(corpOf(i.corp)?.name)}</h3><div class="row2">${field('Amount received (₹)',`<input name="amt" type="number" min="0" step="0.01" required>`)}${field('TDS deducted (₹)',`<input name="tds" type="number" min="0" step="0.01" value="0">`)}${field('Disallowed (₹)',`<input name="disallow" type="number" min="0" step="0.01" value="0">`)}${field('UTR / cheque reference',`<input name="utr" required>`)}</div><p class="mut">Balance ${money(bal)}. Received + TDS + disallowed cannot exceed it.</p><button class="pri">Save payment</button></form>`:''}${invDoc(i)}`,1)};

/* ================= click actions ================= */
const A={
  close:()=>closeM(),
  'pick-clear':({k})=>{setPick(k,'')},
  pick:({k,u})=>setPick(k,u),
  'new-patient':({k})=>{UI.regFor=k;UI.mref=null;openM('Register patient',regForm(k))},
  add:({t,c,m})=>{const d=draft(t);
    if(m){const x=drugOf(c);if(x.exp<today())return toast(`${x.name} batch ${x.batch} expired on ${fmtD(x.exp)} – it cannot be sold or issued`,1);if(x.stock<1)return toast('Out of stock',1);
      const ip=t==='PH'&&d.phMode==='IP';const ex=d.items.find(i=>i.code===c);if(ex){ex.qty++;ex.amt=r2(ex.qty*ex.rate)}else d.items.push(medLine(x,1,!ip))}
    else{const x=tarOf(c);const ex=d.items.find(i=>i.code===c);if(ex){ex.qty++;ex.amt=r2(ex.qty*ex.rate)}else d.items.push(svcLine(x,1))}
    render();const q=$('#q-'+t);if(q){q.value='';q.focus()}},
  rm:({t,i})=>{draft(t).items.splice(+i,1);render()},
  src:({t,s})=>{draft(t).src=s;render();$('#q-'+t)?.focus()},
  'ph-mode':({m})=>{const d=draft('PH');if(d.items.length&&d.phMode!==m){d.items=d.items.map(i=>{const x=drugOf(i.code);return{...medLine(x,i.qty,m==='OP')}})}d.phMode=m;render()},
  'add-pay':({t})=>{draft(t).pays.push({mode:'UPI',amount:'',ref:''});render()},
  'rm-pay':({t,i})=>{const d=draft(t);if(d.pays.length>1)d.pays.splice(+i,1);render()},
  'full-pay':({t})=>{const d=draft(t);const x=dTot(t);const other=sum(d.pays.slice(1),p=>num(p.amount));d.pays[0].amount=String(r2(Math.max(0,x.payable-other)));render()},
  'clear-draft':({t})=>{UI.draft[t]=newDraft(t);render()},
  gen:({t})=>{const d=draft(t);
    if(!d.uhid&&!(t==='PH'&&d.walk.trim()))return toast(t==='PH'?'Select a patient or type the walk-in customer name':'Select a patient first',1);
    if(!d.items.length)return toast('Add at least one item',1);
    if(d.items.some(i=>!(i.qty>=1)||!Number.isInteger(i.qty)))return toast('Quantities must be whole numbers of at least 1',1);
    for(const i of d.items.filter(i=>i.med)){const x=drugOf(i.code);if(x.exp<today())return toast(`${x.name} is expired – remove it`,1);if(i.qty>x.stock)return toast(`Only ${x.stock} in stock for ${x.name}`,1)}
    const x=dTot(t);const pct=x.cc?x.cc.disc:num(d.disc);
    if(!x.cc){if(num(d.disc)<0||num(d.disc)>100)return toast('Discount must be between 0 and 100%',1);
      if(pct>0&&!d.reason)return toast('Choose a reason for the discount',1);
      if(pct>S.cfg.discLimit&&!sup())return toast(`A discount above ${S.cfg.discLimit}% needs Billing Supervisor approval. Switch the role at the top.`,1)}
    const pays=d.pays.filter(p=>num(p.amount)>0);
    for(const p of pays){const e=modeCheck(p.mode,p.ref);if(e)return toast(e,1)}
    if(x.paid>x.payable+0.001)return toast(`Payment ${money(x.paid)} is more than the patient's amount ${money(x.payable)}`,1);
    if(x.paid<x.payable-0.001&&!d.uhid)return toast('Walk-in sales must be paid in full',1);
    if(pays.length&&!requireShift())return;
    const b=createBill({type:t,uhid:d.uhid,walk:d.uhid?null:{name:d.walk.trim(),phone:d.walkPh.trim()},items:d.items,disc:x.disc,discPct:pct,reason:x.cc?'Corporate agreement':pct?d.reason:'',ref:d.ref,extra:t==='ER'?{triage:d.triage,mlc:d.mlc}:null,pays,credit:x.cc?{corp:x.cc.code,amt:x.credit}:null});
    UI.draft[t]=newDraft(t);if(t==='PH')UI.draft.PH.phMode='OP';commit();showBill(b.no);toast(`Bill ${b.no} generated${x.credit?' – '+money(x.credit)+' on corporate credit':''}${x.paid<x.payable-0.001?' – balance '+money(x.payable-x.paid)+' due':''}`)},
  'ph-issue':()=>{const d=draft('PH');const a=admOf(d.admNo);if(!a)return toast('Select the in-patient account',1);if(!d.items.length)return toast('Add medicines to issue',1);
    for(const i of d.items){const x=drugOf(i.code);if(x.exp<today())return toast(`${x.name} is expired`,1);if(i.qty>x.stock)return toast(`Only ${x.stock} in stock for ${x.name}`,1)}
    const tot=sum(d.items,i=>i.amt);for(const i of d.items)issueMed(a,drugOf(i.code),i.qty);log('Pharmacy issue to IP',a.no,`${d.items.length} item(s), ${money(tot)}`);
    UI.draft.PH=newDraft('PH');UI.draft.PH.phMode='IP';UI.draft.PH.admNo=a.no;commit(`Issued ${money(tot)} to ${a.no}`)},
  'view-bill':({no})=>showBill(no),
  'copy-doc':()=>{const d=dlg().querySelector('.doc');if(d){d.querySelectorAll('details').forEach(x=>x.open=true);copyText(d.innerText)}},
  due:({no})=>{const b=billOf(no);UI.mref=null;openM('Collect due – '+no,`<p>Balance due ${money(billDue(b))} from ${esc(pname(b.uhid))}.</p><form data-form="due" data-no="${no}">${payFields(0,'Cash',billDue(b))}<button class="pri">Collect &amp; issue receipt</button></form>`)},
  'cancel-bill':({no})=>{if(!needSup())return;const b=billOf(no);UI.mref=null;openM('Cancel '+no,`<p>Cancelling reverses the bill${billPaid(b)>0?` and refunds ${money(billPaid(b))} in cash`:''}${b.items.some(i=>i.med)?' and returns medicines to stock':''}. This is recorded in the audit log.</p><form data-form="cancel" data-no="${no}">${field('Reason',`<input name="reason" required minlength="5">`)}<button class="warn">Cancel bill</button></form>`)},
  ret:({no})=>{const b=billOf(no);UI.mref=null;openM('Medicine return – '+no,`<form data-form="ret" data-no="${no}">${table(['Medicine','#Sold','#Returned','#Return now'],b.items.map((i,k)=>`<tr>${td(esc(i.name))}${td(i.qty,1)}${td(retQ(b,k),1)}<td class="n"><input type="number" name="q${k}" min="0" max="${i.qty-retQ(b,k)}" value="0" aria-label="Return quantity"></td></tr>`),{cls:''})}${field('Refund mode',`<select name="mode">${['Cash','UPI','Online'].map(m=>opt(m,m)).join('')}</select>`)}<button class="pri">Accept return</button></form>`)},
  'er-ip':({no})=>{closeM();startAdmit({uhid:billOf(no).uhid,fromEr:no,type:'Emergency',ward:'ICU',bed:wardOf('ICU').beds.find(b=>!occupant(b))||''})},
  ledger:({u})=>showLedger(u),
  'new-adm':()=>startAdmit(),
  'open-adm':({no})=>{closeM();UI.adm=no;UI.keepAdm=true;if(location.hash!=='#ip')location.hash='ip';else{UI.keepAdm=false;render();scrollTo(0,0)}},
  'adm-back':()=>{UI.adm=null;render()},
  pc:({no})=>{const a=admOf(no);const cat=UI.pc.cat||'Laboratory';UI.pc={cat,code:S.tariff.find(t=>t.cat===cat)?.code,qty:1,date:today(),src:'Ward'};UI.mref=()=>openM('Post charges – '+esc(pname(a.uhid)),pcModal(a));UI.mref()},
  'med-issue':({no})=>{UI.draft.PH={...newDraft('PH'),phMode:'IP',admNo:no};location.hash='ph'},
  adv:({no})=>{const a=admOf(no);if(a.claim&&claimOf(a.claim).kind==='Scheme')return toast('No advance is collected from scheme beneficiaries',1);const c=ipCalc(a);UI.mref=null;openM('Collect advance – '+esc(pname(a.uhid)),`<p class="mut">Patient share so far ${money(c.patientShare)} · advances ${money(c.adv-c.ref)}.</p><form data-form="adv" data-no="${no}">${payFields()}<button class="pri">Collect advance</button></form>`)},
  xfer:({no})=>{const a=admOf(no);UI.tr={ward:curStay(a).ward,bed:'',reason:''};const w=wardOf(UI.tr.ward);UI.tr.bed=w.beds.find(b=>!occupant(b))||'';UI.mref=()=>openM('Transfer bed',xferModal(a));UI.mref()},
  disc:({no})=>{const a=admOf(no);if(a.claim)return toast('Discounts are not given on insurance (cashless) accounts. Adjust through the insurer.',1);if(!needSup())return;const c=ipCalc(a);UI.mref=null;
    openM('IP discount',`<p class="mut">Running bill ${money(c.gross)}.${a.disc?` Current discount ${money(a.disc.amt)} (${esc(a.disc.reason)}) will be replaced.`:''}</p><form data-form="ipdisc" data-no="${no}"><div class="row2">${field('Discount amount (₹)',`<input name="amt" type="number" min="0" step="0.01" required>`)}${field('Reason',`<select name="reason">${DISC_REASONS.map(r=>opt(r,r)).join('')}</select>`)}</div>${field('Approval note',`<input name="note" placeholder="e.g. approved by Medical Superintendent">`)}<button class="pri">Apply discount</button></form>`)},
  interim:({no})=>{const a=admOf(no);UI.mref=()=>openM(a.status==='Admitted'?'Interim bill':'Draft final bill',`<div class="btnrow"><button type="button" data-act="pdf" data-k="ip" data-no="${a.no}">Download PDF</button><button type="button" class="ghost" data-act="copy-doc">Copy bill text</button></div>${ipDoc(a,'interim')}`,1);UI.mref()},
  'view-final':({no})=>{const a=admOf(no);showBill(a.finalBill)},
  'init-dis':({no})=>{const a=admOf(no);initDischarge(a);commit('Discharge initiated – room charges stop today. Post any late charges, then raise the final bill.')},
  dclr:({no,d})=>{const a=admOf(no);confirmDept(a,d);const n=pendingDepts(a).length;commit(n?`${d} cleared – ${n} department${n>1?'s':''} pending`:'All departments cleared – the final bill is unlocked')},
  'undo-dis':({no})=>{const a=admOf(no);a.status='Admitted';delete a.dischargeDate;delete a.disT;a.dc={};log('Discharge reverted',a.no,'');commit('Back to admitted')},
  final:({no})=>{const a=admOf(no);const cl=a.claim&&claimOf(a.claim);const pd=pendingDepts(a);if(pd.length)return toast('Waiting for department clearance: '+pd.join(', '),1);
    if(cl&&!['Final approved','Settled','Rejected'].includes(cl.status))return toast(`Record the insurer's final approval for ${cl.no} on the TPA desk first`,1);
    const b=finalBill(a);commit();showBill(b.no)},
  settle:({no})=>{const a=admOf(no);const c=ipCalc(a);UI.mref=null;
    if(c.balance>0.009)openM('Final settlement',`<p>Collect the patient's balance of <b>${money(c.balance)}</b>.</p><form data-form="settle" data-no="${no}">${payFields(0,'Cash',c.balance)}<button class="pri">Collect &amp; settle</button></form>`);
    else if(c.balance<-0.009){if(!needSup())return;openM('Refund excess advance',`<p>Advance exceeds the patient share. Refund <b>${money(-c.balance)}</b>.</p><form data-form="settle" data-no="${no}">${payFields(0,'Cash',-c.balance,['Cash','Cheque','Online'])}<button class="pri">Approve &amp; refund</button></form>`)}},
  'clear-ip':({no})=>{const a=admOf(no);const c=ipCalc(a);if(Math.abs(c.balance)>0.009)return toast('Settle the balance before clearance',1);clearIp(a);commit(`Billing clearance ${a.clearance} issued – patient can leave`)},
  'x-line':({no,id})=>{if(!needSup())return;const a=admOf(no);const l=a.charges.find(x=>x.id===id);UI.mref=null;openM('Reverse charge',`<p>${esc(l.name)} · ${money(l.amt)}</p><form data-form="xline" data-no="${no}" data-id="${id}">${field('Reason',`<input name="reason" required minlength="5" placeholder="e.g. posted twice, test not done">`)}<button class="warn">Reverse charge</button></form>`)},
  claim:({no})=>showClaim(no),
  rep:({r})=>{UI.rep=r;render()},
  rq:({d})=>{UI.rt=today();UI.rf=addDays(today(),-num(d));render()},
  'copy-csv':()=>copyText(csvText(UI.csv||[])),
  mst:({m})=>{UI.mst=m;render()},
  export:()=>copyText(JSON.stringify(S)),
  reset:()=>{UI.mref=null;openM('Reset to sample data',`<p>This replaces everything in this browser with fresh sample data. Copy a backup first if you want to keep your entries.</p><div class="btnrow"><button type="button" class="warn" data-act="reset-yes">Reset now</button><button type="button" class="ghost" data-act="close">Keep my data</button></div>`)},
  pdf:({k,no})=>savePdf(k,no),
  'save-csv':()=>saveCsv(),
  xlsx:()=>saveXlsx(),
  cinv:({no})=>showInv(no),
  'cinv-list':({c})=>{const co=corpOf(c);const u=unbilled(c);UI.mref=null;openM('Invoice '+esc(co.name),`<p>${u.length} credit bills, total <b>${money(sum(u,b=>b.credit.amt))}</b>. Raising the invoice locks these bills; due in ${co.days} days.</p>${table(['Bill','Date','Patient','#Credit'],u.map(b=>`<tr>${td(b.no)}${td(fmtD(b.date))}${td(esc(pname(b.uhid)))}${td(money(b.credit.amt),1)}</tr>`),{cls:''})}<div class="btnrow"><button type="button" class="pri" data-act="cinv-raise" data-c="${c}">Raise invoice</button></div>`)},
  'cinv-raise':({c})=>{const i=raiseInvoice(c);save();render();showInv(i.no);toast('Invoice '+i.no+' raised')},
  'reset-yes':()=>{demo();UI.draft={};UI.adm=null;closeM();commit('Sample data restored')}
};
const setPick=(k,u)=>{if(k==='ad'){UI.ad.uhid=u;const p=pat(u);if(p)UI.ad.payer=p.payer;remodal();return}draft(k).uhid=u;render()};

/* ================= input / change handlers ================= */
const I={
  pick:el=>{const k=el.dataset.k;const r=findPatients(el.value);$('#pkr-'+k).innerHTML=r.map(p=>`<button type="button" data-act="pick" data-k="${k}" data-u="${p.uhid}"><span>${esc(p.name)} <small>${p.uhid} · ${p.age}/${p.sex} · ${esc(p.phone)}</small></span><small>${esc(p.payer)}</small></button>`).join('')||(el.value.trim()?'<p class="mut">No match – register as a new patient.</p>':'')},
  search:el=>{$('#qr-'+el.dataset.t).innerHTML=searchRes(el.dataset.t)},
  qty:el=>{const d=draft(el.dataset.t);const i=d.items[+el.dataset.i];i.qty=Math.max(0,Math.floor(num(el.value)));i.amt=r2(i.qty*i.rate);refreshTotals(el.dataset.t)},
  disc:el=>{draft(el.dataset.t).disc=el.value;refreshTotals(el.dataset.t)},
  pay:el=>{const d=draft(el.dataset.t);const p=d.pays[+el.dataset.i];const f=el.dataset.f;p[f]=el.value;if(f==='mode'){render()}else refreshTotals(el.dataset.t)},
  dr:el=>{draft(el.dataset.t)[el.dataset.f]=el.value},
  list:el=>{UI.q[el.dataset.l]=el.value;$('#list-'+el.dataset.l).innerHTML=LISTS[el.dataset.l]()},
  bf:el=>{UI.bf[el.dataset.f]=el.value;$('#list-bills').innerHTML=billsList()},
  m:el=>{UI[el.dataset.o][el.dataset.f]=el.value},
  den:el=>{UI.den[el.dataset.v]=el.value;const sh=curShift();const x=shiftExp(sh);const c=r2(DENOMS.reduce((s,d)=>s+d*num(UI.den[d]),0));$('#den-c').textContent=money(c);$('#den-v').textContent=money(c-x.cash)}
};
const C={
  role:el=>{S.user.role=el.value;log('Role switched','',el.value);commit('Now working as '+el.value)},
  dr:el=>I.dr(el),
  pay:el=>I.pay(el),
  mlc:el=>{draft('ER').mlc=el.checked},
  credit:el=>{draft(el.dataset.t).credit=el.checked;render()},
  idtype:el=>{const f=el.closest('form');const r=ID_RULES[el.value]||ID_RULES.None;const i=f.querySelector('[name=idNo]');f.querySelector('[data-idlabel]').textContent=r.label;i.placeholder=r.ph;i.disabled=el.value==='None';i.required=el.value!=='None';if(el.value==='None')i.value=''},
  regpayer:el=>{const f=el.closest('form');f.querySelectorAll('[data-p]').forEach(x=>x.hidden=x.dataset.p!==el.value)},
  dgst:el=>{if(!needSup())return;const d=drugOf(el.dataset.c);const old=d.gst;d.gst=num(el.value);log('GST rate changed',d.code,`${d.name}: ${old}% → ${d.gst}%`);save();toast('GST updated')},
  dhsn:el=>{if(!needSup())return;const d=drugOf(el.dataset.c);const old=d.hsn;d.hsn=el.value.trim();log('HSN changed',d.code,`${d.name}: ${old} → ${d.hsn}`);save();toast('HSN updated')},
  cdisc:el=>{if(!needSup())return;const c=corpOf(el.dataset.c);const f=el.dataset.f;const old=c[f];c[f]=Math.max(0,num(el.value));log('Corporate terms changed',c.code,`${c.name} ${f}: ${old} → ${c[f]}`);save();toast('Corporate terms updated')},
  prate:el=>{if(!needSup())return;const k=pkgOf(el.dataset.c);const old=k.rate;k.rate=Math.max(0,num(el.value));log('Package rate changed',k.code,`${k.name}: ${money(old)} → ${money(k.rate)}`);save();toast('Package rate updated')},
  doc:el=>{const d=draft('OP');if(!d.uhid){el.value='';return toast('Select the patient first – follow-up visits are checked per patient',1)}const doc=docOf(el.value);if(doc){if(d.items.some(i=>i.doc===doc.id))return toast('Consultation already added',1);d.items.unshift(consultLine(doc,d.uhid));render()}},
  admsel:el=>{draft('PH').admNo=el.value;render()},
  m:el=>{UI[el.dataset.o][el.dataset.f]=el.value},
  mr:el=>{const o=UI[el.dataset.o];o[el.dataset.f]=el.value;
    if(el.dataset.o==='pc'&&el.dataset.f==='cat')o.code=S.tariff.find(t=>t.cat===el.value)?.code;
    if((el.dataset.o==='ad'||el.dataset.o==='tr')&&el.dataset.f==='ward')o.bed=wardOf(el.value).beds.find(b=>!occupant(b))||'';
    remodal()},
  bf:el=>I.bf(el),
  rd:el=>{UI[el.dataset.f]=el.value;if(UI.rf>UI.rt)[UI.rf,UI.rt]=[UI.rt,UI.rf];render()},
  tcat:el=>{UI.q.tcat=el.value;$('#list-tariff').innerHTML=tariffList()},
  trate:el=>{if(!needSup())return;const t=tarOf(el.dataset.c);const old=t.rate;t.rate=Math.max(0,num(el.value));log('Tariff changed',t.code,`${t.name}: ${money(old)} → ${money(t.rate)}`);save();toast('Rate updated')},
  dfee:el=>{if(!needSup())return;const d=docOf(el.dataset.c);const old=d.fee;d.fee=Math.max(0,num(el.value));log('Consultant fee changed',d.id,`${d.name}: ${money(old)} → ${money(d.fee)}`);save();toast('Fee updated')},
  wrate:el=>{if(!needSup())return;const w=wardOf(el.dataset.c);const f=el.dataset.f;const old=w[f];w[f]=Math.max(0,num(el.value));log('Ward rate changed',w.code,`${w.name} ${f}: ${money(old)} → ${money(w[f])}`);save();toast('Ward rate updated')}
};

/* ================= forms ================= */
const F={
  reg:(f,form)=>{const name=f.name.trim().replace(/\s+/g,' ');const phone=f.phone.replace(/\D/g,'').slice(-10);const age=num(f.age);
    if(name.length<2)return toast('Enter the full name',1);if(!(age>=0&&age<=120))return toast('Enter a valid age',1);if(phone.length!==10)return toast('Enter a 10-digit mobile number',1);
    const idr=ID_RULES[f.idType]||ID_RULES.None;const idNo=f.idType==='None'?'':idr.norm(f.idNo||'');
    if(f.idType!=='None'&&!idr.re.test(idNo))return toast(idr.err,1);
    const idDup=idNo&&S.patients.find(p=>p.idType===f.idType&&p.idNo===idNo);if(idDup)return toast(`This ${f.idType} is already registered to ${idDup.name} (${idDup.uhid}). Use the existing UHID.`,1);
    const dup=S.patients.find(p=>p.phone.replace(/\D/g,'').slice(-10)===phone&&p.name.toLowerCase()===name.toLowerCase());if(dup)return toast(`Already registered as ${dup.uhid}. Use the existing UHID.`,1);
    if(f.payer==='Insurance'&&(!f.insurer||!f.tpa||!f.policy.trim()||!(num(f.si)>0)))return toast('For insurance, fill the insurer, TPA, policy number and sum insured',1);
    if(f.payer==='Corporate'&&(!f.corp||!f.empId.trim()))return toast('For corporate patients, choose the corporate and enter the employee ID',1);
    if(f.payer==='Scheme'&&(!f.scheme||!f.schemeId.trim()))return toast('Choose the scheme and enter the beneficiary card number',1);
    if(f.payer==='Scheme'&&!f.verified)return toast('Verify the beneficiary card and identity before registering',1);
    if(f.fee){const e=modeCheck(f.mode,f.ref);if(e)return toast(e,1);if(!requireShift())return}
    const p={uhid:nextNo('UH'),name,age,sex:f.sex,phone:'+91 '+phone.slice(0,5)+' '+phone.slice(5),city:f.city.trim(),idType:f.idType,idNo,payer:f.payer,insurer:f.payer==='Insurance'?f.insurer:'',tpa:f.payer==='Insurance'?f.tpa:'',policy:f.payer==='Insurance'?f.policy.trim():'',si:f.payer==='Insurance'?num(f.si):0,copay:f.payer==='Insurance'?num(f.copay):0,regDate:today(),regT:nowT()};
    if(f.payer==='Corporate')Object.assign(p,{corp:f.corp,empId:f.empId.trim(),rel:f.rel});if(f.payer==='Scheme')Object.assign(p,{scheme:f.scheme,schemeId:f.schemeId.trim()});
    S.patients.push(p);log('Patient registered',p.uhid,name);
    if(f.fee)createBill({type:'OP',uhid:p.uhid,items:[svcLine(tarOf('REG01'))],pays:[{mode:f.mode,amount:'FULL',ref:f.ref}]});
    const ctx=form.dataset.ctx;if(ctx&&ctx!=='page'){closeM();if(ctx==='ad'){UI.ad.uhid=p.uhid;UI.ad.payer=p.payer;save();showAdmit();return toast('Registered '+p.uhid)}draft(ctx).uhid=p.uhid}
    commit(`Registered ${name} – UHID ${p.uhid}`)},
  adm:()=>{const o=UI.ad;const p=pat(o.uhid);
    if(!p)return toast('Select the patient',1);if(S.adms.some(a=>a.uhid===p.uhid&&a.status!=='Discharged'))return toast('This patient already has an open IP account',1);
    if(!o.bed||occupant(o.bed))return toast('Choose a vacant bed',1);if(!String(o.dx||'').trim())return toast('Enter the provisional diagnosis',1);
    if(o.payer==='Insurance'&&!p.policy)return toast('No policy on file for this patient',1);
    if(o.payer==='Corporate'&&!p.corp)return toast('This patient is not linked to a corporate',1);
    if(o.payer==='Scheme'&&!p.scheme)return toast('This patient has no scheme card on file',1);
    if(o.payer==='Scheme'&&!pkgOf(o.pkg))return toast('Choose the scheme package',1);
    if(o.payer==='Scheme')o.adv='';
    const adv=num(o.adv);if(adv>0){const e=modeCheck(o.mode,o.ref);if(e)return toast(e,1);if(!requireShift())return}
    const args={uhid:p.uhid,ward:o.ward,bed:o.bed,doctor:o.doctor,dx:o.dx.trim(),type:o.type,payer:o.payer,estimate:num(o.estimate),letter:(o.letter||'').trim(),limit:num(o.limit),pkg:o.pkg};
    const a=o.fromEr?erToIp(billOf(o.fromEr),args):admit(args);
    if(adv>0)addReceipt({uhid:a.uhid,admNo:a.no,kind:'Advance',mode:o.mode,ref:o.ref,amount:adv});
    closeM();UI.adm=a.no;UI.keepAdm=true;save();if(location.hash!=='#ip')location.hash='ip';else{UI.keepAdm=false;render()}toast(`Admitted – ${a.no}${a.claim?' · pre-auth '+a.claim+' submitted':''}`)},
  pc:(f,form)=>{const a=admOf(form.dataset.no);const o=UI.pc;const t=tarOf(o.code);const q=Math.floor(num(o.qty));
    if(!t)return toast('Choose a service',1);if(q<1)return toast('Quantity must be at least 1',1);if(o.date<a.date||o.date>today())return toast('Service date must be within the stay',1);
    const l=postCharge(a,t,q,o.src,o.date);log('Charge posted',a.no,`${l.name} × ${q} = ${money(l.amt)} (${o.src})`);save();render();remodal();toast(`Posted ${money(l.amt)} – add another or close`)},
  adv:(f,form)=>{const a=admOf(form.dataset.no);const amt=num(f.amount);if(!(amt>0))return toast('Enter the amount',1);const e=modeCheck(f.mode,f.ref);if(e)return toast(e,1);if(!requireShift())return;
    const r=addReceipt({uhid:a.uhid,admNo:a.no,kind:'Advance',mode:f.mode,ref:f.ref.trim(),amount:amt});closeM();commit('Advance receipt '+r.no)},
  xfer:(f,form)=>{const a=admOf(form.dataset.no);const o=UI.tr;if(!o.bed||occupant(o.bed))return toast('Choose a vacant bed',1);transfer(a,o.ward,o.bed,o.reason);closeM();commit('Transferred to '+o.bed)},
  ipdisc:(f,form)=>{const a=admOf(form.dataset.no);const amt=num(f.amt);const c=ipCalc(a);if(!(amt>0)||amt>c.gross)return toast('Enter a valid discount amount',1);
    a.disc={amt:r2(amt),reason:f.reason,note:f.note,by:S.user.name,date:today()};log('IP discount',a.no,`${money(amt)} – ${f.reason}${f.note?' – '+f.note:''}`);closeM();commit('Discount applied')},
  xline:(f,form)=>{const a=admOf(form.dataset.no);const l=a.charges.find(x=>x.id===form.dataset.id);l.x={reason:f.reason.trim(),by:S.user.name,t:today()+' '+nowT()};if(l.med){const d=drugOf(l.code);if(d)d.stock+=l.qty}
    log('Charge reversed',a.no,`${l.name} ${money(l.amt)} – ${l.x.reason}`);closeM();commit('Charge reversed')},
  due:(f,form)=>{const b=billOf(form.dataset.no);const amt=num(f.amount);if(!(amt>0))return toast('Enter the amount',1);if(amt>billDue(b)+0.001)return toast('More than the balance due',1);const e=modeCheck(f.mode,f.ref);if(e)return toast(e,1);if(!requireShift())return;
    addReceipt({uhid:b.uhid,billNo:b.no,kind:'Due collection',mode:f.mode,ref:f.ref.trim(),amount:amt});save();render();showBill(b.no);toast('Payment recorded')},
  cancel:(f,form)=>{const b=billOf(form.dataset.no);if(billPaid(b)>0&&!requireShift())return;cancelBill(b,f.reason.trim());save();render();showBill(b.no);toast('Bill cancelled')},
  ret:(f,form)=>{const b=billOf(form.dataset.no);const list=b.items.map((i,k)=>({i:k,qty:Math.floor(num(f['q'+k]))})).filter(x=>x.qty>0);
    if(!list.length)return toast('Enter a quantity to return',1);for(const x of list)if(x.qty>b.items[x.i].qty-retQ(b,x.i))return toast('Return is more than the quantity sold',1);
    if(billPaid(b)>0&&!requireShift())return;const v=returnItems(b,list,f.mode);save();render();showBill(b.no);toast('Return accepted – '+money(v))},
  settle:(f,form)=>{const a=admOf(form.dataset.no);const c=ipCalc(a);const amt=num(f.amount);if(Math.abs(amt-Math.abs(c.balance))>0.009)return toast(`Amount must be exactly ${money(Math.abs(c.balance))}`,1);
    const e=modeCheck(f.mode,f.ref);if(e)return toast(e,1);if(!requireShift())return;settleIp(a,f.mode,f.ref.trim());closeM();commit('Settled – issue the billing clearance')},
  claimEdit:(f,form)=>{const c=claimOf(form.dataset.no);const old=`SI ${c.si}, co-pay ${c.copay}%, room ${c.roomCap}%, ICU ${c.icuCap}%`;c.si=num(f.si);c.copay=num(f.copay);c.roomCap=num(f.roomCap);c.icuCap=num(f.icuCap);
    log('Claim terms updated',c.no,`${old} → SI ${c.si}, co-pay ${c.copay}%, room ${c.roomCap}%, ICU ${c.icuCap}%`);save();render();showClaim(c.no);toast('Terms saved – calculation updated')},
  claimAct:(f,form)=>{const c=claimOf(form.dataset.no);const s=f.s;const a=admOf(c.admNo);const t=ipCalc(a).tpa;const spec=(CLAIM_ACTS[c.status]||[]).find(x=>x[0]===s);
    let amt=f.amt;if(spec[2]==='auto'&&amt==='')amt=t.eligible;
    if((spec[2]==='amt'||spec[2]==='settle')&&amt==='')return toast('Enter the amount',1);
    if(spec[2]==='note'&&!f.note.trim())return toast('Add a note',1);
    if(s==='Final bill sent'&&a.status==='Admitted')return toast('Initiate discharge on the IP account before sending the final bill',1);
    if(s==='Final approved'&&num(amt)>c.claimed+0.001)return toast('Final approval cannot exceed the amount claimed',1);
    if(s==='Settled'&&num(amt)+num(f.tds)>c.finalApproved+0.001)return toast('Received + TDS cannot exceed the final approval',1);
    claimStep(c,s,{amt,note:f.note.trim(),tds:f.tds,utr:(f.utr||'').trim()});save();render();showClaim(c.no);toast('Claim updated')},
  shiftOpen:f=>{if(curShift())return closeM();openShift(num(f.float));closeM();commit('Shift opened – you can now collect payments')},
  shiftClose:f=>{const sh=curShift();const x=shiftExp(sh);const counted=r2(DENOMS.reduce((s,d)=>s+d*num(UI.den[d]),0));const v=r2(counted-x.cash);
    if(Math.abs(v)>0.009&&!f.remarks.trim())return toast('Explain the variance in remarks',1);
    Object.assign(sh,{status:'Closed',closeT:nowT(),counted,variance:v,denoms:{...UI.den},remarks:f.remarks.trim()||'Tallied and handed over to Accounts'});UI.den={};
    log('Cash shift closed',sh.id,`Collection ${money(x.total)}, cash counted ${money(counted)}, variance ${money(v)}`);commit('Shift closed and submitted to Accounts')},
  tariffAdd:f=>{if(!needSup())return;const code=f.code.trim().toUpperCase();if(tarOf(code))return toast('That code exists',1);S.tariff.push({code,name:f.name.trim(),cat:f.cat,rate:num(f.rate),var:!!f.var,...(f.np?{np:1}:{})});log('Tariff added',code,f.name);commit('Service added')},
  docAdd:f=>{if(!needSup())return;const id='D'+(S.doctors.length+1);S.doctors.push({id,name:f.name.trim(),dept:f.dept.trim(),fee:num(f.fee)});log('Consultant added',id,f.name);commit('Consultant added')},
  grn:f=>{const d=drugOf(f.code);const q=Math.floor(num(f.qty));if(q<1)return toast('Enter the quantity',1);if(f.exp<=today())return toast('Expiry must be in the future',1);
    d.stock+=q;d.batch=f.batch.trim();d.exp=f.exp;d.mrp=num(f.mrp);log('Stock received (GRN)',d.code,`${d.name} +${q}, batch ${d.batch}, exp ${f.exp}, MRP ${money(d.mrp)}`);commit('Stock updated')},
  cpay:(f,form)=>{const i=invOf(form.dataset.no);const t=num(f.amt)+num(f.tds)+num(f.disallow);if(!(num(f.amt)>0))return toast('Enter the amount received',1);if(t>invBal(i)+0.009)return toast('More than the invoice balance',1);if(!f.utr.trim())return toast('Enter the UTR or cheque reference',1);
    invPay(i,{amt:f.amt,tds:f.tds,disallow:f.disallow,utr:f.utr.trim()});save();render();showInv(i.no);toast('Payment recorded')},
  corpAdd:f=>{if(!needSup())return;const code='CP'+(S.corps.length+1);S.corps.push({code,name:f.name.trim(),contact:f.contact.trim(),disc:num(f.disc),days:num(f.days)||30});log('Corporate added',code,f.name);commit('Corporate added')},
  pkgAdd:f=>{if(!needSup())return;const code=f.code.trim().toUpperCase();if(pkgOf(code))return toast('That code exists',1);S.pkgs.push({code,name:f.name.trim(),days:num(f.days),rate:num(f.rate)});log('Scheme package added',code,f.name);commit('Package added')},
  payerAdd:f=>{const n=f.name.trim();if(!n)return;if(!S[f.kind].includes(n))S[f.kind].push(n);log('Payer added',f.kind,n);commit('Added')},
  settings:f=>{if(!needSup())return;const c=S.cfg;Object.assign(c,{hospital:f.hospital.trim(),address:f.address.trim(),gstin:f.gstin.trim(),phone:f.phone.trim(),followupDays:num(f.followupDays),tatSelf:num(f.tatSelf)||90,tatIns:num(f.tatIns)||180,discLimit:num(f.discLimit),roomCap:num(f.roomCap),icuCap:num(f.icuCap)});
    for(const k of Object.keys(c.factors))c.factors[k]=num(f['f_'+k])||1;if(f.user.trim()&&f.user.trim()!==S.user.name){S.user.name=f.user.trim()}log('Settings saved','','');commit('Settings saved')},
  import:f=>{try{const o=JSON.parse(f.json);if(!o||o.v!==1||!Array.isArray(o.bills))throw 0;S=o;UI.draft={};UI.adm=null;log('Backup restored','','');commit('Backup restored')}catch(e){toast('That is not a valid backup',1)}}
};

/* ================= routing & boot ================= */
const ROUTES={dashboard:['Dashboard',dash],patients:['Registration',patientsV],op:['OP billing',()=>composer('OP')],er:['Emergency',()=>composer('ER')],dx:['Diagnostics',()=>composer('DX')],ph:['Pharmacy',()=>composer('PH')],ip:['In-patients',ipV],tpa:['TPA & schemes',tpaV],credit:['Corporate credit',creditV],cash:['Cashier',cashV],bills:['Bill register',billsV],reports:['Reports & MIS',repV],masters:['Masters',mstV],audit:['Audit log',auditV]};
const render=()=>{const r=ROUTES[UI.route]?UI.route:'dashboard';
  $('#nav').innerHTML=Object.entries(ROUTES).map(([k,[l]])=>`<a href="#${k}"${k===r?' aria-current="page"':''}>${l}</a>`).join('');
  $('#role').innerHTML=ROLES.map(x=>opt(x,`${S.user.name} · ${x}`,S.user.role)).join('');
  const sh=curShift();$('#shiftchip').textContent=sh?`Cash shift ${sh.id} open`:'No cash shift open';$('#hosp').textContent=S.cfg.hospital;
  $('#main').innerHTML=ROUTES[r][1]();const T=r.toUpperCase();if(CF[T])refreshTotals(T)};
const go=()=>{const h=location.hash.slice(1);UI.route=ROUTES[h]?h:'dashboard';if(UI.route==='ip'&&!UI.keepAdm)UI.adm=null;UI.keepAdm=false;render()};
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const f=A[el.dataset.act];if(!f)return;e.preventDefault();try{f(el.dataset,el)}catch(err){console.error(err);toast('Something went wrong: '+err.message,1)}});
document.addEventListener('input',e=>{const el=e.target;const f=I[el.dataset.in];if(f)try{f(el)}catch(err){console.error(err)}});
document.addEventListener('change',e=>{const el=e.target;const f=C[el.dataset.ch];if(f)try{f(el)}catch(err){console.error(err);toast('Something went wrong: '+err.message,1)}});
document.addEventListener('submit',e=>{const form=e.target;const f=F[form.dataset.form];if(!f)return;e.preventDefault();const fd={};for(const [k,v] of new FormData(form))fd[k]=typeof v==='string'?v:'';try{f(fd,form)}catch(err){console.error(err);toast('Something went wrong: '+err.message,1)}});
dlg().addEventListener('close',()=>{UI.mref=null});
window.addEventListener('hashchange',()=>{go();scrollTo(0,0)});
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document.body,{childList:true,subtree:true});
S=load();if(!S){demo();save()}else{migrate();save()}
go();
}
