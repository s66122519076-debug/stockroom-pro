// Stockroom market adapter: exact/likely matches are kept separate from search results.
const fold = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const words = s => fold(s).split(/\s+/).filter(Boolean);
const ignored = new Set(['for','fits','fit','the','and','with','new','genuine','original','free','shipping','sale','replacement']);
const titleKey = s => words(s).filter(x=>!ignored.has(x)).sort().join(' ');
const aspect = (x, re) => (x.localizedAspects || x.cardAspects || []).find(a=>re.test(a.name))?.value;
const part = x => {
  const v = String(aspect(x,/^(mpn|manufacturer part number|oe\/oem part number|oem part number)$/i)||'').trim();
  return /^(unknown|unbranded|does not apply|n\/?a|none|not applicable)$/i.test(v)?'':v;
};
const isCard = x => Boolean(x.tcgIdentity || ['183454','261328','183050'].includes(String(x.categoryId)) || /trading cards|collectible card games/i.test(x.categoryPath||''));
const valid = (x, source) => /^\d{9,15}$/.test(String(x.id)) && String(x.id)!==String(source.id) && x.price?.currency==='USD' && Number.isFinite(+x.price.value) && +x.price.value>0 && (x.buyingOptions||[]).includes('FIXED_PRICE') && !(x.buyingOptions||[]).includes('AUCTION') && (!source.seller || source.seller!==x.seller);
const sameCondition = (a,b) => a.conditionId && b.conditionId ? String(a.conditionId)===String(b.conditionId) : Boolean(a.condition && b.condition && fold(a.condition)===fold(b.condition));
const distinct = arr => [...new Map([...arr].reverse().map(x=>[String(x.id),x])).values()];
const row = x => ({id:String(x.id),title:x.title,price:+x.price.value});
export function queriesFor(source){
  const fit=source.autoMarketStats?.identity;
  const title=String(source.title||'').trim();
  const mpn=part(source);
  const brand=aspect(source,/^brand$/i)||'';
  return [...new Set([
    mpn && [brand,mpn].filter(Boolean).join(' '),
    fit?.complete && [fit.make,fit.model,fit.type].join(' '),
    title,
    !isCard(source) && words(title).filter(x=>!ignored.has(x)).slice(0,8).join(' ')
  ].filter(x=>typeof x==='string' && x.trim().length>=2).map(x=>x.slice(0,120)))].slice(0,4);
}
export function quote(source,candidates, failed=0){
  const matches = new Set((source.autoMarketStats?.active?.items||[]).map(x=>String(x.id)));
  const eligible=distinct(candidates).filter(x=>valid(x,source));
  const exact=eligible.filter(x=>{
    if (!sameCondition(source,x)) return false;
    if (source.itemGroupType || x.itemGroupType) return false;
    if (isCard(source)) return Boolean(source.tcgMarketKey && x.tcgMarketKey===source.tcgMarketKey);
    // Only identical meaningful title tokens are used as a preliminary estimate;
    // never combine different years, numbers, sizes, sides or quantities by similarity.
    const key=titleKey(source.title);
    const sameTitle=words(key).length>=3 && key===titleKey(x.title);
    const sourcePart=part(source), otherPart=part(x);
    const samePart=Boolean(sourcePart && otherPart && fold(sourcePart)===fold(otherPart));
    const sourceBrand=aspect(source,/^brand$/i), otherBrand=aspect(x,/^brand$/i);
    if(sourcePart && otherPart && !samePart) return false;
    if(sourceBrand && otherBrand && fold(sourceBrand)!==fold(otherBrand)) return false;
    return sameTitle || (samePart && sourceBrand && otherBrand && fold(sourceBrand)===fold(otherBrand) && matches.has(String(x.id)));
  });
  const rows=exact.map(row).sort((a,b)=>a.price-b.price);
  const related=eligible.filter(x=>!exact.includes(x)).slice(0,20).map(row);
  const n=rows.length, prices=rows.map(x=>x.price);
  const median=n?(prices[Math.floor((n-1)/2)]+prices[Math.floor(n/2)])/2:null;
  const result={lookup:true,title:source.title,listed:source.price?.currency==='USD'?+source.price.value:null,rows,related,screened:eligible.length,failed,fit:source.autoMarketStats?.identity?.complete?[source.autoMarketStats.identity.make,source.autoMarketStats.identity.model,source.autoMarketStats.identity.type].join(' · '):''};
  if(n) result.reference={price:median,count:n,ready:false,confidence:'Low',checked:new Date().toISOString(),min:prices[0],max:prices[n-1]};
  result.reason = n?'ราคาประเมินเบื้องต้นจากประกาศที่ชื่อหรือรหัสสินค้าและสภาพตรงกัน ยังต้องตรวจสอบรุ่นและรายละเอียดสินค้า': eligible.length?'พบประกาศใกล้เคียง '+eligible.length+' รายการ แต่ยังยืนยันว่าตรงรุ่นและสภาพไม่ได้ จึงไม่นำมาคำนวณอัตโนมัติ':failed?'ค้นหาราคาได้ไม่ครบ กรุณาตรวจใหม่':'ไม่พบประกาศขายราคา Fixed Price ที่ใช้เปรียบเทียบได้';
  return result;
}
export async function stockLookup(id,base,fetcher=fetch){
  async function request(path,params){
    const res=await fetcher(base+path+'?'+new URLSearchParams(params),{signal:AbortSignal.timeout(path==='/api/listing'?75000:20000),redirect:'error'});
    const data=await res.json();
    if(!res.ok||data.error) throw Error(data.error||'Lookup HTTP '+res.status);
    return data;
  }
  const source=await request('/api/listing',{input:id,market:'EBAY_US'});
  if(String(source.id)!==id || source.market!=='EBAY_US') throw Error('ข้อมูลประกาศไม่ตรงกับลิงก์');
  const candidates=[...(source.autoMarketStats?.active?.items||[]),...(source.autoMarketStats?.related?.items||[])];
  const results=await Promise.allSettled(queriesFor(source).map(q=>request('/api/search',{q,market:'EBAY_US',...(source.categoryId?{categoryId:String(source.categoryId)}:{})})));
  for(const r of results) if(r.status==='fulfilled') candidates.push(...(r.value.items||[]));
  const failed=results.filter(r=>r.status==='rejected').length;
  const output=quote(source,candidates,failed);
  if(failed===results.length && !candidates.length && results.length) throw Error('ค้นหาคู่แข่งไม่สำเร็จ: '+results[0].reason.message);
  return output;
}
