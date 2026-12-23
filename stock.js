const balanceOf=p=>p.moves?.at(-1)?.after
const levels=['ทั้งหมด','หมด','ใกล้หมด','พร้อมขาย','ยังไม่ตั้งยอด']
function level(p){
 const n=balanceOf(p)
 return n==null?4:n===0?1:n<=p.minimum?2:3
}
const dayKey=t=>new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,10)
let selectedLevel=0,selectedProduct
let moveRange=[dayKey(Date.now()),dayKey(Date.now())]
function changeDates(range){
 moveRange=range
 stockUI.dates(moveRange,changeDates)
 drawStock()
}
stockUI.dates(moveRange,changeDates)
function popup(id,open){stockUI.popup(id,open,()=>!saving)}
function drawStock(){
 dashboard()
 const query=$('stockSearch').value.trim().toLowerCase()
 const products=items.filter(p=>[p.product,p.sku,shelfOf(p)].some(s=>s.toLowerCase().includes(query)))
 $('tiles').replaceChildren(...levels.map((name,i)=>{
  const b=node('button',name)
  b.append(node('strong',products.filter(p=>!i||level(p)===i).length))
  b.setAttribute('aria-pressed',selectedLevel===i)
  b.onclick=()=>{selectedLevel=i;drawStock()}
  return b
 }))
 const data=products.filter(p=>!selectedLevel||level(p)===selectedLevel).map(p=>({
  key:p.sku,p,shelf:shelfOf(p),n:balanceOf(p),level:level(p),status:levels[level(p)]}))
 stockUI.balances(data,openMove,query+'|'+selectedLevel)
 const day=moveRange?.join('_')
 const moves=products.flatMap(p=>{
  const undone=new Set(p.moves?.map(m=>m.undoOf))
  return (p.moves||[]).map((m,i)=>({p,m,i,done:undone.has(i)})).filter(({m})=>!moveRange||(dayKey(m.time)>=moveRange[0]&&dayKey(m.time)<=moveRange[1]))
 }).sort((a,b)=>b.m.time-a.m.time)
 const rows=[['วันเวลา','สินค้า / SKU','รายการ','เปลี่ยนแปลง','ก่อน → หลัง','ผู้ทำรายการ','ชั้นวาง','หมายเหตุ','จัดการ']]
 const historyRows=[]
 let incoming=0,outgoing=0,adjust=0,reverted=0
 for(const {p,m,i,done} of moves){
  const diff=m.after-(m.before??0)
  if(m.kind==='รับเข้า'||m.kind==='รับคืน')incoming+=diff
  else if(m.kind==='จ่ายออก'||m.kind==='ชำรุด')outgoing-=diff
  else if(m.undoOf!=null)reverted+=diff
  else if(m.before!=null)adjust+=diff
  const data=[new Date(m.time).toLocaleString('th-TH'),m.product+' / '+m.sku,m.kind,m.before==null?'—':(diff>0?'+':'')+diff,(m.before??'—')+' → '+m.after,m.actor||'ไม่ระบุ',m.shelf||'—',m.memo,done?'ย้อนแล้ว':m.undoOf!=null?'รายการย้อน':'—']
  rows.push(data)
  historyRows.push({key:p.sku+'-'+i,cells:data,undo:!done&&m.undoOf==null&&m.before!=null&&diff?()=>openUndo(p,m,i):null})
 }
 stockUI.ledger(rows[0],historyRows,query+'|'+day)
 $('daily').textContent=moves.length+' รายการ · รับรวมคืน '+incoming+' · จ่ายรวมชำรุด '+outgoing+' · ผลต่างตรวจนับ '+adjust+' · ย้อนรายการ '+reverted+' ชิ้น'
 $('exportMoves').disabled=!moves.length
 $('exportMoves').onclick=()=>{
  const csv=rows.map(r=>r.map(v=>'"'+(/^[\s]*[=+@-]/.test(v)&&!/^[-+]\d+$/.test(v)?"'":'')+v.replaceAll('"','""')+'"').join(',')).join('\r\n')
  const a=node('a','')
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
  a.download='stock-'+(day||'all')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
}
$('stockSearch').oninput=drawStock
$('allDays').onclick=()=>changeDates(null)
$('todayMoves').onclick=()=>changeDates([dayKey(Date.now()),dayKey(Date.now())])
$('newSku').onclick=()=>{selectTab('inventory');$('add').click()}
function openMove(p){
 selectedProduct=p
 $('moveForm').reset()
 $('moveTitle').textContent=p.product
 $('moveSku').textContent='SKU '+p.sku
 $('threshold').value=p.minimum??0
 $('shelfName').value=shelfOf(p)
 $('kind').replaceChildren(...(balanceOf(p)==null?['ยอดเริ่มต้น']:['รับเข้า','จ่ายออก','รับคืน','ชำรุด','ตรวจนับ','ตั้งจุดสั่งซื้อ / ชั้นวาง']).map(k=>node('option',k)))
 updateForecast()
 popup('movement',true)
 $('units').focus()
}
function updateForecast(){
 const k=$('kind').value,n=$('units'),before=balanceOf(selectedProduct)
 const count=['ตรวจนับ','ยอดเริ่มต้น'].includes(k)
 n.disabled=k.startsWith('ตั้งจุดสั่งซื้อ')
 n.min=count?0:1
 $('unitLabel').textContent=count?'จำนวนที่นับได้ (ชิ้น)':'จำนวน (ชิ้น)'
 const after=n.disabled?before:count?n.valueAsNumber:before+(['จ่ายออก','ชำรุด'].includes(k)?-1:1)*n.valueAsNumber
 $('forecast').textContent='คงเหลือ  '+(before??'—')+' → '+(Number.isFinite(after)?after:'—')+' ชิ้น'
 $('moveError').textContent=after<0?'จำนวนเกินยอดคงเหลือ':after>999999999?'ยอดเกิน 999,999,999 ชิ้น':''
 return after
}
$('kind').onchange=()=>{$('units').value='';updateForecast()}
$('units').oninput=updateForecast
$('closeMove').onclick=()=>popup('movement',false)
$('moveForm').onsubmit=async e=>{
 e.preventDefault()
 const after=updateForecast(),p=selectedProduct
 if(saving||$('moveError').textContent||!Number.isSafeInteger(after)||!items.includes(p))return
 const minimum=$('threshold').valueAsNumber
 const m={actor:operatorName(),shelf:$('shelfName').value.trim(),time:Date.now(),product:p.product,sku:p.sku,kind:$('kind').value,before:balanceOf(p),after,memo:$('memo').value.trim(),minimum}
 if(m.shelf!==shelfOf(p))m.memo+=' [ชั้น '+(shelfOf(p)||'—')+' → '+(m.shelf||'—')+']'
 if(minimum!==p.minimum)m.memo+=' [จุดสั่งซื้อ '+(p.minimum??'—')+' → '+minimum+']'
 saving=$('commitMove').disabled=$('closeMove').disabled=true
 try{
  await persist(items.map(i=>i===p?{...p,minimum,moves:[...p.moves||[],m]}:i))
  popup('movement',false);render();drawStock();toast('บันทึกแล้ว · เหลือ '+after+' ชิ้น')
 }catch(err){$('moveError').textContent=err.message}
 finally{saving=$('commitMove').disabled=$('closeMove').disabled=false}
}

function shelfOf(p){return p.moves?.at(-1)?.shelf||''}
function operatorName(){return $('account').textContent.trim()}
function dashboard(){
 const now=new Date(), days=new Map()
 for(let i=Number($('periodDays').value)-1;i>=0;i--){
  const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-i,12)
  days.set(dayKey(+d),[0,0,0,0,0,0])
 }
 let value=0,missing=0,total=0,unknown=0,priced=0
 for(const p of items){
  const n=balanceOf(p),cost=p.pricing?.cost
  if(n==null){unknown++;continue}
  total+=n
  if(n&& (cost==null||cost===''||!Number.isFinite(+cost)))missing++
  else if(n){value+=n*Number(cost);priced++}
  for(const m of p.moves){
   const slot=days.get(dayKey(m.time))
   if(!slot||m.before==null)continue
   const idx=['รับเข้า','จ่ายออก','รับคืน','ชำรุด','ตรวจนับ'].indexOf(m.kind)
   if(idx>=0)slot[idx]+=idx<4?Math.abs(m.after-m.before):m.after-m.before
   if(m.undoOf!=null)slot[5]+=m.after-m.before
  }
 }
 const today=days.get(dayKey(+now))
 const cards=[['มูลค่าคงคลังโดยประมาณ',missing&&!priced?'ยังไม่มีต้นทุน':value.toLocaleString('en-US',{style:'currency',currency:'USD'})+' USD','คงเหลือ '+total+' ชิ้น · ขาดต้นทุน '+missing+' SKU · ยังไม่ตั้งยอด '+unknown+' SKU'],
 ...['รับเข้า','จ่ายออก','รับคืน','ชำรุด','ผลต่างตรวจนับ','ยอดย้อนกลับ'].map((name,i)=>[name+'วันนี้',today[i].toLocaleString('th-TH')+' ชิ้น',''])]
 stockUI.cards('meters',cards)
 const peak=Math.max(1,...Array.from(days.values(),a=>Math.max(a[0],a[1])))
 $('trend').replaceChildren()
 for(const [key,[a,b]] of days){
  const col=node('div',''),bars=node('div','')
  bars.className='sticks'
  col.title=key+' รับเข้า '+a+' จ่ายออก '+b
  col.setAttribute('aria-label',col.title)
  for(const [n,color] of [[a,'#08745a'],[b,'#bb4217']]){
   const bar=node('i','');bar.style.background=color;bar.style.height=(n?Math.max(2,n*92/peak):0)+'px';bars.append(bar)
   const num=node('b',String(n));num.style.color=color;col.append(num)
  }
  col.append(bars,node('span',key.slice(8)+'/'+key.slice(5,7)));$('trend').append(col)
 }
 $('trend').parentElement.scrollLeft=$('trend').scrollWidth
}
$('periodDays').onchange=dashboard
setInterval(()=>{if(active&&currentTab==='stock')dashboard()},60000)

function movementRecord(p,kind,after,memo,time){
 return {time,product:p.product,sku:p.sku,actor:operatorName(),shelf:shelfOf(p),kind,before:balanceOf(p),after,memo,minimum:p.minimum}
}
async function applyChanges(changes,dialog,error){
 if(saving)return
 if(!changes.size||[...changes.keys()].some(p=>!items.includes(p)))return error.textContent='ตรวจสอบรายการแล้วเปิดหน้าต่างใหม่'
 saving=true
 try{
  await persist(items.map(p=>changes.has(p)?{...p,moves:[...p.moves,changes.get(p)]}:p))
  popup(dialog.id,false);render();drawStock();toast('บันทึกแล้ว '+changes.size+' รายการ')
 }catch(e){error.textContent=e.message}
 finally{saving=false}
}
for(const id of ['bulk','undo']){
 const dlg=$(id==='bulk'?'bulk':'undoDlg')
 $(id+'Close').onclick=()=>{if(!saving)popup(dlg.id,false)}
}
let billLines=[]
function billSummary(){
 const lines=billLines.filter(l=>l.input.valueAsNumber>0)
 $('bulkSum').textContent=lines.length+' SKU · รวม '+lines.reduce((n,l)=>n+l.input.valueAsNumber,0)+' ชิ้น'
 $('bulkError').textContent=''
}
$('bulkOpen').onclick=()=>{
 $('bulkForm').reset();$('bulkList').replaceChildren()
 billLines=items.filter(p=>balanceOf(p)!=null).map(p=>{
  const row=node('label',''),text=node('span',p.product+' · '+p.sku),input=document.createElement('input')
  text.append(node('small','เหลือ '+balanceOf(p)+' · ชั้น '+(shelfOf(p)||'—')))
  Object.assign(input,{type:'number',min:'0',max:'999999999',step:'1',placeholder:'0',oninput:billSummary})
  row.append(text,input);$('bulkList').append(row)
  return {row,input,p}
 })
 billSummary()
 if(!billLines.length)$('bulkError').textContent='ตั้งยอดเริ่มต้นให้สินค้าอย่างน้อยหนึ่งรายการก่อน'
 popup('bulk',true)
}
$('bulkFind').oninput=e=>{
 for(const {row} of billLines)row.hidden=!row.textContent.toLowerCase().includes(e.target.value.toLowerCase().trim())
}
$('bulkForm').noValidate=true
$('bulkForm').onsubmit=e=>{
 e.preventDefault()
 const changes=new Map(),kind=$('bulkKind').value,time=Date.now(),memo='บิล #'+time+' '+$('bulkRef').value.trim()
 for(const {p,input} of billLines){
  if(!input.validity.valid)return $('bulkError').textContent=p.sku+' กรุณาใส่จำนวนเต็มตั้งแต่ 0 ถึง 999999999'
  const n=input.valueAsNumber
  if(!n)continue
  const after=balanceOf(p)+(kind==='รับเข้า'?n:-n)
  if(after<0||after>999999999)return $('bulkError').textContent=p.sku+' จำนวนเกินขอบเขต · คงเหลือ '+balanceOf(p)+' ชิ้น ยังไม่ได้บันทึกทั้งบิล'
  changes.set(p,movementRecord(p,kind,after,memo,time))
 }
 if(!changes.size)return $('bulkError').textContent='ระบุจำนวนอย่างน้อยหนึ่งรายการ'
 applyChanges(changes,$('bulk'),$('bulkError'))
}
function openUndo(p,m,i){
 const after=balanceOf(p)+m.before-m.after
 $('undoForm').reset();$('undoError').textContent=''
 $('undoText').textContent=p.product+' · '+p.sku+' · '+m.kind+' '+new Date(m.time).toLocaleString('th-TH')+' | ยอดปัจจุบัน '+balanceOf(p)+' → '+after+' ชิ้น'
 $('undoForm').onsubmit=e=>{
  e.preventDefault()
  if(after<0||after>999999999||p.moves.some(r=>r.undoOf===i))return $('undoError').textContent='ย้อนรายการไม่ได้ โปรดตรวจยอดคงเหลือ'
  const note=m.kind+' ลำดับ '+(i+1)+' ('+new Date(m.time).toLocaleString('th-TH')+') · '+$('undoReason').value.trim()
  const record=movementRecord(p,'ย้อนรายการ',after,note,Date.now())
  record.undoOf=i
  applyChanges(new Map([[p,record]]),$('undoDlg'),$('undoError'))
 }
 popup('undoDlg',true)
}
