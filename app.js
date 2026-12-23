
const $=id=>document.getElementById(id), auto='อะไหล่ยนต์',fields=['product','sku','category','pcl','description','tags','mpn','upc']
$('eye').onclick=()=>{
 const visible=$('pass').type==='text'
 $('pass').type=visible?'password':'text'
 $('eye').textContent=visible?'แสดง':'ซ่อน'
 $('eye').setAttribute('aria-pressed',String(!visible))
}
let slot='data',registering=false,db,meta,key,items=[],editing
let page=1,pageSize=20,sortKey='',sortDirection=1,pendingDelete=null,saving=false
function toast(message,error=false){
 const t=node('div','');t.className='toast'+(error?' error':'');const mark=node('span',error?'!':'✓');mark.className='toast-mark';mark.setAttribute('aria-hidden','true');t.append(mark,node('span',message));$('toastRegion').replaceChildren(t);setTimeout(()=>t.remove(),4000)
}
function resetFilters(){ $('search').value='';$('filter').value='';page=1;render() }
const enc=new TextEncoder(), bytes=n=>crypto.getRandomValues(new Uint8Array(n))
function storage(write,value,id=slot){
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('vault',write?'readwrite':'readonly'),s=tx.objectStore('vault'),r=s.get(id)
 r.onsuccess=()=>{if(write){if(r.result?.version!==meta?.version)return tx.abort();s.put(value,id)}}
 tx.oncomplete=()=>resolve(r.result);tx.onabort=()=>reject(Error('บันทึกไม่ได้ โปรดตรวจพื้นที่ว่างหรือโหลดหน้าใหม่หากเปิดหลายแท็บ'))
 })
}
async function persist(list){
 const iv=bytes(12),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(list)))
 const next={owner:meta.owner,salt:meta.salt,version:(meta.version||0)+1,iv,cipher}
 await storage(true,next);meta=next;items=list
}
const request=indexedDB.open('stockroom-local-v1',1)
request.onupgradeneeded=()=>request.result.createObjectStore('vault')
request.onerror=()=>$('message').textContent='เปิดฐานข้อมูลไม่ได้ กรุณาอนุญาตการจัดเก็บข้อมูล'
function mode(create){
 registering=create
 $('authSwitch').firstChild.textContent=create?'มีบัญชีอยู่แล้ว? ':'ยังไม่มีบัญชี? '
 $('switchAuth').textContent=create?'เข้าสู่ระบบ':'สร้างบัญชี'
 $('heading').textContent=$('enter').textContent=create?'สร้างบัญชี':'เข้าสู่ระบบ'
 $('hint').textContent=create?'บัญชีใหม่จะมีคลังสินค้าแยกในเบราว์เซอร์นี้':'ใช้บัญชีที่สร้างไว้ในเบราว์เซอร์นี้'
 $('signin').setAttribute('aria-pressed',String(!create))
 $('signup').setAttribute('aria-pressed',String(create))
 $('message').textContent=''
 $('again').hidden=$('repeat').disabled=!create
 $('repeat').required=create
 $('pass').autocomplete=create?'new-password':'current-password'
 $('pass').type='password'
 $('eye').textContent='แสดง';$('eye').setAttribute('aria-pressed','false')
 $('pass').value=$('repeat').value=''
}
function lock(busy){
 for(const name of ['enter','signin','signup','switchAuth','user','pass','repeat','eye'])$(name).disabled=busy
 $('repeat').disabled=busy||!registering
 $('auth').setAttribute('aria-busy',String(busy))
 $('enter').textContent=busy?'กำลังดำเนินการ…':registering?'สร้างบัญชี':'เข้าสู่ระบบ'
}
$('signin').onclick=()=>mode(false)
$('signup').onclick=()=>mode(true)
$('switchAuth').onclick=()=>mode(!registering)
const sessionName='stockroom-tab-v1'
let active=false, dirty=false, moving=false
function forget(){
 try{sessionStorage.removeItem(sessionName)}catch{}
}
function setDirty(value){
 dirty=value
 if(value)addEventListener('beforeunload',warn)
 else removeEventListener('beforeunload',warn)
}
function warn(e){e.preventDefault();e.returnValue=true}
function mark(){
 if($('modal').open&&!$('editor').hidden)setDirty(true)
}
$('editor').addEventListener('input',mark)
$('editor').addEventListener('change',mark)
$('clearPhoto').addEventListener('click',mark)
function enterHome(user){
 active=true
 applyBand()
 $('account').textContent=user
 $('avatar').textContent=Array.from(user)[0].toUpperCase()
 $('auth').reset();$('gate').hidden=true;$('home').hidden=false
 render()
 if(history.state?.stock==='product')return backToList()
 if(history.state?.stock!=='list'){
  history.replaceState({stock:'exit'},'')
  history.pushState({stock:'list'},'')
 }
}
function backToList(){
 if(moving)return
 moving=true
 history.back()
}
function closeProduct(){
 setDirty(false)
 $('modal').close()
 if(history.state?.stock==='product')backToList()
}
function discard(){
 return !saving&&(!dirty||confirm('มีข้อมูลที่ยังไม่ได้บันทึก ต้องการทิ้งการเปลี่ยนแปลงหรือไม่?'))
}
function signOut(){
 active=false
 forget()
 setDirty(false)
 location.reload()
}
$('logout').onclick=()=>{
 if($('finder').src&&!saving)return signOut()
 if(saving||moving)return
 if(history.state?.stock==='list'){
  moving='logout';history.back()
 }else signOut()
}
addEventListener('popstate',e=>{
 if(!active)return
 if($('running').open){history.pushState({stock:'list'},'');return}
 if(!moving&&!$('modal').open&&currentTab!=='inventory'&&e.state?.stock==='exit'){
  history.pushState({stock:'list'},'');selectTab('inventory');return
 }
 const action=moving
 moving=false
 if(action==='logout')return signOut()
 if($('confirmDialog').open){
  if(!saving)$('confirmDialog').close()
  if(e.state?.stock!=='list')history.pushState({stock:'list'},'')
  return
 }
 if($('modal').open){
  if(!discard()){history.pushState({stock:'product'},'');return}
  setDirty(false);$('modal').close()
 }
 if(e.state?.stock==='product')return backToList()
 if(e.state?.stock==='list')return
 if(!saving&&confirm('ออกจากระบบและออกจาก Stockroom หรือไม่?')){
  active=false;forget()
  $('home').hidden=true;$('gate').hidden=false
  history.back()
  setTimeout(()=>location.reload(),350)
 }else history.pushState({stock:'list'},'')
})
addEventListener('pagehide',()=>{if(active)$('home').hidden=true})
addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
async function restore(){
 // Restore the encrypted session on same-tab navigation and reloads; sessionStorage is cleared when the tab closes.
 const saved=JSON.parse(sessionStorage.getItem(sessionName)||'null')
 if(!saved)return
 slot=saved.slot
 meta=await storage(false)
 if(!meta||meta.owner!==saved.owner)throw Error()
 key=await crypto.subtle.importKey('raw',new Uint8Array(saved.secret),'AES-GCM',false,['encrypt','decrypt'])
 items=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:meta.iv},key,meta.cipher)))
 enterHome(saved.user)
}

request.onsuccess=async()=>{
 lock(true)
 db=request.result
 mode(false)
 try{await restore()}catch{forget();key=meta=null;items=[]}
 lock(false)
}
$('auth').onsubmit=async e=>{
 e.preventDefault()
 if(!db||$('enter').disabled)return
 lock(true)
 const user=$('user').value.trim(),pass=$('pass').value
 try{
 if(!user)throw Error('กรุณากรอกชื่อผู้ใช้')
 if(registering&&pass!==$('repeat').value)throw Error('รหัสผ่านทั้งสองช่องไม่ตรงกัน')
 const id='user-'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(user))),n=>n.toString(16).padStart(2,'0')).join('')
 // The old single-account vault has no username until its first successful login.
 const legacy=await storage(false,null,'data')
 if(registering&&legacy&&!legacy.owner)throw Error('พบคลังเดิม โปรดเข้าสู่ระบบด้วยบัญชีเดิมหนึ่งครั้งก่อนสร้างบัญชีเพิ่มเติม')
 slot=legacy&&(!legacy.owner||legacy.owner===id)?'data':id
 meta=slot==='data'?legacy:await storage(false)
 if(registering&&meta)throw Error('ชื่อผู้ใช้นี้มีอยู่แล้วในเบราว์เซอร์นี้')
 if(!registering&&!meta)throw Error('ไม่พบบัญชีนี้ในเบราว์เซอร์นี้ โปรดตรวจชื่อผู้ใช้หรือเลือกสร้างบัญชี')
 const salt=meta?.salt||bytes(16)
 const raw=await crypto.subtle.importKey('raw',enc.encode(JSON.stringify([user,pass])),'PBKDF2',false,['deriveBits'])
 const secret=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},raw,256))
 key=await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt','decrypt'])
 if(meta){items=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:meta.iv},key,meta.cipher)))
 if(slot==='data'&&!meta.owner){
  const tagged={...meta,owner:id,version:meta.version+1}
  await storage(true,tagged)
  meta=tagged
 }
 }
 else{meta={salt,owner:id};try{await persist([])}catch(err){meta=null;throw err}}
 try{sessionStorage.setItem(sessionName,JSON.stringify({slot,user,owner:id,secret:Array.from(secret)}))}catch{forget()}
 secret.fill(0)
 enterHome(user)
 toast(registering?'สร้างบัญชีสำเร็จ':'เข้าสู่ระบบสำเร็จ')
 }catch(err){$('message').textContent=err.name==='OperationError'?'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง':err.message}
 finally{lock(false)}
}

function node(tag,value){const n=document.createElement(tag);n.textContent=value;return n}
function normalizeFitment(value){return [...new Set(String(value||'').split(/\r?\n|;/).map(x=>x.trim()).filter(Boolean))].join('\n')}
function marketUnavailableReason(p,q){
 if(p.category===auto&&!p.pcl)return 'ยังประเมินความตรงรุ่นไม่ได้: กรุณาระบุยี่ห้อ รุ่น และปีรถในช่อง PCL ก่อนตรวจราคา';
 if(!itemId(q.ebay))return 'ยังไม่ได้เชื่อมลิงก์ eBay จึงไม่มีข้อมูลประกาศสำหรับเปรียบเทียบ';
 if(p.category===auto&&!p.mpn)return 'ยังยืนยันความตรงรุ่นไม่ได้: ไม่พบ MPN ที่ใช้ตรวจสอบร่วมกับข้อมูลรุ่นรถ กรุณาเพิ่ม MPN หรือรายละเอียดจากผู้ผลิต';
 return 'ไม่พบประกาศที่มีข้อมูลจำเพาะตรงกันเพียงพอสำหรับคำนวณราคากลาง ตรวจสอบชื่อสินค้า, MPN, รุ่นรถ และข้อมูลจำเพาะในประกาศ eBay';
}
function picture(p){if(!p.image){const n=node('div','ไม่มีรูปสินค้า');n.className='blank';return n}
 const img=new Image();img.onerror=()=>img.replaceWith(picture({...p,image:''}));img.src=p.image;img.alt=p.product;return img}
function render(){
 if(active)drawSummary()
 const f=$('filter'),old=f.value,categories=[...new Set(items.map(p=>p.category))]
 f.replaceChildren(new Option('ทุกหมวดหมู่',''),...categories.map(c=>new Option(c,c)))
 if(categories.includes(old))f.value=old
 $('cats').replaceChildren(...[...new Set([auto,'ทั่วไป','อิเล็กทรอนิกส์',...categories])].map(c=>new Option(c,c)))
 const query=$('search').value.trim().toLowerCase()
 const list=items.filter(p=>(!f.value||f.value===p.category)&&fields.some(k=>String(p[k]??'').toLowerCase().includes(query)))
 const val=p=>sortKey==='median'?pricing.report(p.pricing||{})?.median:['cost','sale'].includes(sortKey)?p.pricing?.[sortKey]:p[sortKey]
 if(sortKey)list.sort((a,b)=>{
  const x=val(a),y=val(b)
  if(x==null||x==='')return y==null||y===''?0:1
  if(y==null||y==='')return -1
  return sortDirection*(typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'th',{numeric:true,sensitivity:'base'}))
 })
 document.querySelectorAll('th[data-sort]').forEach(th=>{
  const active=th.dataset.sort===sortKey
  th.setAttribute('aria-sort',active?(sortDirection===1?'ascending':'descending'):'none')
  th.querySelector('span').textContent=active?(sortDirection===1?'↑':'↓'):'↕'
 })
 const pages=Math.max(1,Math.ceil(list.length/pageSize));page=Math.min(Math.max(1,page),pages)
 const start=(page-1)*pageSize,visible=list.slice(start,start+pageSize)
 $('count').textContent=list.length+' รายการ'+(list.length!==items.length?' จาก '+items.length+' ทั้งหมด':'')
 $('empty').hidden=!!list.length
 $('emptyTitle').textContent=items.length?'ไม่พบสินค้าที่ตรงกับการค้นหา':'ยังไม่มีสินค้า'
 $('emptyText').textContent=items.length?'ลองเปลี่ยนคำค้นหาหรือล้างตัวกรอง':'เพิ่มสินค้าเพื่อเริ่มจัดการคลังของคุณ'
 $('emptyAction').textContent=items.length?'ล้างตัวกรอง':'＋ เพิ่มสินค้า'
 $('emptyAction').onclick=items.length?resetFilters:()=>edit(null)
 $('resetFilters').hidden=!query&&!f.value
 $('pageRange').textContent=list.length?'แสดง '+(start+1)+'–'+(start+visible.length)+' จาก '+list.length+' รายการ':'0 รายการ'
 $('pageIndex').textContent=page+' / '+pages
 $('prevPage').disabled=page<=1;$('nextPage').disabled=page>=pages
 $('grid').replaceChildren(...visible.map(p=>{
  const tr=node('tr','')
  const q=p.pricing||{},r=pricing.report(q),title=node('td',''),category=node('td',''),status=node('td',''),actions=node('td',''),photo=node('td','')
  photo.append(picture(p))
 const balance=node('button',p.moves?.length?'เหลือ '+p.moves.at(-1).after+' ชิ้น':'ตั้งยอดเริ่มต้น');balance.className='text-button';balance.onclick=()=>openMove(p);category.append(balance)
  title.append(node('h3',p.product),node('small','SKU '+p.sku));if(pricing.itemId(q.ebay))title.append(listingLink(q))
  category.append(node('span',p.category),node('small','MPN '+(p.mpn||'—')))
  status.className='rating'
  const label=node('span',r?.label||'ยังไม่ประเมิน')
  label.className='status-tag '+(!r||q.sale==null?'neutral':r.high?'expensive':'competitive')
  status.append(label)
  if(r)status.append(node('small',r.delta.replace('ราคากลาง','ตลาด')+(r.tentative?' · เบื้องต้น':'')))
  const amounts=[q.cost,q.sale,r?.median].map(v=>{const td=node('td',pricing.money(v));td.className='numeric'+(v==null?' missing':'');return td})
  actions.className='actions'
  for(const [label,action] of [['ดูข้อมูล',()=>view(p)],['แก้ไข',()=>edit(p)],['ลบ',()=>askDelete(p)]]){
   const b=node('button',label);b.type='button';b.onclick=action;b.className='text-button'+(label==='ลบ'?' danger':'');b.setAttribute('aria-label',label+' '+p.product);actions.append(b)
  }
  tr.append(photo,title,category,...amounts,status,actions)
  return tr
 }))
}
$('search').oninput=$('filter').onchange=()=>{page=1;render()}
$('resetFilters').onclick=resetFilters
$('pageSize').onchange=()=>{pageSize=Number($('pageSize').value);page=1;render()}
$('prevPage').onclick=()=>{page--;render()}
$('nextPage').onclick=()=>{page++;render()}
document.querySelectorAll('.sort').forEach(b=>b.onclick=()=>{const k=b.dataset.key;sortDirection=sortKey===k?-sortDirection:1;sortKey=k;page=1;render()})
function askDelete(p){
 if(p.moves?.length)return toast('สินค้ามีประวัติสต๊อก จึงลบไม่ได้',true)
 pendingDelete=p;$('confirmText').textContent='ต้องการลบ “'+p.product+'” (SKU '+p.sku+') ออกจากคลังหรือไม่? ไม่สามารถย้อนกลับได้'
 $('confirmDialog').showModal();$('confirmCancel').focus()
}
$('confirmCancel').onclick=()=>$('confirmDialog').close()
$('confirmDialog').addEventListener('close',()=>{pendingDelete=null})
$('confirmDelete').onclick=async()=>{
 if(!pendingDelete||saving)return
 saving=true;$('confirmDelete').disabled=$('confirmCancel').disabled=true
 $('confirmDelete').textContent='กำลังลบ…'
 try{await persist(items.filter(i=>i!==pendingDelete));$('confirmDialog').close();render();toast('ลบสินค้าสำเร็จ')}catch(err){$('confirmDialog').close();toast(err.message,true)}
 finally{saving=false;$('confirmDelete').textContent='ลบสินค้า';$('confirmDelete').disabled=$('confirmCancel').disabled=false}
}
$('confirmDialog').addEventListener('cancel',e=>{if(saving)e.preventDefault()})
function show(editingMode){
 $('editor').hidden=!editingMode;$('viewer').hidden=editingMode
 $('modal').setAttribute('aria-labelledby',editingMode?'title':'detailTitle')
 if(!$('modal').open){
  history.pushState({stock:'product'},'')
  $('modal').showModal()
 }
 setDirty(false)
 $('modal').scrollTop=0
 if(editingMode)$('product').focus();else $('closeView').focus()
}
function listingLink(q){
 const link=node('a','เปิด eBay ↗')
 link.href=q.ebay;link.target='_blank';link.rel='noopener'
 return link
}
function view(p){
 const q=p.pricing||{}, {report,money,signed,itemId}=pricing,r=report(q)
 const left=node('div',''),right=node('div','')
 right.className='prices'
 $('detail').replaceChildren(left,right)
 const detailTitle=node('h2',p.product);detailTitle.id='detailTitle';left.append(detailTitle,picture(p))
 function line(parent,label,value,css=''){
 const row=node('div','');row.className='fact'
 const amount=node('b',value);amount.className=css;row.append(node('span',label),amount);parent.append(row)
 }
 fields.slice(1).forEach((k,i)=>{
 if(!p[k]||k==='pcl'&&p.category!==auto)return
 line(left,['SKU','หมวดหมู่','รุ่นรถ (PCL)','รายละเอียด','Tag','MPN','UPC'][i],p[k])
 })
 right.append(node('h2','ราคาและการประเมิน'))
 line(right,'ราคาทุน (USD)',money(q.cost),q.cost==null?'price-muted':'')
 line(right,'ราคาขาย (USD)',money(q.sale),q.sale==null?'price-muted':'price-primary')
 if(q.sale!=null&&q.cost!=null)line(right,'ส่วนต่างก่อนหักค่าใช้จ่าย',signed(q.sale-q.cost),q.sale>q.cost?'positive':q.sale<q.cost?'negative':'')
 const head=node('div','วิเคราะห์ราคาตลาด');head.className='analysisHead'
 if(itemId(q.ebay))head.append(listingLink(q))
 right.append(head)
 if(p.category===auto&&!p.pcl){const note=node('p','ยังไม่ได้ระบุรุ่นรถและปีที่รองรับ จึงยังยืนยันความตรงรุ่นของอะไหล่ไม่ได้');note.className='market-basis';right.append(note)}
 if(r){
 const delta=node('div',r.delta.replace('ราคากลาง','ตลาด')||r.label)
 delta.className='headline '+(q.sale==null?'neutral':r.high?'expensive':'competitive');right.append(delta)
 if(q.sale!=null){
 const verdict=node('div',r.label)
 verdict.className='outcome '+(r.high?'expensive':'competitive');right.append(verdict)
 }
 line(right,'ราคากลางตลาด',money(r.median),'price-reference')
 if(q.sale!=null)line(right,'ส่วนต่างจากตลาด',signed(q.sale-r.median),r.high?'market-warning':q.sale<r.median?'market-positive':'')
 const basis=node('p',(r.tentative?'ผลเบื้องต้น · ':'')+r.basis);basis.className='market-basis';right.append(basis)
 const when=q.manual?.trim()?q.manualTime:q.market?.reference?.checked||q.market?.time
 right.append(node('small','eBay US · '+(when?new Date(when).toLocaleString('th-TH')+' · ':'')+'ไม่รวมค่าส่งและภาษี'))
 }else right.append(node('p',marketUnavailableReason(p,q)))
 $('change').onclick=()=>edit(p)
 show(false)
}
$('category').oninput=()=>$('cars').hidden=$('category').value.trim()!==auto
$('thumb').onerror=()=>{if(!$('preview').hidden){$('preview').hidden=true;toast('โหลดรูปไม่ได้ กรุณาอัปโหลดรูปเอง',true)}}
function preview(src){$('preview').hidden=!src;$('thumb').src=src||''}
function edit(p,draft){
 editing=p;$('editor').reset();$('warning').textContent='';$('title').textContent=p?'แก้ไขสินค้า':'เพิ่มสินค้า'
 fields.forEach(k=>$(k).removeAttribute('aria-invalid'));pricing.open(draft||p)
 const seed=draft||p;fields.forEach(k=>$(k).value=seed?.[k]||'');$('category').oninput();preview(seed?.image);show(true);if(draft)setDirty(true)
}
$('add').onclick=()=>edit(null)
$('closeView').onclick=$('cancel').onclick=()=>{if(discard())closeProduct()}
$('clearPhoto').onclick=()=>{$('photo').value='';preview('')}
$('photo').onchange=()=>{
 const f=$('photo').files[0];if(!f)return
 if(f.size>5242880||!['image/jpeg','image/png','image/webp'].includes(f.type)){$('warning').textContent='โปรดเลือกรูป PNG, JPEG หรือ WebP ขนาดไม่เกิน 5 MB';$('photo').value='';return}
 $('warning').textContent=''
 const r=new FileReader();$('save').disabled=true
 r.onload=()=>{if($('photo').files[0]===f)preview(r.result)}
 r.onerror=()=>$('warning').textContent='ไม่สามารถอ่านไฟล์รูปภาพได้ กรุณาลองใหม่';r.onloadend=()=>$('save').disabled=false;r.readAsDataURL(f)
}
$('editor').onsubmit=async e=>{
 e.preventDefault();if(saving||$('save').disabled)return;$('warning').textContent='';const p=Object.fromEntries(fields.map(k=>[k,$(k).value.trim()]))
 if(p.category!==auto)p.pcl='';else p.pcl=normalizeFitment(p.pcl)
 p.image=$('preview').hidden?'':$('thumb').src
 try{
 p.pricing=pricing.read()
 if(!p.product||!p.sku||!p.category)throw Error('กรอกข้อมูลที่มีเครื่องหมาย * ให้ครบ')
 if(items.some(i=>i!==editing&&i.sku.toLowerCase()===p.sku.toLowerCase())){$('sku').setAttribute('aria-invalid','true');$('sku').focus();throw Error('SKU นี้มีอยู่แล้ว กรุณาใช้ SKU ที่ไม่ซ้ำ')}
 saving=true;$('save').disabled=$('cancel').disabled=$('dismiss').disabled=true;$('save').textContent='กำลังบันทึก…'
 const wasEditing=!!editing
 if(editing)Object.assign(p,{moves:editing.moves,minimum:editing.minimum})
 await persist([p,...items.filter(i=>i!==editing)])
 page=1;$('filter').value=$('search').value='';render();closeProduct();toast(wasEditing?'แก้ไขสินค้าสำเร็จ':'เพิ่มสินค้าสำเร็จ')
 }catch(err){$('warning').textContent=err.message}finally{saving=false;$('save').disabled=$('cancel').disabled=$('dismiss').disabled=false;$('save').textContent='บันทึกสินค้า'}
}
$('modal').addEventListener('close',()=>pricing.close())
$('modal').addEventListener('cancel',e=>{e.preventDefault();if(discard())closeProduct()})
$('sku').addEventListener('input',()=>{$('sku').removeAttribute('aria-invalid');$('warning').textContent=''})
$('dismiss').onclick=$('cancel').onclick

let currentTab='inventory'
function applyBand(){
 // Fixed system-wide competitive price threshold: +/-5%.
 window.stockBand=5
}
function selectTab(tab){
 currentTab=tab
 if(tab==='sources')$('refOpen').setAttribute('aria-current','page')
 else $('refOpen').removeAttribute('aria-current')
 if(tab==='stock')drawStock()
 for(const id of ['inventory','overview','analysis','stock','sources'])$(id).hidden=id!==tab
 for(const b of $('modules').children){
  if(b.dataset.tab===tab)b.setAttribute('aria-current','page')
  else b.removeAttribute('aria-current')
 }
 const lookup=['find','recent'].includes(tab)
 $('finderPane').hidden=!lookup
 if(lookup){
  const frame=$('finder')
  const path='/lookup?embedded=1&page='+(tab==='find'?'search':'history')
  if(!frame.src){frame.name=meta.owner;frame.contentWindow.name=meta.owner;frame.src=path}
  else if(tab==='recent'||frame.contentWindow.location.search.includes('page=history'))frame.contentWindow.location.replace(path)
 }
 if(tab==='analysis'||tab==='overview')drawSummary()
 window.scrollTo(0,0)
}
$('home').append($('siteFoot'))
let lastWorkTab='inventory'
$('aboutOpen').onclick=()=>$('aboutBox').showModal()
$('refOpen').onclick=()=>{
 if(currentTab!=='sources')lastWorkTab=currentTab
 selectTab('sources')
 $('refTitle').focus({preventScroll:true})
}
$('returnSources').onclick=()=>selectTab(lastWorkTab)
for(const button of $('modules').children)button.onclick=()=>selectTab(button.dataset.tab)
$('startFind').onclick=()=>selectTab('find')
function drawSummary(){
 const all=items.map(p=>({p,q:p.pricing||{},r:pricing.report(p.pricing||{})}))
 const rated=all.filter(x=>x.r&&x.q.sale!=null)
 const high=rated.filter(x=>x.r.high)
 const total=k=>{
  const list=all.filter(x=>x.q[k]!=null)
  return list.length?pricing.money(list.reduce((s,x)=>s+x.q[k],0)):'—'
 }
 $('stats').replaceChildren(...[['สินค้า (SKU)',items.length],['ทุนรวม',total('cost')],['ราคาขายรวม',total('sale')],['แข่งขันได้หรือถูกกว่า',rated.length-high.length],['สูงกว่าตลาด',high.length],['ยังประเมินไม่ได้',items.length-rated.length]].map(([label,value])=>{
  const box=node('div','');box.className='panel';box.append(node('span',label),node('b',value));return box
 }))
 $('insights').replaceChildren(node('p','ยอดรวมคิดอย่างละ 1 หน่วยต่อ SKU เฉพาะรายการที่มีราคา'),node('h2','สินค้าที่ราคาสูงกว่าตลาด'))
 function row({p,q,r}){
  const line=node('div','');line.className='review'
  const title=node('div','');title.append(node('b',p.product),node('small',p.sku))
  const info=node('div',r?.label||'ยังประเมินไม่ได้')
  info.className=q.sale!=null&&r?r.high?'negative':'positive':''
  info.append(node('small',r?[r.delta,r.basis].filter(Boolean).join(' · '):'ตรวจสอบลิงก์และข้อมูลราคา'))
  const btn=node('button','ดูข้อมูล');btn.onclick=()=>view(p)
  line.append(title,node('span','ขาย '+pricing.money(q.sale)),node('span','ราคากลาง '+pricing.money(r?.median)),info,btn)
  return line
 }
 $('insights').append(...(high.length?high.map(row):[node('p','ยังไม่มีรายการที่สูงกว่าเกณฑ์')]))
 $('checks').replaceChildren(...(all.length?all.map(row):[node('p','ยังไม่มีสินค้าในคลัง')]))
 $('batch').disabled=!all.some(x=>pricing.itemId(x.q.ebay)&&!x.q.manual?.trim())
}
function stockQuote(data,id){
 if(String(data.id)!==id||data.market!=='EBAY_US')throw Error('ข้อมูลประกาศไม่ตรงกับลิงก์')
 const stats=data.autoMarketStats, fit=stats?.identity, m=stats?.active?.median
 const output={lookup:true,title:data.title,rows:[],listed:data.price?.currency==='USD'?Number(data.price.value):null}
 if(!fit?.complete||!m||m.currency!=='USD'||!(Number(m.observedMedian)>0))return output
 output.fit=[fit.make,fit.model,fit.years?.join(', '),fit.type,fit.side].filter(Boolean).join(' · ')
 output.reference={price:Number(m.observedMedian),count:Number(m.sampleSize),ready:m.status==='ready'&&m.sampleSize>=(m.minimumSampleSize||5),confidence:m.priceConfidence,checked:m.checkedAt,min:m.min,max:m.max}
 for(const x of stats.active.items||[]){
  if(String(x.id)!==id&&/^\d{9,15}$/.test(x.id)&&x.price?.currency==='USD'&&+x.price.value>0)
   output.rows.push({id:String(x.id),title:x.title,price:+x.price.value})
 }
 return output
}
window.addEventListener('message',e=>{
 if(!active||e.origin!==location.origin||e.source!==$('finder').contentWindow||$('finderPane').hidden||e.data?.type!=='stock-import'||$('modal').open)return
 const x=e.data.item
 if(!/^\d{9,15}$/.test(x?.id)||typeof x.title!=='string')return
 const existing=items.find(p=>pricing.itemId(p.pricing?.ebay)===String(x.id))
 if(existing){view(existing);toast('มีประกาศนี้ในคลังแล้ว');return}
 const aspect=name=>x.localizedAspects?.find(a=>name.test(a.name))?.value||''
 const fit=x.autoMarketStats?.identity
 const photo=x.image?.match(/^https:\/\/i\.ebayimg\.com\/images\/g\/([\w~-]+)\//)
 const draft={product:x.title,sku:'EBAY-'+x.id,category:fit?.complete||x.autoMarketStats?auto:'ทั่วไป',
 pcl:[fit?.make,fit?.model,fit?.years?.join(', ')].filter(Boolean).join(' '),
 mpn:aspect(/^(mpn|manufacturer part number)$/i),upc:aspect(/^upc$/i),
 description:typeof x.description==='string'?x.description.slice(0,8000):'',
 image:photo?'/photo?key='+photo[1]:'',
 pricing:{ebay:'https://www.ebay.com/itm/'+x.id}}
 if(x.price?.currency==='USD'&&Number(x.price.value)>0)draft.pricing.sale=Number(x.price.value)
 if(x.market==='EBAY_US'&&x.autoMarketStats){
  draft.pricing.market={...stockQuote(x,String(x.id)),time:Date.now()}
 }
 selectTab('inventory');edit(null,draft)
 toast('ตรวจข้อมูล กรอกต้นทุนและยืนยันราคาขาย USD ก่อนบันทึก')
})
$('batch').onclick=async()=>{
 if(saving)return
 const queue=items.filter(p=>pricing.itemId(p.pricing?.ebay)&&!p.pricing.manual?.trim())
 if(!queue.length)return
 const controller=new AbortController(),updates=new Map()
 saving=true
 $('running').showModal()
 $('running').oncancel=e=>{e.preventDefault();controller.abort()}
 $('stop').onclick=()=>controller.abort()
 let failed=0
 try{
  for(const p of queue){
   if(controller.signal.aborted)break
   $('progress').textContent=(updates.size+failed+1)+' / '+queue.length+' · '+p.product
   try{
    const response=await fetch('/market?id='+pricing.itemId(p.pricing.ebay),{headers:{'X-Stockroom':'1'},signal:controller.signal})
    const data=await response.json()
    if(!response.ok||data.error||!Array.isArray(data.rows))throw Error()
    updates.set(p,{...p,pricing:{...p.pricing,market:{...data,time:Date.now()}}})
   }catch{if(!controller.signal.aborted)failed++}
  }
  if(updates.size)await persist(items.map(p=>updates.get(p)||p))
  render();toast('อัปเดต '+updates.size+' รายการ · ไม่สำเร็จ '+failed+' · ข้าม '+(items.length-updates.size-failed))
 }catch(err){toast(err.message,true)}
 finally{saving=false;$('running').close()}
}
