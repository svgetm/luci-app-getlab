'use strict';
'require baseclass';
'require getlab.ui as ui';
'require getlab.model as model';
const {h,div,icon,badge,pair,heading}=ui;
const {num,fixed,format,str}=model;
const colors={100:'amber',1000:'green',2500:'teal',5000:'blue',10000:'violet'};
function details(p){
 const {d,link,stats}=p;
 const auto=link.autoneg??link.autonegotiation??d.autoneg;
 return div('details',pair('MAC',str(d.mac)||'—'),pair('MTU',num(d.mtu)?d.mtu:'—'),
  pair(_('Duplex','getlab'),str(link.duplex)||'—'),
  typeof auto==='boolean'&&pair(_('Autonegotiation','getlab'),auto?_('On','getlab'):_('Off','getlab')),
  [['bytes',_('Bytes','getlab')],['packets',_('Packets','getlab')],['errors',_('Errors','getlab')],['dropped',_('Dropped','getlab')]].map(([k,label])=>
   pair(label+' RX / TX',['rx','tx'].map(dir=>fixed(stats[dir+'_'+k],0)).join(' / '))));
}
function port(p,state,refresh){
 const up=p.link.carrier===true;
 const status=up?_('Connected','getlab'):p.link.carrier===false?_('Disconnected','getlab'):_('Unknown','getlab');
 const color=up?colors[p.speed]||'teal':'idle';
 const warning=(k,label)=>{
  const a=p.stats['rx_'+k],b=p.stats['tx_'+k];
  return h('span',{class:'getlab-'+(a>0||b>0?'warn':'muted'),title:'RX / TX  '+fixed(a,0)+' / '+fixed(b,0)},
   label+' '+(num(a)&&num(b)?a+b:'—'));
 };
 return h('button',{class:'getlab-card getlab-port',type:'button','aria-expanded':String(state.port===p.name),
  onclick:()=>{state.port=state.port===p.name?null:p.name;refresh();}},
  div('portname',h('strong',{},p.name),icon('expand')),
  div('description',str(p.label)!==p.name?str(p.label):''),
  h('div',{class:'getlab-face getlab-'+color,title:({sfp:'SFP / SFP+',rj45:'RJ45'})[p.connector]||_('Unknown connector','getlab')},
   ui.jack(p.connector),div('negotiated',h('strong',{},p.speed?format(p.speed*1e6):'—'),h('small',{},status))),
  ['rx','tx'].map(dir=>div('flow',h('span','arrow-'+dir,icon(dir),dir.toUpperCase()),h('b',{},format(p[dir])),h('small',{},format(p.stats[dir+'_bytes'],true)))),
  h('div',{class:'getlab-util',title:_('Link utilization, busier direction','getlab')},div('meter',h('i',{style:'width:'+(p.utilization||0)+'%'})),num(p.utilization)?fixed(p.utilization,p.utilization<1?1:0)+'%':'—'),
  div('issues',warning('errors',_('Errors','getlab')),warning('dropped',_('Dropped','getlab'))));
}
return baseclass.extend({render(s,state,refresh){
 const active=s.ports.filter(p=>p.link.carrier===true).length;
 const chosen=s.ports.find(p=>p.name===state.port);
 return div('section',heading('ports',_('Ethernet ports','getlab'),badge('neutral',active+' / '+s.ports.length+' '+_('active','getlab'))),
  s.ports.length?div('ports',s.ports.map(p=>port(p,state,refresh))):div('empty',_('No port data','getlab')),
  chosen&&div('card',heading('ports',chosen.name),details(chosen)));
}});
