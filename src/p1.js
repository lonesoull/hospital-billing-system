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
