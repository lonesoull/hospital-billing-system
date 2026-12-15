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
