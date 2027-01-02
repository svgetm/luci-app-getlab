'use strict';
'require baseclass';
'require getlab.common.ui as ui';
'require getlab.model as model';
const {h,div,icon,badge,pair,heading}=ui;
const {num,fixed,format,str}=model;
const {spark}=ui;
return baseclass.extend({render(s){
 const history=s.system.points(5);
 const cards=[];
 function card(key,label,value,caption,detail,unit='%'){
  cards.push(h('article',{class:'getlab-card getlab-stat getlab-'+key},
   div('statlabel',icon(key),label,detail&&h('small',{},detail)),
   div('statvalue',h('strong',{},fixed(value),num(value)&&h('small',{},unit)),
    key==='disk'?ui.meter(value):spark(history,key)),
   h('div',{class:'getlab-caption',title:key==='cpu'?_('1, 5 and 15 minutes','getlab'):caption},caption)));
 }
 card('cpu',_('CPU','getlab'),s.load,_('Load average','getlab')+'  '+[0,1,2].map(i=>{
  const v=s.sys.load?.[i];return num(v)?fixed(v/65536,2):'—';
 }).join(' / '),s.metrics.cores>0?_('Cores','getlab')+': '+s.metrics.cores:null);
 for(const [key,title,usage] of [['ram',_('Memory','getlab'),s.memory],['disk',_('Storage','getlab'),s.storage]])
  card(key,title,usage.percent,format(usage.used,true)+' / '+format(usage.total,true),key==='disk'?str(s.metrics.storage?.path):null);
 if(num(s.temp)) card('temp',_('CPU temperature','getlab'),s.temp,_('Last 5 minutes','getlab'),null,'°C');
 return div('summary',cards);
}});
