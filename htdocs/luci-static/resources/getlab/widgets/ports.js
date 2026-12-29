'use strict';
'require baseclass';
'require getlab.ui as ui';
'require getlab.model as model';
const {h,div,icon,badge,pair,heading}=ui;
const {num,fixed,format,str}=model;
let sequence=0;
const speeds=[10,100,1000,2500,5000,10000,25000];
function layout(count,width){
 const capacity=Math.max(1,Math.floor((width+10)/172));
 const rows=Math.ceil(count/capacity);
 return Array.from({length:rows},(_,i)=>Math.floor(count/rows)+(i<count%rows?1:0));
}
function details(p){
 const {d,link,stats}=p;
 const auto=link.autoneg??link.autonegotiation??d.autoneg;
 return div('details',pair('MAC',str(d.mac)||'—'),pair('MTU',num(d.mtu)?d.mtu:'—'),
  pair(_('Duplex','getlab'),str(link.duplex)||'—'),
  typeof auto==='boolean'&&pair(_('Autonegotiation','getlab'),auto?_('On','getlab'):_('Off','getlab')),
  [['bytes',_('Bytes','getlab')],['packets',_('Packets','getlab')],['errors',_('Errors','getlab')],['dropped',_('Dropped','getlab')]].map(([k,label])=>
   pair(label+' RX / TX',['rx','tx'].map(dir=>fixed(stats[dir+'_'+k],0)).join(' / '))));
}
function port(p,state,refresh,index){
 const up=p.link.carrier===true;
 const status=up?_('Connected','getlab'):p.link.carrier===false?_('Disconnected','getlab'):_('Unknown','getlab');
 const color=up&&speeds.includes(p.speed)?p.speed:0;
 const warning=(k,label)=>{
  const a=p.stats['rx_'+k],b=p.stats['tx_'+k];
  return h('span',{class:'getlab-'+(p.changes?.[k]?'warn':'muted'),title:'RX / TX  '+fixed(a,0)+' / '+fixed(b,0)},
   label+' '+(num(a)&&num(b)?a+b:'—')+(p.changes?.[k]?' (+'+p.changes[k]+')':''));
 };
 return h('button',{class:'getlab-card getlab-port',type:'button','aria-expanded':String(state.port===p.name),
  onclick:()=>{state.port=state.port===p.name?null:p.name;refresh();}},
  div('portname',h('strong',{title:p.name},p.name),icon('expand')),
  h('div',{class:'getlab-description',title:str(p.label)},str(p.label)!==p.name?str(p.label):''),
  h('div',{class:'getlab-face',style:'--getlab-link:var(--getlab-speed-'+color+')',title:({fibre:_('Optical interface','getlab'),sc:'SFP · SC',lc:'SFP · LC Duplex',copper:'SFP · RJ45',empty:_('Empty SFP slot','getlab'),sfp:'SFP / SFP+',rj45:'RJ45'})[p.connector]||_('Unknown connector','getlab')},
   ui.jack(p.connector,'getlab-metal-'+state.uid+'-'+index),div('negotiated',h('strong',{},p.speed?format(p.speed*1e6):'—'),h('small',{},status))),
  ['rx','tx'].map(dir=>div('flow',h('span','arrow-'+dir,icon(dir),dir.toUpperCase()),h('b',{},format(up?p[dir]:null)),h('small',{},format(p.stats[dir+'_bytes'],true)))),
  h('div',{class:'getlab-util',title:_('Link utilization, busier direction','getlab')},div('meter',h('i',{style:'width:'+(up?p.utilization||0:0)+'%'})),up&&num(p.utilization)?fixed(p.utilization,p.utilization<1?1:0)+'%':'—'),
  div('issues',warning('errors',_('Errors','getlab')),warning('dropped',_('Dropped','getlab'))));
}
return baseclass.extend({layout,render(s,state,refresh){
 state.uid??=++sequence;
 const sizes=layout(s.ports.length,state.width||1400);
 const cards=s.ports.map((p,i)=>port(p,state,refresh,i));
 // Start shorter rows explicitly so auto-placement cannot pack 3+2+2 as 3+3+1.
 let offset=0;
 for(const size of sizes){
  cards[offset].attrs.style='grid-column-start:1';
  offset+=size;
 }
 const active=s.ports.filter(p=>p.link.carrier===true).length;
 const chosen=s.ports.find(p=>p.name===state.port);
 return div('section',heading('ports',_('Ethernet ports','getlab'),badge('neutral',active+' / '+s.ports.length+' '+_('active','getlab'))),
  s.ports.length?h('div',{class:'getlab-portgrid',style:'--getlab-cols:'+sizes[0]},cards):div('empty',_('No port data','getlab')),
  chosen&&div('card',heading('ports',chosen.name),details(chosen)));
}});
