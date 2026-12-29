// Development only. Load the production LuCI modules with a minimal local adapter.
const params=new URLSearchParams(location.search);
const box=params.get('profile')==='vm',ru=params.get('lang')==='ru';
document.documentElement.lang=ru?'ru':'en';
for(const [id,p] of [['box','vm'],['board','bpi']]){
 const link=document.getElementById(id);
 link.href='?profile='+p+'&lang='+(ru?'ru':'en');
 if(box===(p==='vm')) link.setAttribute('aria-current','page');
}
const lang=document.querySelector('#lang');
lang.textContent=ru?'EN':'RU';
lang.href='?profile='+(box?'vm':'bpi')+'&lang='+(ru?'en':'ru');
const read=async p=>(await fetch('/'+p)).text();
const po=await read('ru.po');
const strings=new Map([...po.matchAll(/msgid "(.+)"\r?\nmsgstr "(.+)"/g)].map(m=>[m[1],m[2]]));
const env={baseclass:{extend:x=>x},_:(s,c)=>ru&&c==='getlab'?strings.get(s)||s:s};
for(const name of ['optics','values','model','ui','widgets/device','widgets/overview','widgets/ports','widgets/traffic','widgets/optical','widgets/sensors','panel']){
 const src=await read(name+'.js');
 env[name.split('/').pop()]=new Function(...Object.keys(env),src)(...Object.values(env));
}
const ports=box?[['eth0','',1000],['eth1','',1000]]:[
 ['lan1','Demo A',2500],['lan2','Demo B',2500],['lan3','Demo C',0],['lan4','Demo D',1000],
 ['lan5','Demo E',1000],['lan6','Demo F',10000],['wan','Demo ISP',2500]];
const uplink=ports.at(-1)[0],total=(box?1:8)*2**30;
const counters=ports.map((_,i)=>({rx_bytes:(i+2)*2**32,tx_bytes:(i+1)*2**31,rx_packets:470000,tx_packets:270000,
 rx_errors:0,tx_errors:0,rx_dropped:0,tx_dropped:0}));
const optical={connector:'SC',present:true,iface:uplink,vendor_name:'Example',vendor_pn:'Demo Optic',wavelength_nm:1310,
 alarms:{},warnings:{},diagnostics:{rx_power_dbm:-16.5,tx_power_dbm:2.25,temperature_c:40.0,voltage_v:3.3,bias_current_ma:12.0},
 thresholds:{rx_power_dbm:{low_alarm:-30,low_warning:-20.00,high_warning:-10,high_alarm:-7},
 tx_power_dbm:{low_alarm:-1,low_warning:0,high_warning:5,high_alarm:6}}};
let busy=0,idle=0;
function sample(i){
 const dev={};
 ports.forEach(([name,label,speed],j)=>{
  const t=i+6*j, factor=j===ports.length-1?1:(.02+j*.012);
  const bytes=n=>Math.round(speed?factor*n*625000:0);
  const c=counters[j];
  c.rx_bytes+=bytes(215+95*Math.sin(t*.22)+55*Math.cos(t*.56)+310*Math.pow(Math.sin(t*.093),12)+30*Math.sin(t*5));
  c.tx_bytes+=bytes(65+28*Math.cos(t*.26)+110*Math.pow(Math.sin(t*.17),10)+12*Math.cos(t*2));
  dev[name]={type:1,mac:'02:00:00:00:00:0'+j,mtu:1500,stats:{...c},
   link:{carrier:!!speed,speed,duplex:speed?'full':'',autoneg:true}};
 });
 const work=Math.round(200+90*Math.sin(i/5)+62*Math.cos(i/2));
 busy+=work;idle+=1000-work;
 return {device:{model:box?'VirtualBox':'Banana Pi BPI-R4 Pro 8X',hostname:'OpenWrt',kernel:'6.12.74',
  release:{description:'OpenWrt 25.12.2',target:box?'x86/64':'mediatek/filogic'}},
  sys:{uptime:352400+i*5,load:[26400,21100,18000],memory:{total}},
  metrics:{arch:box?'x86_64':'aarch64',cpu:[busy,0,0,idle],cores:box?2:4,available:total*(.58+.025*Math.sin(i/15)+.005*Math.sin(i)),
   storage:{path:box?'/':'/overlay',total:2**31,free:1.42*2**30},
   sensors:box?[]:[{kind:'temp',chip:'CPU',value:47.6+Math.sin(i/7)},...Array.from({length:4},(_,n)=>({kind:'temp',chip:'mdio_bus:'+n,value:59.4})),
   {kind:'temp',chip:'sfp2',iface:uplink,value:40},{kind:'pwm',chip:'PWM',label:'1',value:160}]},
  routes:{interface:[{up:true,l3_device:uplink,route:[{target:'0.0.0.0',mask:0}]}]},dev,
  builtin:{result:box?[]:ports.map(([device])=>({device,role:device===uplink?'wan':'lan'}))},
  physical:{result:box?Object.keys(dev):['eth0','eth2',...Object.keys(dev)],connectors:box?{}:Object.fromEntries(ports.map(([n])=>[n,n===uplink?'sfp':'rj45']))},
  descriptions:new Map(ports.map(([n,label])=>[n,label])),sfp:box?null:{result:[optical]}};
}
const compute=env.model.create(),paint=env.panel.mount(document.querySelector('main'));
const start=Date.now();
let step=-181;
function tick(){step++;return compute(sample(step),step*5000,start+step*5000);}
while(step< -1) tick();
paint(tick());
setInterval(()=>paint(tick()),5000);
