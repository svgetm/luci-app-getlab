'use strict';
'require baseclass';
'require getlab.ui as ui';
'require getlab.model as model';
const {h,div,icon,badge,pair,heading}=ui;
const {num,fixed,format,str}=model;
function spark(points,key){
 const values=points.map(p=>p[key]).filter(num);
 if(values.length<2) return null;
 const min=Math.min(...values)-1,max=Math.max(...values)+1;
 const d=ui.trace(points,key,(_,i)=>i*100/(points.length-1),v=>34-32*(v-min)/(max-min));
 return h('svg',{class:'getlab-spark',viewBox:'0 0 100 36',preserveAspectRatio:'none','aria-hidden':'true'},
  h('path',{d,fill:'none',stroke:'currentColor','stroke-width':2,'vector-effect':'non-scaling-stroke'}));
}
return baseclass.extend({render(s){
 const history=s.system.points(5);
 const cards=[];
 function card(key,label,value,caption,detail,unit='%'){
  cards.push(h('article',{class:'getlab-card getlab-stat getlab-'+key},
   div('statlabel',icon(key),label,detail&&h('small',{},detail)),
   div('statvalue',h('strong',{},fixed(value),num(value)&&h('small',{},unit)),
    key==='disk'?div('meter',h('i',{style:'width:'+(value||0)+'%'})):spark(history,key)),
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
