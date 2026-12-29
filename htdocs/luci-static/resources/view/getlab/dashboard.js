'use strict';
'require view';
'require poll';
'require getlab.data as data';
'require getlab.model as model';
'require getlab.panel as panel';

return view.extend({
 load() {
  this.sample=data.create();
  return this.sample();
 },
 render(first) {
  const root=E('div'),update=panel.mount(root),process=model.create();
  const paint=raw=>update(process(raw));
  paint(first);
  let busy=false,registering=true;
  const tick=async()=>{
   // LuCI may run the first tick synchronously inside add(), before mount.
   // load() already provided that sample.
   if(registering) return;
   if(!root.isConnected){poll.remove(tick);update.dispose?.();return;}
   if(busy) return;
   busy=true;
   try {
    const raw=await this.sample();
    if(root.isConnected) paint(raw);
   } finally {busy=false;}
  };
  poll.add(tick,5);
  registering=false;
  return E('div',{},[E('link',{rel:'stylesheet',href:L.resource('getlab/dashboard.css')+'?layout=2'}),root]);
 },
 handleSave:null,handleSaveApply:null,handleReset:null
});
