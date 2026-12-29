'use strict';
'require baseclass';

const num = Number.isFinite;
const obj = x => x && typeof x === 'object' && !Array.isArray(x);
const arr = x => Array.isArray(x) ? x : [];
const str = x => typeof x === 'string' ? x : '';
const fixed = (x,n=1) => num(x) ? x.toFixed(n) : '—';
const pct = (x,total) => num(x) && num(total) && total>0 && x>=0 && x<=total ? 100*x/total : null;

function cpu(now,old) {
 if (!Array.isArray(now) || now.length<4 || now.length!==old?.length) return null;
 const diff=now.slice(0,8).map((n,i)=>num(n)&&num(old[i]) ? n-old[i] : -1);
 if (diff.some(n=>n<0)) return null;
 const total=diff.reduce((a,b)=>a+b,0);
 return pct(total-diff[3]-(diff[4]||0),total);
}
function rate(a,b,seconds) {
 return num(a)&&num(b)&&a>=b&&b>=0&&seconds>0 ? (a-b)*8/seconds : null;
}
function wan(routes,devices) {
 const choices=[];
 for (const i of arr(routes?.interface)) {
  if (i?.up!==true) continue;
  const name=[i.l3_device,i.device].find(n=>str(n)&&Object.hasOwn(devices,n)&&obj(devices[n]));
  if (!name) continue;
  for (const r of arr(i.route)) {
   if (!r || !['0.0.0.0','::'].includes(r.target) || ![0,'0'].includes(r.mask)) continue;
   if (r.table && !['main','254',254].includes(r.table)) continue;
   const metric=r.metric??i.metric;
   choices.push({name,v6:r.target==='::',metric:num(metric)?metric:0});
  }
 }
 return choices.sort((a,b)=>a.v6-b.v6||a.metric-b.metric)[0]?.name;
}
function unit(value,bytes=false) {
 const scale=bytes?1024:1000;
 const units=bytes?['B','KiB','MiB','GiB','TiB','PiB']:
  [_('bit/s','getlab'),_('kbit/s','getlab'),_('Mbit/s','getlab'),_('Gbit/s','getlab'),_('Tbit/s','getlab')];
 let i=0;
 while (value>=scale && i<units.length-1) {value/=scale;i++;}
 return [scale**i,units[i]];
}
function format(value,bytes=false) {
 if (!num(value)||value<0) return '—';
 const [scale,suffix]=unit(value,bytes);
 const n=value/scale;
 return Number(n.toFixed(n>=100?0:n>=10?1:2))+' '+suffix;
}
class Ring {
 constructor(){this.buffer=new Array(181);this.index=0;this.length=0;}
 push(point){
  this.buffer[this.index]=point;
  this.index=(this.index+1)%181;
  this.length=Math.min(181,this.length+1);
 }
 points(minutes=15){
  const result=[];
  const end=this.buffer[(this.index+180)%181]?.t;
  for(let i=this.length;i>0;i--){
   const p=this.buffer[(this.index+181-i)%181];
   if(end-p.t<=Math.min(minutes,15)*60000) result.push(p);
  }
  return result;
 }
}
// Accept the complete board inventory or fall back as a unit.
function builtinPorts(reply){
 const rows=arr(reply?.result);
 if(!rows.length || !rows.every(row=>obj(row) && /^[^\s/:\x00-\x1f]{1,15}$/.test(str(row.device)) &&
    row.device!=='.' && row.device!=='..')) return null;
 return [...new Set(rows.map(row=>row.device))];
}

function connector(type,module){
 const port=str(type).toLowerCase();
 if(module?.present===true){
  const c=str(module.connector).trim();
  if(/\brj[ -]?45\b/i.test(c)) return 'copper';
  if(/\bsc\b/i.test(c)) return 'sc';
  if(/\blc\b/i.test(c)&&/duplex/i.test(c)) return 'lc';
  return 'sfp';
 }
 if(/^(rj45|twisted pair|tp)$/.test(port)) return 'rj45';
 if(module?.present===false) return 'empty';
 return port==='fibre'?'fibre':/^sfp\+?$/.test(port)?'sfp':'unknown';
}

function sensorRows(input,modules){
 const rows=[], zones=new Map();
 for(const s of input){
  const row={...s,source:[s.chip,s.label,s.id].filter(Boolean).join(' · ')};
  const key=s.kind==='temp'&&s.zone;
  if(key && zones.has(key)){
   const old=zones.get(key);
   if(/^thermal_zone/.test(old.id)!==/^thermal_zone/.test(s.id)){
    const source=old.source+' / '+row.source;
    if(/^hwmon/.test(s.id)) Object.assign(old,row);
    old.source=source;
    continue;
   }
  }
  if(key) zones.set(key,row);
  rows.push(row);
 }
 for(const m of modules){
  const value=m.diagnostics?.temperature_c;
  if(!num(value)||!str(m.iface)) continue;
  const matches=rows.filter(s=>s.kind==='temp'&&s.iface===m.iface&&/^sfp/i.test(str(s.chip)));
  if(matches.length===1) matches[0].source+=' / SFP · '+m.iface;
  else rows.push({chip:'SFP',iface:m.iface,source:'SFP · '+m.iface,kind:'temp',value});
 }
 let phy=0;
 for(const r of rows){
  const chip=str(r.chip);
  r.title=/^sfp/i.test(chip)?'SFP · '+(str(r.iface).toUpperCase()||chip):
   /mdio|^phy/i.test(chip)?'PHY '+(++phy):
   /cpu|x86_pkg|tctl/i.test(chip)?'CPU':
   r.kind==='pwm'||r.kind==='fan'?_('System Fan','getlab'):
   [chip,r.label].filter(Boolean).join(' · ');
 }
 return rows;
}

function create(){
 let old={},previousTime;
 const history=new Map(),system=new Ring();
 return (raw,t=performance.now(),time=Date.now())=>{
  const {sys={},metrics={},physical={},sfp,device={},descriptions}=raw;
  const devices=obj(raw.dev)?raw.dev:{};
  const names=Object.keys(devices).filter(n=>obj(devices[n])&&devices[n].type!==772).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  const builtin=builtinPorts(raw.builtin);
  const fallback=new Set(arr(physical?.result).filter(n=>str(n)));
  const modules=arr(sfp?.result).filter(m=>m?.present===true);
  function describe(name,d){
   const link=d.link||{},stats=d.stats||{};
   const type=physical?.connectors?.[name]??d.connector??link.port;
   const module=arr(sfp?.result).find(m=>m?.iface===name);
   return {name,d,link,stats,connector:connector(type,module),label:descriptions?.get(name)};
  }
  const links=new Map();
  const elapsed=(t-previousTime)/1000;
  for(const name of names){
   const d=devices[name],stats=d.stats||{},link=d.link||{};
   const prev=old.devices?.[name]?.ifindex===d.ifindex?old.devices?.[name]?.stats:null;
   const rx=rate(stats.rx_bytes,prev?.rx_bytes,elapsed);
   const tx=rate(stats.tx_bytes,prev?.tx_bytes,elapsed);
   if(!history.has(name)||old.devices?.[name]?.ifindex!==d.ifindex) history.set(name,new Ring());
   history.get(name).push({t,time,rx,tx});
   const speed=link.carrier===true&&num(link.speed)&&link.speed>0&&link.speed<4294967295?link.speed:null;
   const utilization=num(rx)&&num(tx)&&speed?Math.min(100,Math.max(rx,tx)/speed/10000):null;
   const changes={};
   for(const key of ['errors','dropped']){
    changes[key]=['rx','tx'].reduce((sum,dir)=>{
     const k=dir+'_'+key;
     return sum+(num(prev?.[k])&&num(stats[k])?Math.max(0,stats[k]-prev[k]):0);
    },0);
   }
   links.set(name,{...describe(name,d),speed,rx,tx,utilization,changes});
  }
  const ports=builtin ? builtin.map(name=>links.get(name)??describe(name,{})) :
   [...links.values()].filter(({name,d})=>fallback.has(name)&&!d.bridge&&!d.wireless&&!d.virtual&&
    (d.type==null||d.type===1)&&(d.devtype==null||['ethernet','dsa'].includes(d.devtype)));
  for(const k of history.keys()) if(!links.has(k)) history.delete(k);
  const sensors=sensorRows(arr(metrics.sensors).filter(s=>num(s?.value)&&['fan','pwm','temp'].includes(s.kind)),modules);
  const temp=sensors.find(s=>s.kind==='temp'&&/cpu|k10temp|coretemp|x86_pkg|tctl/i.test(str(s.chip)+' '+str(s.label)))?.value;
  const ram=sys.memory||{},disk=metrics.storage||{};
  function usage(total,free){
   const percent=pct(free,total);
   return percent==null?{}:{total,used:total-free,percent:100-percent};
  }
  const memory=usage(ram.total,metrics.available??ram.available);
  const storage=usage(disk.total,disk.free);
  const load=cpu(metrics.cpu,old.cpuTicks);
  system.push({t,time,cpu:load,ram:memory.percent,temp});
  old={devices,cpuTicks:metrics.cpu}; previousTime=t;
  return {device,sys,metrics,memory,storage,load,temp,sensors,system,history,links,time,
   wan:wan(raw.routes,devices),ports,
   modules,hidden:sfp===null,failed:!Array.isArray(sfp?.result)||!sfp.result.every(m=>typeof m?.present==='boolean'),
   healthy:num(sys.uptime)&&Array.isArray(metrics.cpu)&&(builtin!==null||Array.isArray(physical?.result))&&names.length>0};
 };
}
return baseclass.extend({create,connector,sensorRows,builtinPorts,cpu,rate,wan,format,unit,Ring,num,fixed,str});
