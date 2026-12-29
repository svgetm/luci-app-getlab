'use strict';
'require baseclass';
'require getlab.ui as ui';
'require getlab.model as model';
const {h,div,icon,badge,pair,heading}=ui;
const {num,fixed,format,str}=model;
return baseclass.extend({render(s){
 const rows=s.sensors.slice();
 for(const m of s.modules) if(num(m.diagnostics?.temperature_c))
  rows.push({chip:'SFP',label:m.iface,kind:'temp',value:m.diagnostics.temperature_c});
 if(!rows.length) return null;
 return div('card',heading('fan',_('Hardware sensors','getlab')),rows.map(r=>{
  const temp=r.kind==='temp',pwm=r.kind==='pwm';
  const alarm=temp&&num(r.critical)&&r.value*1000>=r.critical;
  const value=temp?fixed(r.value)+' °C':pwm?r.value+'/255 · '+fixed(100*r.value/255,0)+'%':r.value+' '+_('RPM','getlab');
  return div('sensor',icon(temp?'temp':'fan'),h('span',{},[str(r.chip),str(r.label)].filter(Boolean).join(' · ')),
   h('strong',alarm?'error':'reading',alarm&&icon('warn'),value));
 }));
}});
