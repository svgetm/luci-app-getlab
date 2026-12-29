const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = path => {
 const file=[path,'modules/luci-app-getlab/'+path,'modules/luci-lib-getlab/'+path.replace('/getlab/','/getlab/common/'),'modules/getlab-core/'+path].find(f=>fs.existsSync(f));
 return fs.readFileSync(file,'utf8');
};
const src = read('htdocs/luci-static/resources/view/getlab/dashboard.js');
const menu = JSON.parse(read('root/usr/share/luci/menu.d/luci-app-getlab.json'));
const acl = JSON.parse(read('root/usr/share/rpcd/acl.d/luci-app-getlab.json'));
const group = 'luci-app-getlab';
const parent=JSON.parse(read('root/usr/share/luci/menu.d/luci-lib-getlab.json'))['admin/getlab'];
assert.equal(parent.action.type,'firstchild');
assert(!parent.depends.acl && !menu['admin/getlab']);
assert.deepEqual(menu['admin/getlab/dashboard'].depends.acl,[group]);
assert.equal(menu['admin/getlab/dashboard'].action.path, 'getlab/dashboard');
assert.deepEqual(Object.keys(acl), [group]);
assert.deepEqual(Object.keys(acl[group]).sort(), ['description','read']);
assert.deepEqual(Object.keys(acl[group].read), ['ubus']);
const expected = ['getlab.metrics','getlab.opticalThresholds','getlab.physicalPorts','luci-rpc.getNetworkDevices','luci.getBuiltinEthernetPorts','luci.sfp-info.list','network.interface.dump','system.board','system.info'];
assert.deepEqual(Object.entries(acl[group].read.ubus).flatMap(([obj, methods]) =>
 methods.map(m => obj+'.'+m)).sort(), expected);
assert.match(read('root/usr/share/rpcd/ucode/getlab-core'), /getlab:\s*{\s*physicalPorts:\s*{\s*call: physicalPorts/);

const po = read('po/ru/getlab.po').trim().split(/\r?\n\r?\n/).slice(1);
const ru = new Map(po.map(block => {
 const [context,key,value] = block.split(/\r?\n/);
 assert.equal(context,'msgctxt "getlab"');
 return [JSON.parse(key.slice(6)), JSON.parse(value.slice(7))];
}));
assert.equal(ru.size,po.length);
const resources='htdocs/luci-static/resources/getlab/';
const modules=['values','client','optional','optics','model','data','ui','widgets/device','widgets/overview','widgets/ports','widgets/traffic','widgets/optical','widgets/sensors','panel'];
const code=[src,...modules.map(n=>read(resources+n+'.js'))].join('\n');
const keys=[...code.matchAll(/_\('([^']+)',\s*'getlab'\)/g)].map(m=>m[1]);
assert.equal(keys.length,code.match(/\b_\s*\(/g).length);
for(const key of keys.concat(menu['admin/getlab/dashboard'].title,acl[group].description))
 assert(ru.get(key)?.trim(),key);
assert.doesNotMatch(code,/Demo ISP|Demo Optic|BPI-R4 Pro 8X|[А-Яа-яЁё]|setInterval|localStorage|innerHTML/);
assert.match(read(resources+'dashboard.css'),/getlab-slot/);
const methods=[],calls={};
let now=0,names=[['getlab']],response={};
const env={baseclass:{extend:x=>x},performance:{now:()=>now},_:(s,c)=>{assert.equal(c,'getlab');return s;},
 uci:{load:async()=>{throw Error('denied');}},
 rpc:{
  list:async()=>{calls.probes=(calls.probes||0)+1;return names;},
  declare:({object,method})=>{
   methods.push(object+'.'+method);
   return async()=>{
    calls[method]=(calls[method]||0)+1;
    if(response[method] instanceof Error) throw response[method];
    return response[method];
   };
  }
 }
};
for(const name of modules)
 env[name.split('/').pop()]=new Function(...Object.keys(env),read(resources+name+'.js'))(...Object.values(env));
const {cpu,rate,format,wan,create,Ring}=env.model;
const {power,scale}=env.optics;
assert.equal(cpu([1,0,1,1]),null);
assert.equal(cpu([20,1,7,80,5,0,0,0,10],[0,1,2,10,0,0,0,0,0]),25);
assert.equal(cpu([1,0,0,1],[9,0,0,1]),null);
assert.equal(rate(2,undefined,5),null);
assert.equal(rate(2,10,5),null);
assert.equal(rate(10,1,0),null);
assert.equal(rate(62500000,0,5),100000000);
assert.equal(format(2500000000),'2.5 Gbit/s');
assert.equal(format(2048,true),'2 KiB');
assert.equal(format(null),'—');
const route=(name,metric)=>({up:true,l3_device:name,device:'nic',route:[{target:'0.0.0.0',mask:0,metric}]});
const routes={interface:[route('nic',30),route('pppoe',10)]};
assert.equal(wan(routes,{nic:{},pppoe:{}}),'pppoe');
assert.equal(wan(routes,{nic:{}}),'nic');
assert.equal(wan({interface:[{...route('nic',5),up:false}]},{nic:{}}),undefined);
const ring=new Ring();
for(let i=0;i<600;i++) ring.push({t:i*5000});
assert.equal(ring.points().length,181);
assert.equal(ring.points(1).length,13);
assert.equal(ring.points(5).length,61);
assert.equal(ring.points()[0].t,419*5000);
ring.push({t:4900000});
assert.equal(ring.points().length,1);
assert.deepEqual(power({diagnostics:{rx_power_mw:.01},thresholds:{rx_power_mw:{low_alarm:.001,high_alarm:1}}},'rx'),
 {value:-20,limits:[-30,null,null,0]});
assert.equal(power({diagnostics:{tx_power_mw:0}},'tx').value,null);
const reading=power({thresholds:{rx_power_low_mw:.001,rx_power_high_mw:.1995},
 extra:{rx_power_mw:{low_warning:.01,high_warning:.1,high_alarm:1}}},'rx');
assert.deepEqual(reading.limits.map(x=>+x.toFixed(2)),[-30,-20.00,-10,-7]);
const rx=scale({limits:[-30,-20.00,-10,-7],value:-16.5});
assert.deepEqual(rx.bands.map(b=>b.color),['red','yellow','green','yellow','red']);
assert.equal(rx.min,-32);
assert.equal(rx.max,-5);
assert(Math.abs(rx.marker-100*15.5/27)<1e-8);
assert.equal(scale({limits:[-1,0,5,6],value:2.25}).marker,100*5.25/11);
assert.equal(scale({limits:[null,null,null,null]}),null);
assert.equal(scale({limits:[-1,null,null,null]}),null);
assert(scale({limits:[-1,3,2,6]}).invalid);
const partial=scale({limits:[-1,null,null,6],value:12});
assert.equal(partial.marker,100);
assert.deepEqual(partial.bands.map(b=>b.color),['red','edge','red']);
assert.equal(power({thresholds:{rx_power_low_mw:0},warnings:{rx_power_low:true}},'rx').limits[0],null);
const boardNames=['lan1','lan2','lan3','lan4','lan5','lan6','wan'];
const inventory={result:boardNames.map(device=>({device,role:device==='wan'?'wan':'lan'}))};
const all=['eth0','eth2',...boardNames];
const boardData={builtin:inventory,physical:{result:all,connectors:{lan6:'rj45'}},
 dev:Object.fromEntries([...all,'pppoe-wan'].map(n=>[n,{}])),
 sfp:{result:[{present:true,iface:'wan'}]}};
const boardModel=create()(boardData);
assert.deepEqual(boardModel.ports.map(p=>p.name),boardNames);
assert.equal(boardModel.ports[5].connector,'rj45');
assert.equal(boardModel.ports[6].connector,'sfp');
for(const n of ['eth0','eth2','pppoe-wan']) assert(boardModel.links.has(n)&&boardModel.history.has(n));
assert.match(JSON.stringify(env.traffic.render(boardModel,{},()=>{})),/pppoe-wan/);
assert.deepEqual(create()({...boardData,physical:{},dev:{}}).ports.map(p=>p.name),boardNames);
const vmData={dev:{eth0:{},eth1:{}},physical:{result:['eth0','eth1']}};
for(const builtin of [undefined,null,{},[],{result:[]},{result:'bad'},{result:[null]},
 {result:[{device:'eth0'},{device:' '}]},{result:[{device:123}]},{result:['eth0']}]){
 assert.deepEqual(create()({...vmData,builtin}).ports.map(p=>p.name),['eth0','eth1']);
}
const {connector,sensorRows}=env.model;
assert.equal(connector('Twisted Pair'),'rj45');
assert.equal(connector('FIBRE'),'fibre');
assert.equal(connector('Twisted Pair',{present:true,connector:'RJ45'}),'copper');
assert.equal(connector('FIBRE',{present:true,connector:'SC'}),'sc');
assert.equal(connector('FIBRE',{present:false}),'empty');
assert.equal(connector('Twisted Pair',{present:false}),'rj45');
assert.equal(connector('FIBRE',{present:true,connector:'LC Duplex'}),'lc');
assert.equal(connector('FIBRE',{present:true,connector:'LC'}),'sfp');
assert.equal(connector(null),'unknown');
const inputs=[{id:'hwmon4/temp1_input',chip:'cpu_thermal',zone:'a'},
 {id:'thermal_zone8/temp',chip:'cpu-thermal',zone:'a'},
 ...Array.from({length:4},(_,i)=>({chip:'mdio_bus:'+i})),{chip:'sfp2',iface:'wan'}]
 .map(s=>({...s,kind:'temp',value:42}));
const mod=[{iface:'wan',diagnostics:{temperature_c:42}}];
assert.deepEqual(sensorRows(inputs.filter(s=>!s.id?.startsWith('thermal_zone')),mod).map(s=>s.title),['CPU','PHY 1','PHY 2','PHY 3','PHY 4','SFP · WAN']);
assert.equal(sensorRows(inputs.map(x=>({...x,zone:null,iface:null})),mod).length,8);
for(let count=1;count<=24;count++)for(let w=300;w<=1600;w+=10){
 const rows=env.ports.layout(count,w);
 assert.equal(rows.reduce((a,b)=>a+b),count);
 assert(Math.max(...rows)-Math.min(...rows)<=1);
}
const snapshot=create();
for(const [errors,delta] of [[4,0],[6,2],[0,0]]){
 const row=snapshot({dev:{x:{stats:{rx_errors:errors}}},physical:{result:['x']}}).ports[0];
 assert.equal(row.changes.errors,delta);
}
const compute=create();
const sample={device:{model:'<b>test</b>'},sys:{memory:{total:100,free:2}},metrics:{available:60,storage:{total:50,free:20}},
 dev:{nic:{stats:{rx_bytes:0}},pppoe:{stats:{rx_bytes:100}},br:{bridge:true},lan9:{devtype:'vlan'},extra:null},
 physical:{result:['nic','nic','br','lan9']},routes,sfp:null};
let s=compute(sample,0);
assert.equal(s.memory.percent,40);
assert.equal(s.storage.percent,60);
assert.equal(s.ports.length,1);
assert.equal(s.ports[0].connector,'unknown');
assert.equal(s.ports[0].rx,null);
assert.equal(env.sensors.render(s),null);
assert.equal(env.optical.render(s),null);
s=compute({...sample,dev:{nic:{stats:{rx_bytes:300}},pppoe:{stats:{rx_bytes:200}}}},5000);
assert.equal(s.history.get(s.wan).points().at(-1).rx,160);
assert.equal(s.ports[0].rx,480);
assert.equal(compute(sample,10000).ports[0].rx,null);
const state={};
for(const bad of [{}, {result:42},{result:[null]}, {result:[{present:'false'}]}]){
 s=compute({...sample,sfp:bad});
 assert.match(JSON.stringify(env.optical.render(s)),/RPC error/);
}
s=compute({...sample,sfp:{result:[{present:true,iface:'nic'},{present:true,iface:'fiber2'}]}});
assert.equal(s.modules.length,2);
assert.equal(s.ports[0].connector,'sfp');
assert.match(JSON.stringify(env.optical.render(s)),/fiber2/);
assert.match(JSON.stringify(env.optical.render(compute({...sample,sfp:{result:[]}}))),/no module present/);
(async()=>{
 // Exercise the LuCI view lifecycle without adding a browser dependency to CI.
 let tick,finish,polls=0,painted=0,removed=0;
 const header=env.device.render(s);
 assert.equal(header.tag,'div');
 assert.match(header.attrs.class,/getlab-card/);
 assert.equal(ru.get('Cores'),'Ядер');
 assert.match(JSON.stringify(env.overview.render({...s,metrics:{cores:1}})),/Cores: 1/);
 const page={isConnected:false};
 const view=new Function('view','watch','data','model','panel','E','L',src)(
  env.baseclass,new Function('baseclass','poll',read(resources+'watch.js'))(env.baseclass,{add(fn,n){tick=fn;assert.equal(n,5);fn();},remove(fn){assert.equal(fn,tick);removed++;}}),
  {create:()=>()=>++polls===1?{}:new Promise(resolve=>{finish=resolve;})},
  env.model,{mount:()=>()=>painted++},()=>page,{resource:x=>x});
 view.render(await view.load());
 assert.equal(removed,0);
 assert.equal(polls,1);
 page.isConnected=true;
 const busy=tick();
 await tick();
 assert.equal(polls,2);
 finish({});
 await busy;
 assert.equal(painted,2);
 page.isConnected=false;
 await tick();
 assert.equal(removed,1);
 assert.equal(polls,2);
 let count=0;
 const limits={low_alarm:.001,low_warning:.01,high_warning:.1,high_alarm:1};
 const enrich=env.optics.enrich(async()=>{count++;return {result:{wan:{rx_power_mw:limits,tx_power_mw:limits}}};});
 const sfp={result:[{iface:'wan',present:true}]};
 const enriched=await enrich(sfp,0);
 assert.deepEqual(power(enriched.result[0],'tx').limits,[-30,-20,-10,0]);
 await enrich(sfp,299999);assert.equal(count,1);
 await enrich(sfp,300000);assert.equal(count,2);
 sfp.result[0].vendor_sn='changed';
 await enrich(sfp,300001);assert.equal(count,3);
 await enrich(null,300002);await enrich(sfp,300003);assert.equal(count,4);
 sfp.result[0].thresholds={rx_power_mw:limits,tx_power_mw:limits};
 await enrich(sfp,300004);assert.equal(count,4);
 response={getBuiltinEthernetPorts:Error('denied'),physicalPorts:vmData.physical,getNetworkDevices:vmData.dev};
 const sampleRPC=env.data.create();
 const first=sampleRPC();
 assert.equal(first,sampleRPC());
 assert.equal((await first).sfp,null);
 assert.deepEqual(create()(await first).ports.map(p=>p.name),['eth0','eth1']);
 response.getBuiltinEthernetPorts=inventory;
 assert.deepEqual(methods.sort(),expected);
 now=55000;await sampleRPC();
 assert.equal(calls.probes,1);
 assert.equal(calls.board,1);
 assert.equal(calls.getBuiltinEthernetPorts,1);
 assert.equal(calls.info,2);
 assert.equal(calls.list,undefined);
 now=60000;names=['luci.sfp-info'];response.list=Error('timeout');
 assert.deepEqual((await sampleRPC()).sfp,{});
 now+=5000;response.list={result:[]};
 assert.deepEqual((await sampleRPC()).sfp,{result:[]});
 assert.equal(calls.getBuiltinEthernetPorts,2);
 assert.deepEqual(create()(await sampleRPC()).ports.map(p=>p.name),boardNames);
 names=[['getlab']];now+=60000;
 assert.equal((await sampleRPC()).sfp,null);
 assert.equal(calls.getBuiltinEthernetPorts,2);
 for(const bad of [false,null,[],Error('bad'),{result:'bad',cpu:{},load:[{}],sensors:[null]}]){
  response=Object.fromEntries(['metrics','getNetworkDevices','dump','physicalPorts','info'].map(k=>[k,bad]));
  s=compute(await sampleRPC());
  for(const name of ['device','overview','ports','traffic','sensors','optical'])
   assert.doesNotMatch(JSON.stringify(env[name].render(s,state,()=>{})),/NaN|Infinity|undefined/);
 }
 console.log('OK: ACL/RPC, contexts, CPU, memory, WAN, counters, ring, sensors, optical, polling and recovery');
})().catch(err=>{console.error(err);process.exitCode=1;});
