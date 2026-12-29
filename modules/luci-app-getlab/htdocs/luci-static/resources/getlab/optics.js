'use strict';
'require baseclass';

const num=Number.isFinite;
function power(module,dir) {
 const d=module?.diagnostics||{}, key=dir+'_power';
 const db=x=>num(x)&&x>0?10*Math.log10(x):null;
 const value=num(d[key+'_dbm'])?d[key+'_dbm']:db(d[key+'_mw']);
 const t=module?.thresholds??d.thresholds??{};
 function limit(k) {
  const direct=t[key]?.[k]?.dbm??t[key+'_dbm']?.[k]??t[key]?.[k+'_dbm']??t[key+'_'+k+'_dbm']??t[k]?.[key+'_dbm'];
  const mw=t[key]?.[k]?.mw??t[key+'_mw']?.[k]??t[key]?.[k+'_mw']??t[key+'_'+k+'_mw']??t[k]?.[key+'_mw'];
  const short=k.endsWith('_alarm')?key+'_'+k.split('_')[0]:null;
  const alarm=short?t[short+'_dbm']:null;
  return num(direct)?direct:db(mw)??(num(alarm)?alarm:short?db(t[short+'_mw']):null)
   ??db(module?.extra?.[key+'_mw']?.[k]);
 }
 return {value,limits:['low_alarm','low_warning','high_warning','high_alarm'].map(limit)};
}

function scale({value,limits}) {
 const [low,a,b,high]=limits;
 const known=limits.filter(num);
 if(known.some((x,i)=>i && x<=known[i-1])) return {invalid:true};
 if(!num(low)||!num(high)) return null;
 const min=low-2,max=high+2;
 const pct=x=>100*(x-min)/(max-min);
 const bands=[];
 function add(from,to,color){bands.push({width:pct(to)-pct(from),color});}
 add(min,low,'red');
 if(num(a)) add(low,a,'yellow');
 add(a??low,b??high,num(a)&&num(b)?'green':'edge');
 if(num(b)) add(b,high,'yellow');
 add(high,max,'red');
 return {min,max,bands,marker:num(value)?pct(Math.min(max,Math.max(min,value))):null};
}

// Keep one snapshot for the current set of modules. Never persist identifiers.
function enrich(fetch) {
 let identity,expires=0,extra={};
 return async (sfp,now)=>{
  const rows=sfp?.result;
  if(!Array.isArray(rows)){identity=null;return sfp;}
  const missing=m=>['rx','tx'].some(dir=>power(m,dir).limits.includes(null));
  const targets=rows.filter(m=>m?.present===true && typeof m.iface==='string' && missing(m));
  const key=JSON.stringify(targets.map(m=>[m.iface,m.vendor_name,m.vendor_pn,m.vendor_sn,m.serial,m.thresholds]));
  if(key!==identity || now>=expires){
   identity=key;
   extra=targets.length?(await fetch()).result??{}:{};
   expires=now+(targets.some(m=>missing({...m,extra:extra[m.iface]}))?60000:300000);
  }
  return {...sfp,result:rows.map(m=>targets.includes(m)?{...m,extra:extra[m.iface]}:m)};
 };
}
return baseclass.extend({power,scale,enrich});
