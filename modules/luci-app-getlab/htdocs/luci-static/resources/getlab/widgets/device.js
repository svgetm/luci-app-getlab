'use strict';
'require baseclass';
'require getlab.common.ui as ui';
'require getlab.model as model';
const {h,div,icon,badge,pair,heading}=ui;
const {num,fixed,format,str}=model;
function uptime(t){
 if(!num(t)) return '—';
 return [Math.floor(t/86400)+_('d','getlab'),Math.floor(t/3600%24)+_('h','getlab'),Math.floor(t/60%60)+_('min','getlab')].join(' ');
}
return baseclass.extend({render(s){
 const b=s.device;
 return h('div',{class:'getlab-header getlab-card'},div('logo',ui.router()),
  div('identity',h('h2',{},str(b.model)||str(b.hostname)||'GetLab'),
   div('meta',[str(b.hostname),str(b.release?.description)||str(b.release?.version),str(b.kernel)&&'Linux '+b.kernel,
    str(s.metrics.arch)||str(b.release?.target)||str(b.system)].filter(Boolean).map(v=>h('span',{},v)))),
  div('health',badge(s.healthy?'ok':'warn',(s.healthy?_('Updated','getlab'):_('Partial data','getlab'))+'  '+ui.clock(s.time)),
   div('meta',icon('clock'),_('Uptime','getlab')+' '+uptime(s.sys.uptime))));
}});
