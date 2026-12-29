'use strict';
'require baseclass';

const svgTags=new Set(['svg','path','line','circle','rect','polyline','polygon','g','title']);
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
function jack(type){
 const pins=Array.from({length:8},(_,i)=>'M'+(13+i*3.1)+' 10v5').join('');
 const body=type==='rj45'?[path('M4 3h40v33H4zM9 8h30v17h-7v4h-4v3h-8v-3h-4v-4H9z'),path(pins,1.3),path('M8 32h5m22 0h5',2)]:
 type==='sfp'?[path('M2 7h44v26H2zM6 11h36v17H6zM9 15h13v9H9zM26 15h13v9H26zM17 33v4h14v-4'),path('M12 19h7m10 0h7M9 4h30',2)]:
 [path('M4 5h40v30H4zM9 10h30v18H9zM16 20h16m-5-5 5 5-5 5m-6-10-5 5 5 5')];
 return svg('0 0 48 40','jack',body);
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
return baseclass.extend({h,patch,div,svg,path,icon,router,jack,heading,badge,pair,clock,trace});
