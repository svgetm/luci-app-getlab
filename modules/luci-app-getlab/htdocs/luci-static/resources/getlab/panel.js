'use strict';
'require baseclass';
'require getlab.common.ui as ui';
'require getlab.widgets.device as device';
'require getlab.widgets.overview as overview';
'require getlab.widgets.ports as ports';
'require getlab.widgets.traffic as traffic';
'require getlab.widgets.optical as optical';
'require getlab.widgets.sensors as sensors';

const widgets={device,overview,ports,traffic,optical,sensors};
return baseclass.extend({
 register(name,widget){
  if(!/^[a-z][a-z0-9-]*$/.test(name)||name in widgets||typeof widget?.render!=='function') throw Error('Invalid widget');
  widgets[name]=widget;
 },
 mount(root,order=Object.keys(widgets)){
  root.classList.add('getlab-root');
  let snapshot,observer;
  const refreshers=order.map(name=>{
   const node=document.createElement('section'),state={};
   node.className='getlab-slot getlab-slot-'+name;
   root.appendChild(node);
   function refresh(){
    try {
     const tree=widgets[name].render(snapshot,state,refresh);
     if(node.hidden!==!tree) node.hidden=!tree;
     if(tree) ui.patch(node,tree);
     else if(node.firstChild) node.replaceChildren();
    } catch (e) {
     node.hidden=false;
     ui.patch(node,ui.div('error',_('Widget unavailable','getlab')));
     console.error('GetLab',name,e);
    }
   }
   if(name==='ports'&&typeof ResizeObserver!=='undefined'){
    observer=new ResizeObserver(([entry])=>{
     const width=entry.contentRect.width;
     if(width>0&&state.width!==width){state.width=width;if(snapshot) refresh();}
    });
    observer.observe(node);
   }
   return refresh;
  });
  const update=data=>{snapshot=data;for(const refresh of refreshers) refresh();};
  update.dispose=()=>observer?.disconnect();
  return update;
 }
});
