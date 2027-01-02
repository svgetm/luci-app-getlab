// Synthetic samples only. No router data or user-provided markup.
const env={baseclass:{extend:x=>x},_:x=>x};
for(const name of ['values','model','ui','widgets/ports']){
 const code=await (await fetch('/'+name+'.js')).text();
 env[name.split('/').pop()]=new Function(...Object.keys(env),code)(...Object.values(env));
}
const styles=['A · Realistic','B · Modern Network','C · Industrial'];
const kinds=['RJ45','SC','LC Duplex','SFP RJ45','Empty cage','SFP','Ethernet'];
const speeds=[0,10,100,1000,2500,5000,10000,25000];
let serial=0;
function jack(style,type,speed,size){
 const id='metal'+serial++, modern=style===1, rugged=style===2;
 const metal=modern?'#9caec0':'url(#'+id+')', light='#e0e8ee', dark='#182533', black='#060e18';
 const led='var(--s'+speed+',var(--s0))';
 const box=(x,y,w,h,r,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
 const path=(d,c)=>`<path d="${d}" fill="${c}"/>`;
 const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
 const cage=type!=='RJ45'&&type!=='Ethernet';
 const top=cage?10:4, radius=modern?7:rugged?1:3;
 let art=box(1,top,78,60-top,radius,'#455366')+box(2,top,76,58-top,radius,metal);
 if(!modern) art+=path('M4 '+(top+1)+'H76l-3 2H7Z',light);
 if(rugged) for(const x of [5,75]){
  art+=repeat(5,i=>box(x-2,21+i*5,4,2,0,'#465461'));
  for(const y of [top+4,53]) art+=dot(x,y,2.4,'#34414e')+dot(x,y,1.6,light)+box(x-1,y-.4,2,.8,0,dark);
 }
 if(cage){
  art+=box(8,15,64,38,2,dark)+box(10,17,60,34,1,black);
  if(type==='Empty cage'){
   art+=path('M10 17h60l-10 9H20Z','#394754')+path('M10 51h60L60 42H20Z','#263543');
   art+=repeat(10,i=>box(21+i*3.9,32,2,5,0,'#a1824a'));
   art+=box(32,47,16,3,1,black);
  }else{
   art+=box(10,17,60,34,2,metal)+box(12,19,56,30,2,dark);
   if(type==='SFP RJ45') art+='<g transform="translate(9 9) scale(.775 .74)">'+socket()+'</g>';
   else if(type==='SFP') art+=box(17,23,46,22,3,'#465b70')+repeat(5,i=>box(26+6*i,28,2,12,1,dark));
   else {
    const single=type==='SC';
    art+=box(single?22:14,20,single?36:52,28,2,single?'#13a682':'#3984cc');
    for(const x of single?[40]:[28,52]){
     art+=box(x-10,23,20,22,1,black)+box(x-4,21,8,4,0,dark)+dot(x,35,8,'#46596a')+dot(x,35,5,light)+dot(x,35,3,black);
    }
   }
   if(!modern) art+='<path d="M11 33V49Q11 54 16 54H64Q69 54 69 49V33" fill="none" stroke="#8292a2" stroke-width="3"/>';
  }
 }else if(type==='RJ45') art+=socket();
 else art+=box(10,16,60,34,4,dark)+'<path d="M40 26V35M24 41V35H56V41" stroke="#abbccc" stroke-width="3" fill="none"/>'+box(34,20,12,8,1,light)+box(18,39,12,7,1,light)+box(50,39,12,7,1,light);
 function socket(){
  return path('M9 15H71V44H57V49H50V54H30V49H23V44H9Z',dark)+
   path('M13 18H67V40H54V46H47V51H33V46H26V40H13Z',black)+
   (modern?'':path('M13 40V18L19 24V35ZM67 40V18L61 24V35Z','#344050'))+
   repeat(8,i=>box(19+i*5.5,18,3.3,14,1,'#c68b32')+box(19+i*5.5,20,3.3,7,.6,'#ffdb7b'))+
   box(35,47,10,2,0,'#4e5e70');
 }
 for(const x of [10,58]){
  art+=box(x,top+2,12,6,2,dark)+box(x+1.5,top+3,9,4,1,led);
  if(!modern&&speed) art+=box(x+2,top+3,7,1,.5,'#ffffffaa');
 }
 art+=box(10,56,60,4,2,led);
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" viewBox="0 0 80 64" role="img" aria-label="${type} · ${speed?speed+' Mbps':'Offline'}">
 <defs><linearGradient id="${id}" x2="${rugged?0:1}" y2="1"><stop stop-color="#fafcff"/><stop offset=".32" stop-color="#8797a6"/><stop offset=".55" stop-color="#dbe4ea"/><stop offset="1" stop-color="#596775"/></linearGradient></defs>${art}</svg>`;
}
const add=(parent,tag,cls='',text='')=>{
 const node=document.createElement(tag);node.className=cls;node.textContent=text;parent.append(node);return node;
};
for(const theme of ['light','dark']){
 const section=add(document.querySelector('main'),'section',theme);
 const root=add(section,'div','getlab-root');
 add(root,'h2','',theme==='light'?'Light':'Dark');
 const compare=add(root,'div','compare');
 styles.forEach((title,i)=>{
  const panel=add(compare,'article');
  add(panel,'h2','',title);
  kinds.forEach((kind,k)=>{
   const row=add(panel,'div','sample');
   add(row,'span','',kind);
   for(const size of [32,40,48,64]) row.insertAdjacentHTML('beforeend',jack(i,kind,k===4||size===40?0:speeds[k+1],size));
  });
  const strip=add(panel,'div','strip');
  speeds.forEach(speed=>add(strip,'small','',speed||'Off').insertAdjacentHTML('afterbegin',jack(i,'RJ45',speed,32)));
 });
 styles.forEach((title,i)=>{
  add(root,'h2','',title);
  const target=add(root,'div'),state={};
  const ports=kinds.map((kind,k)=>{
   const speed=[2500,1000,25000,10000,0,5000,100][k];
   return {name:k===6?'wan':'lan'+(k+1),label:kind,connector:kind,speed,link:{carrier:!!speed,duplex:'full'},
    stats:{rx_bytes:3850000000,tx_bytes:850000000,rx_errors:0,tx_errors:0,rx_dropped:0,tx_dropped:0},
    d:{mtu:1500},rx:speed?speed*120000:null,tx:speed?speed*30000:null,utilization:speed?12:null};
  });
  function render(){
   env.ui.patch(target,env.ports.render({ports},state,render));
   target.querySelectorAll('.getlab-face').forEach((face,k)=>{
    face.title=kinds[k];
    face.firstElementChild.outerHTML=jack(i,kinds[k],ports[k].speed,48);
   });
  }
  render();
 });
}
