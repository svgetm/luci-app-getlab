'use strict';
'require baseclass';

const svgTags=new Set(['svg','path','line','circle','rect','polyline','polygon','g','title','defs','linearGradient','stop']);
function h(tag,attrs,...children) {
 return {tag,attrs:typeof attrs==='string'?{class:'getlab-'+attrs}:attrs||{},
  children:children.flat(Infinity).filter(x=>x!=null&&x!==false)};
}
function patch(parent,v,at=0) {
 let node=parent.childNodes[at];
 const tag=v?.tag;
 if(!node || (tag?node.localName!==tag:node.nodeType!==3)) {
  const fresh=!tag?document.createTextNode(''):svgTags.has(tag)?
   document.createElementNS('http://www.w3.org/2000/svg',tag):document.createElement(tag);
  if(node) parent.replaceChild(fresh,node); else parent.appendChild(fresh);
  node=fresh;
 }
 if(!tag) {
  if(node.data!==String(v)) node.data=String(v);
  return;
 }
 const before=node._getlab||{};
 const attrs=v.attrs;
 for(const k of Object.keys(before)) if(!(k in attrs)) {
  if(k.startsWith('on')) node[k]=null; else node.removeAttribute(k);
 }
 for(const [k,val] of Object.entries(attrs)) {
  if(k==='value'||val===before[k]) continue;
  if(k.startsWith('on')) node[k]=val;
  else node.setAttribute(k,String(val));
 }
 node._getlab=attrs;
 if(attrs['data-getlab-hover']) return;
 v.children.forEach((c,i)=>patch(node,c,i));
 while(node.childNodes.length>v.children.length) node.lastChild.remove();
 if('value' in attrs && node.value!==attrs.value) node.value=attrs.value;
}
const div=(cls,...content)=>h('div',cls,...content);
const paths={
 cpu:'M7 4h10q3 0 3 3v10q0 3-3 3H7q-3 0-3-3V7q0-3 3-3M9 9h6v6H9zM8 1v3m8-3v3M8 20v3m8-3v3M1 8h3m-3 8h3m16-8h3m-3 8h3',
 ram:'M2 5h20v12H2zM5 9v4m4-4v4m5-4v4m5-4v4M5 17v3m4-3v3m6-3v3m4-3v3',
 disk:'M2 13l4-9h12l4 9v6H2zM2 13h20M6 16h1m3 0h1',
 temp:'M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0M12 9v9m6-12h3m-3 4h2',
 ports:'M2 5h20v13h-7v3H9v-3H2zM6 8v4m4-4v4m4-4v4m4-4v4',
 traffic:'M2 12h5l4-9 4 18 3-9h4',
 rx:'M12 3v17m-7-7 7 7 7-7',tx:'M12 21V4m-7 7 7-7 7 7',
 clock:'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20M12 6v6l4 2',
 optic:'M2 7h12v10H2zM14 10h6v4h-6M6 10v4m3-4v4m11-3h3',
 fan:'M12 9C4-1 0 12 9 12c-10 8 3 12 3 3 8 10 12-3 3-3 10-8-3-12-3-3M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4',
 warn:'M12 2 1 21h22zM12 9v5m0 3v1',
 expand:'M5 9l7 7 7-7'
};
function svg(box,cls,...body){
 return h('svg',{viewBox:box,class:'getlab-'+cls,fill:'none',stroke:'currentColor',
  'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},body);
}
const path=(d,width=1.7)=>h('path',{d,'stroke-width':width});
const icon=name=>svg('0 0 24 24','icon',path(paths[name]));
function router(){
 return svg('0 0 72 56','router',
  path('M7 27 16 11h40l9 16v16H7zM7 27h58M15 13V4m42 9V4',2.4),
  [14,21,28].map(cx=>h('circle',{cx,cy:35,r:1.6,fill:'currentColor'})),
  [39,49].map(x=>h('rect',{x,y:32,width:7,height:6,rx:1,'stroke-width':2})));
}
function jack(type,id){
 const metal='url(#'+id+')',dark='#182533',black='#060e18',led='var(--getlab-link)';
 const box=(x,y,width,height,rx,fill)=>h('rect',{x,y,width,height,rx,fill});
 const shape=(d,fill)=>h('path',{d,fill});
 const dot=(cx,cy,r,fill)=>h('circle',{cx,cy,r,fill});
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
 const cage=!['rj45','unknown'].includes(type),top=cage?10:4;
 const body=[h('defs',{},h('linearGradient',{id,x2:1,y2:1},
  ['#fafcff','#8797a6','#dbe4ea','#596775'].map((color,i)=>h('stop',{offset:[0,.32,.55,1][i],'stop-color':color})))),
  box(1,top,78,60-top,3,'#455366'),box(2,top,76,58-top,3,metal),
  shape('M4 '+(top+1)+'H76l-3 2H7Z','#e0e8ee')];
 function socket(){
  return [shape('M9 15H71V44H57V49H50V54H30V49H23V44H9Z',dark),
   shape('M13 18H67V40H54V46H47V51H33V46H26V40H13Z',black),
   shape('M13 40V18L19 24V35ZM67 40V18L61 24V35Z','#344050'),
   repeat(8,i=>[box(19+i*5.5,18,3.3,14,1,'#c68b32'),box(19+i*5.5,20,3.3,7,.6,'#ffdb7b')]),
   box(35,47,10,2,0,'#4e5e70')];
 }
 if(cage){
  body.push(box(8,15,64,38,2,dark),box(10,17,60,34,1,black));
  if(type==='empty'){
   body.push(shape('M10 17h60l-10 9H20Z','#394754'),shape('M10 51h60L60 42H20Z','#263543'),
    repeat(10,i=>box(21+i*3.9,32,2,5,0,'#a1824a')),box(32,47,16,3,1,black));
  }else{
   body.push(box(10,17,60,34,2,metal),box(12,19,56,30,2,dark));
   if(type==='copper') body.push(h('g',{transform:'translate(9 9) scale(.775 .74)'},socket()));
   else if(type==='sfp'||type==='fibre') body.push(box(17,23,46,22,3,'#465b70'),repeat(5,i=>box(26+6*i,28,2,12,1,dark)));
   else{
    const single=type==='sc';
    body.push(box(single?22:14,20,single?36:52,28,2,single?'#13a682':'#3984cc'));
    for(const x of single?[40]:[28,52]) body.push(box(x-10,23,20,22,1,black),box(x-4,21,8,4,0,dark),
     dot(x,35,8,'#46596a'),dot(x,35,5,'#e0e8ee'),dot(x,35,3,black));
   }
   body.push(h('path',{d:'M11 33V49Q11 54 16 54H64Q69 54 69 49V33',fill:'none',stroke:'#8292a2','stroke-width':3}));
  }
 }else if(type==='rj45') body.push(socket());
 else body.push(box(10,16,60,34,4,dark),h('path',{d:'M40 26V35M24 41V35H56V41',stroke:'#abbccc','stroke-width':3,fill:'none'}),
  box(34,20,12,8,1,'#e0e8ee'),box(18,39,12,7,1,'#e0e8ee'),box(50,39,12,7,1,'#e0e8ee'));
 for(const x of [10,58]) body.push(box(x,top+2,12,6,2,dark),box(x+1.5,top+3,9,4,1,led),box(x+2,top+3,7,1,.5,'#ffffffaa'));
 return h('svg',{class:'getlab-jack',viewBox:'0 0 80 64','aria-hidden':true},body,box(10,56,60,4,2,led));
}
function heading(name,text,extra){
 return div('heading',h('h3',{},icon(name),text),extra);
}
const badge=(state,label)=>h('span',{class:'getlab-badge getlab-'+state},label);
const pair=(label,value)=>div('pair',h('span',{},label),h('strong',{},value??'—'));
const clock=time=>new Date(time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
function trace(points,key,x,y){
 let move=true,d='';
 points.forEach((p,i)=>{
  if(!Number.isFinite(p[key])) {move=true;return;}
  if(i && p.t-points[i-1].t>12500) move=true;
  d+=(move?'M':'L')+x(p,i).toFixed(2)+' '+y(p[key]).toFixed(2);
  move=false;
 });
 return d;
}
function spark(points,key){
 const values=points.map(p=>p[key]).filter(Number.isFinite);
 if(values.length<2) return null;
 const min=Math.min(...values)-1,max=Math.max(...values)+1;
 const d=trace(points,key,(_,i)=>i*100/(points.length-1),v=>34-32*(v-min)/(max-min));
 return h('svg',{class:'getlab-spark',viewBox:'0 0 100 36',preserveAspectRatio:'none','aria-hidden':'true'},
  h('path',{d,fill:'none',stroke:'currentColor','stroke-width':2,'vector-effect':'non-scaling-stroke'}));
}
function meter(percent){
 return div('meter',h('i',{style:'width:'+(percent||0)+'%'}));
}
return baseclass.extend({spark,meter,h,patch,div,svg,path,icon,router,jack,heading,badge,pair,clock,trace});
