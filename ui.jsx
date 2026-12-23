import React from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {ConfigProvider,Form,Input,Table,Statistic,Modal,Tag,DatePicker,Pagination,notification,Button} from 'antd'
import th from 'antd/locale/th_TH'
import dayjs from 'dayjs'
import 'dayjs/locale/th'
dayjs.locale('th')
const config={prefixCls:'sr',locale:th.default||th,theme:{token:{colorPrimary:'#d43608',colorLink:'#b82c08',borderRadius:8,fontFamily:'Stockroom Sans, Noto Sans Thai, Tahoma, sans-serif',controlHeight:38},components:{Table:{headerBg:'#f5f5f4',rowHoverBg:'#fff8f5'}}}}
const dom=id=>document.getElementById(id)
const roots=new Map()
function mount(id,child){
 if(!roots.has(id))roots.set(id,createRoot(dom(id)))
 flushSync(()=>roots.get(id).render(<ConfigProvider {...config}>{child}</ConfigProvider>))
}
let notify,form
function Services(){
 const [api,context]=notification.useNotification({maxCount:3,placement:'topRight'})
 notify=api
 return context
}
function Product(){
 const [f]=Form.useForm()
 form=f
 const cat=Form.useWatch('category',f)
 const field=(name,label,required=false,props={})=><Form.Item name={name} label={label} rules={required?[{required:true,whitespace:true,message:'กรุณากรอก'+label}]:[]}><Input {...props}/></Form.Item>
 return <Form component={false} layout="vertical" form={f}>
 {field('product','ชื่อสินค้า',true)}
 <div className="pair">{field('sku','SKU',true)}{field('category','หมวดหมู่สินค้า',true,{list:'cats',placeholder:'เลือกหรือพิมพ์หมวดหมู่'})}</div>
 <div id="cars" hidden={cat?.trim()!=='อะไหล่ยนต์'}><Form.Item label="รุ่นรถที่เข้ากันได้ (PCL)" name="pcl"><Input.TextArea rows={3} placeholder="หนึ่งรุ่นต่อบรรทัด"/></Form.Item></div>
 <Form.Item name="description" label="รายละเอียดสินค้า"><Input.TextArea rows={3}/></Form.Item>
 {field('tags','Tag',false,{placeholder:'คั่นแต่ละคำด้วยจุลภาค'})}
 <div className="pair">{field('mpn','MPN')}{field('upc','UPC')}</div>
 </Form>
}
function Paged({columns,data,empty,reset,width}){
 const [pager,set]=React.useState([1,10])
 const [current,size]=pager
 const page=Math.min(current,Math.ceil(data.length/size)||1)
 return <>
 <Table columns={columns} pagination={false} dataSource={data.slice((page-1)*size,page*size)} scroll={{x:width}} rowKey="key" locale={{emptyText:empty}}/>
 <Pager page={page} size={size} count={data.length} change={(n,s)=>set([s===size?n:1,s])}/>
 </>
}
function Pager({page,size,count,change}){
 return count?<Pagination responsive current={page} total={count} pageSize={size} pageSizeOptions={[10,20,50,100]} showSizeChanger showTotal={(n,r)=>r.join('–')+' จาก '+n+' รายการ'} onChange={change}/>:null
}
function cards(id,data){
 mount(id,data.map(([name,v,info])=><div className="panel" key={name}><Statistic title={name} value={v} formatter={()=>v}/>{info&&<small>{info}</small>}</div>))
}
const button=(name,action,danger=false)=><Button type="link" danger={danger} onClick={action}>{name}</Button>
function products({data,sort,dir,change,edit,view,remove,move,report,money,itemId,page,size,count,paginate}){
 const title=(s,k)=>k?<button type="button" className="srSort" onClick={()=>change(k)}>{s} {k===sort?dir===1?'↑':'↓':'↕'}</button>:s
 const col=(label,width,render,k,align)=>({title:title(label,k),width,render:(_,p)=>render(p),key:label,align})
 const columns=[
 col('รูป',78,p=>p.image?<img width="50" height="50" style={{objectFit:'contain'}} src={p.image} alt={p.product}/>:'—'),
 col('สินค้า / SKU',200,p=><><b>{p.product}</b><small>{p.sku}</small>{itemId(p.pricing?.ebay)&&<a target="_blank" rel="noreferrer" href={p.pricing.ebay}>เปิด eBay ↗</a>}</>,'product'),
 col('หมวดหมู่',160,p=><>{p.category}<small>MPN {p.mpn||'—'}</small>{button(p.moves?.length?'เหลือ '+p.moves.at(-1).after+' ชิ้น':'ตั้งยอดเริ่มต้น',()=>move(p))}</>,'category'),
 ...[['ทุน','cost'],['ขาย','sale'],['ตลาด','median']].map(([label,k])=>col(label,104,p=>money(k==='median'?report(p.pricing||{})?.median:p.pricing?.[k]),k,'right')),
 col('ผลประเมิน',185,p=>{const r=report(p.pricing||{});return <><Tag color={!r||p.pricing.sale==null?'default':r.high?'volcano':'green'}>{r?.label||'ยังไม่ประเมิน'}</Tag>{r&&<small>{r.delta}{r.tentative?' · เบื้องต้น':''}</small>}</>}),
 col('จัดการ',182,p=><>{button('ดูข้อมูล',()=>view(p))}{button('แก้ไข',()=>edit(p))}{button('ลบ',()=>remove(p),true)}</>)]
 mount('productTable',count?<><Table rowKey="sku" columns={columns} dataSource={data} pagination={false} scroll={{x:1117}}/><Pager page={page} size={size} count={count} change={paginate}/></>:null)
}
function balances(data,open,reset){
 const columns=[
 {title:'สินค้า / SKU',render:(_,r)=><><b>{r.p.product}</b><small>{r.p.sku} · ชั้น {r.shelf||'—'}</small></>},
 {title:'คงเหลือ (ชิ้น)',width:126,render:(_,r)=><b>{r.n??'—'}</b>},
 {title:'จุดสั่งซื้อ',width:105,render:(_,r)=>r.p.minimum??'—'},
 {title:'สถานะ',width:125,render:(_,r)=><Tag color={['','red','orange','green','default'][r.level]}>{r.status}</Tag>},
 {title:'จัดการ',width:156,render:(_,r)=><Button onClick={()=>open(r.p)}>{r.level===4?'ตั้งยอดเริ่มต้น':'รับ / จ่าย / นับ'}</Button>}]
 mount('balances',<Paged key={reset} data={data} columns={columns} width={730} empty="ไม่พบสินค้า"/>)
}
function ledger(headers,data,reset){
 const columns=headers.map((title,i)=>({title,width:[155,168,136,112,115,114,95,190,130][i],render:(_,r)=>i===8&&r.undo?<Button size="small" onClick={r.undo}>ย้อนรายการ</Button>:i===2?<Tag color={['รับเข้า','รับคืน'].includes(r.cells[i])?'green':['จ่ายออก','ชำรุด'].includes(r.cells[i])?'volcano':'default'}>{r.cells[i]}</Tag>:r.cells[i]}))
 mount('ledger',<Paged key={reset} data={data} columns={columns} width={1215} empty="ไม่มีรายการในช่วงนี้"/>)
}
function dates(value,change){
 mount('moveDay',<DatePicker.RangePicker format="DD/MM/YYYY" placeholder={['วันเริ่มต้น','วันสิ้นสุด']} value={value?.map(d=>dayjs(d))||null} onChange={v=>change(v?.map(d=>d.format('YYYY-MM-DD'))||null)} />)
}
function popup(id,open,canClose){
 const content=dom(id)
 mount(id+'Root',<Modal aria-label={id==='movement'?'จัดการสต๊อก':id==='bulk'?'รับหรือจ่ายหลายรายการ':'ย้อนรายการ'} title={null} open={open} width={id==='bulk'?640:480} forceRender footer={null} maskClosable={false} onCancel={()=>{if(canClose())popup(id,false,canClose)}}><div ref={el=>{if(el&&!el.contains(content)){el.appendChild(content);content.hidden=false}}}/></Modal>)
}
mount('toastRegion',<Services/>)
mount('productFields',<Product/>)
window.stockUI={products,balances,ledger,cards,dates,popup,
 load(seed){flushSync(()=>{form.setFieldsValue(Object.fromEntries(Object.keys(form.getFieldsValue()).map(k=>[k,seed?.[k]||''])))})},
 validate:()=>form.validateFields(),
 notify(message,error){notify[error?'error':'success']({message,duration:3})}}
