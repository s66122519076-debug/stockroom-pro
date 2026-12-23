const balanceOf=p=>p.moves?.at(-1)?.after
const levels=['ทั้งหมด','หมด','ใกล้หมด','พร้อมขาย','ยังไม่ตั้งยอด']
function level(p){
 const n=balanceOf(p)
 return n==null?4:n===0?1:n<=p.minimum?2:3
}
const dayKey=t=>new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,10)
$('moveDay').value=dayKey(Date.now())
let selectedLevel=0,selectedProduct
function stockRow(id,values){
 const row=$(id).insertRow()
 for(const v of values)row.insertCell().append(v)
 return row
}
function drawStock(){
 const query=$('stockSearch').value.trim().toLowerCase()
 const products=items.filter(p=>[p.product,p.sku].some(s=>s.toLowerCase().includes(query)))
 $('tiles').replaceChildren(...levels.map((name,i)=>{
  const b=node('button',name)
  b.append(node('strong',products.filter(p=>!i||level(p)===i).length))
  b.setAttribute('aria-pressed',selectedLevel===i)
  b.onclick=()=>{selectedLevel=i;drawStock()}
  return b
 }))
 $('balances').replaceChildren()
 for(const p of products){
  const i=level(p)
  if(selectedLevel&&selectedLevel!==i)continue
  const b=node('button',i===4?'ตั้งยอดเริ่มต้น':'รับ / จ่าย / นับ')
  b.onclick=()=>openMove(p)
  const row=stockRow('balances',[p.product,node('b',balanceOf(p)??'—'),String(p.minimum??'—'),levels[i],b])
  row.cells[0].append(node('small',p.sku))
  row.cells[3].style.color=['','#b32034','#995500','#087454','#676c75'][i]
 }
 if(!$('balances').rows.length)stockRow('balances',[items.length?'ไม่พบสินค้า':'เพิ่มสินค้าเพื่อตั้งยอดเริ่มต้น']).cells[0].colSpan=5
 const day=$('moveDay').value
 const moves=products.flatMap(p=>(p.moves||[]).filter(m=>(!day||dayKey(m.time)===day)&&(!query||[p.product,p.sku].some(s=>s.toLowerCase().includes(query))))).sort((a,b)=>b.time-a.time)
 const rows=[Array.from($('ledger').closest('table').rows[0].cells,c=>c.textContent)]
 $('ledger').replaceChildren()
 let incoming=0,outgoing=0,adjust=0
 for(const m of moves){
  const diff=m.after-(m.before??0)
  if(m.kind==='รับเข้า'||m.kind==='รับคืน')incoming+=diff
  else if(m.kind==='จ่ายออก'||m.kind==='ชำรุด')outgoing-=diff
  else if(m.before!=null)adjust+=diff
  const data=[new Date(m.time).toLocaleString('th-TH'),m.product+' / '+m.sku,m.kind,m.before==null?'—':(diff>0?'+':'')+diff,(m.before??'—')+' → '+m.after,m.memo]
  stockRow('ledger',data);rows.push(data)
 }
 $('daily').textContent=moves.length+' รายการ · รับรวมคืน '+incoming+' · จ่ายรวมชำรุด '+outgoing+' · ผลต่างตรวจนับ '+adjust+' ชิ้น'
 $('exportMoves').disabled=!moves.length
 $('exportMoves').onclick=()=>{
  const csv=rows.map(r=>r.map(v=>'"'+(/^[\s]*[=+@-]/.test(v)&&!/^[-+]\d+$/.test(v)?"'":'')+v.replaceAll('"','""')+'"').join(',')).join('\r\n')
  const a=node('a','')
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
  a.download='stock-'+(day||'all')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
}
$('stockSearch').oninput=$('moveDay').onchange=drawStock
$('allDays').onclick=()=>{$('moveDay').value='';drawStock()}
$('newSku').onclick=()=>{selectTab('inventory');$('add').click()}
function openMove(p){
 selectedProduct=p
 $('moveForm').reset()
 $('moveTitle').textContent=p.product
 $('moveSku').textContent='SKU '+p.sku
 $('threshold').value=p.minimum??0
 $('kind').replaceChildren(...(balanceOf(p)==null?['ยอดเริ่มต้น']:['รับเข้า','จ่ายออก','รับคืน','ชำรุด','ตรวจนับ','ตั้งจุดสั่งซื้อ']).map(k=>node('option',k)))
 updateForecast()
 $('movement').showModal()
 $('units').focus()
}
function updateForecast(){
 const k=$('kind').value,n=$('units'),before=balanceOf(selectedProduct)
 const count=['ตรวจนับ','ยอดเริ่มต้น'].includes(k)
 n.disabled=k==='ตั้งจุดสั่งซื้อ'
 n.min=count?0:1
 $('unitLabel').textContent=count?'จำนวนที่นับได้ (ชิ้น)':'จำนวน (ชิ้น)'
 const after=n.disabled?before:count?n.valueAsNumber:before+(['จ่ายออก','ชำรุด'].includes(k)?-1:1)*n.valueAsNumber
 $('forecast').textContent='คงเหลือ  '+(before??'—')+' → '+(Number.isFinite(after)?after:'—')+' ชิ้น'
 $('moveError').textContent=after<0?'จำนวนเกินยอดคงเหลือ':after>999999999?'ยอดเกิน 999,999,999 ชิ้น':''
 return after
}
$('kind').onchange=()=>{$('units').value='';updateForecast()}
$('units').oninput=updateForecast
$('closeMove').onclick=()=>$('movement').close()
$('movement').oncancel=e=>{if(saving)e.preventDefault()}
$('moveForm').onsubmit=async e=>{
 e.preventDefault()
 const after=updateForecast(),p=selectedProduct
 if(saving||$('moveError').textContent||!Number.isSafeInteger(after)||!items.includes(p))return
 const minimum=$('threshold').valueAsNumber
 const m={time:Date.now(),product:p.product,sku:p.sku,kind:$('kind').value,before:balanceOf(p),after,memo:$('memo').value.trim(),minimum}
 if(minimum!==p.minimum)m.memo+=' [จุดสั่งซื้อ '+(p.minimum??'—')+' → '+minimum+']'
 saving=$('commitMove').disabled=$('closeMove').disabled=true
 try{
  await persist(items.map(i=>i===p?{...p,minimum,moves:[...p.moves||[],m]}:i))
  $('movement').close();render();drawStock();toast('บันทึกแล้ว · เหลือ '+after+' ชิ้น')
 }catch(err){$('moveError').textContent=err.message}
 finally{saving=$('commitMove').disabled=$('closeMove').disabled=false}
}
