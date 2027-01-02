'use strict';
'require baseclass';
'require getlab.common.ui as ui';
'require getlab.model as model';
const {h,div,icon,badge,pair,heading}=ui;
const {num,fixed,format,str}=model;
function graph(points,minutes,peak){
 const end=points.at(-1),span=minutes*60000;
 const x=p=>1000*(1-(end.t-p.t)/span);
 const [scale,unit]=model.unit(peak);
 const top=Math.max(1,Math.ceil(peak/scale/4))*4;
 const y=v=>199-196*v/scale/top;
 function hover(event){
  const el=event.currentTarget,box=el.getBoundingClientRect();
  const fraction=Math.min(1,Math.max(0,(event.clientX-box.left)/box.width));
  const nearest=points.reduce((a,b)=>Math.abs(x(a)-fraction*1000)<Math.abs(x(b)-fraction*1000)?a:b);
  const tip=el.lastChild;
  tip.textContent=ui.clock(nearest.time)+'   RX '+format(nearest.rx)+'   TX '+format(nearest.tx);
  tip.style.left=Math.max(0,Math.min(box.width-tip.offsetWidth,x(nearest)*box.width/1000))+'px';
  tip.style.visibility='visible';
 }
 return div('chart',
  div('axis',Array.from({length:5},(_,i)=>h('span',{},top*(4-i)/4+' '+unit))),
  h('div',{class:'getlab-plot',onpointermove:hover,onpointerdown:hover,onpointerleave:e=>{e.currentTarget.lastChild.style.visibility='hidden';}},
   h('svg',{viewBox:'0 0 1000 200',preserveAspectRatio:'none','aria-hidden':'true'},
    [0,50,100,150,200].map(n=>h('path',{d:'M0 '+n+'h1000',stroke:'var(--gl-edge)','stroke-width':1})),
    ['rx','tx'].map(k=>h('path',{d:ui.trace(points,k,x,y),stroke:'var(--gl-'+k+')','stroke-width':2.2,
     'vector-effect':'non-scaling-stroke',fill:'none','stroke-linejoin':'round'}))),
   h('div',{class:'getlab-tooltip','data-getlab-hover':'1'})),
  div('times',Array.from({length:5},(_,i)=>h('span',{},ui.clock(end.time-span*(4-i)/4)))));
}
return baseclass.extend({render(s,state,refresh){
 const names=[...s.links.keys()];
 const selected=names.includes(state.iface)?state.iface:s.wan||s.ports.find(p=>p.link.carrier)?.name||names[0];
 const minutes=state.minutes||5;
 const controls=div('controls',h('select',{'aria-label':_('Interface','getlab'),value:selected||'',
  onchange:e=>{state.iface=e.target.value;refresh();}},
  names.map(n=>h('option',{value:n},n+(n===s.wan?' · WAN':'')))),
  div('period',[1,5,15].map(m=>h('button',{type:'button','aria-pressed':String(m===minutes),onclick:()=>{state.minutes=m;refresh();}},m+' '+_('min','getlab')))));
 const title=heading('traffic',_('Network traffic','getlab'),controls);
 if(!selected) return div('card',title,div('empty',_('No interface data','getlab')));
 const points=s.history.get(selected).points(minutes);
 let peak=0;
 const legend=['rx','tx'].map(k=>{
  const values=points.map(p=>p[k]).filter(num);
  const max=values.length?Math.max(...values):null;
  peak=Math.max(peak,max||0);
  return div('series',h('b','arrow-'+k,icon(k),k.toUpperCase()),h('strong',{},format(points.at(-1)[k])),
   h('small',{},_('Peak','getlab')+' '+format(max)));
 });
 return div('card',title,div('legend',legend),graph(points,minutes,peak));
}});
