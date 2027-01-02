'use strict';
'require baseclass';
'require poll';
return baseclass.extend({start(root,sample,paint,update,interval=5){
  let busy=false,registering=true;
  const tick=async()=>{
   // LuCI may run the first tick synchronously inside add(), before mount.
   // load() already provided that sample.
   if(registering) return;
   if(!root.isConnected){poll.remove(tick);update.dispose?.();return;}
   if(busy) return;
   busy=true;
   try {
    const raw=await sample();
    if(root.isConnected) paint(raw);
   } finally {busy=false;}
  };
  poll.add(tick,interval);
  registering=false;
}});
