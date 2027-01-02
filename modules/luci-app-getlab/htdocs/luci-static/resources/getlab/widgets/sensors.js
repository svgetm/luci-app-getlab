'use strict';
'require baseclass';
'require getlab.common.ui as ui';
'require getlab.model as model';
const {h,div,icon,badge,pair,heading}=ui;
const {num,fixed,format,str}=model;
return baseclass.extend({render(s){
 const rows=s.sensors;
 if(!rows.length) return null;
 return div('card',heading('fan',_('Hardware sensors','getlab')),rows.map(r=>{
  const temp=r.kind==='temp',pwm=r.kind==='pwm';
  const alarm=temp&&num(r.critical)&&r.value*1000>=r.critical;
  const value=temp?model.temperature(r.value):pwm?r.value+'/255 · '+fixed(100*r.value/255,0)+'%':r.value+' '+_('RPM','getlab');
  return div('sensor',icon(temp?'temp':'fan'),h('span',{title:r.source},r.title+(pwm?' · PWM':'')),
   h('strong',alarm?'error':'reading',alarm&&icon('warn'),value));
 }));
}});
