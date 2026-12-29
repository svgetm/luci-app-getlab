'use strict';
'require baseclass';
'require getlab.optics as optics';
'require getlab.common.ui as ui';
'require getlab.model as model';
const {h,div,icon,badge,pair,heading}=ui;
const {num,fixed,format,str}=model;
function power(m,dir){
 const reading=optics.power(m,dir), {value,limits}=reading;
 const scale=optics.scale(reading);
 const [low,a,b,high]=limits;
 const labels=[_('Low alarm','getlab'),_('Low warning','getlab'),_('High warning','getlab'),_('High alarm','getlab')];
 const lines=limits.flatMap((x,i)=>num(x)?[labels[i]+': '+fixed(x,2)+' dBm']:[]);
 const level=!num(value)||scale?.invalid?'neutral':
  (num(low)&&value<=low)||(num(high)&&value>=high)?'error':
  (num(a)&&value<=a)||(num(b)&&value>=b)?'warn':limits.every(num)?'ok':'neutral';
 const attrs={class:'getlab-power'};
 if(lines.length) Object.assign(attrs,{tabindex:0,role:'group','aria-label':dir.toUpperCase()+' '+lines.join(', '),
  onclick:e=>e.currentTarget.focus()});
 return h('div',attrs,pair(dir.toUpperCase()+' · dBm',h('span',level,
  (level==='error'||level==='warn')&&icon('warn'),fixed(value,2))),
  scale?.invalid&&div('warn',_('Invalid thresholds','getlab')),
  scale?.bands&&div('scale',scale.bands.map(band=>h('i',{class:'getlab-band-'+band.color,style:'width:'+band.width+'%'})),
   num(scale.marker)&&h('b',{style:'left:'+scale.marker+'%'})),
  scale?.bands&&div('range',fixed(scale.min,2),h('span',{},fixed(scale.max,2))),
  lines.length>0&&div('limits',lines.map(line=>div('limit',line))));
}
function moduleCard(m){
 const d=m.diagnostics||{};
 const flags=key=>Object.entries(m[key]||{}).filter(([,v])=>v===true||v===1).map(([k])=>k);
 const alarms=flags('alarms'),warnings=flags('warnings');
 const state=alarms.length?'error':warnings.length?'warn':m.alarms||m.warnings?'ok':'neutral';
 const status=alarms.length?_('Alarm','getlab'):warnings.length?_('Warning','getlab'):state==='ok'?_('Normal','getlab'):_('Unknown','getlab');
 const vendor=str(m.vendor_name).trim(),pn=str(m.vendor_pn).trim();
 const part=(vendor&&pn.toLowerCase().startsWith(vendor.toLowerCase())&&/^[-_ ]/.test(pn.slice(vendor.length))?pn.slice(vendor.length):pn).replace(/[-_]+/g,' ').trim();
 const wave=m.wavelength_nm??m.wavelength;
 return div('module',div('modulehead',h('strong',{title:str(m.vendor_pn)},[str(m.vendor_name),part].filter(Boolean).join(' ')||'SFP'),badge(state,status)),
  div('caption',[str(m.iface),num(wave)&&wave+' nm'].filter(Boolean).join(' · ')),
  [...alarms,...warnings].length>0&&div('warn',[...alarms,...warnings].join(', ')),
  div('powers',power(m,'rx'),power(m,'tx')),
  div('diagnostics',pair(_('Temperature','getlab'),model.temperature(d.temperature_c)),
   pair(_('Voltage','getlab'),fixed(d.voltage_v,3)+' V'),pair(_('Bias current','getlab'),fixed(d.bias_current_ma)+' mA')));
}
return baseclass.extend({render(s){
 if(s.hidden) return null;
 return div('card',heading('optic',_('Optical modules','getlab')),
  s.failed&&div('warn',icon('warn'),_('SFP · RPC error','getlab')),
  !s.failed&&!s.modules.length&&div('empty',_('SFP · no module present','getlab')),s.modules.map(moduleCard));
}});
