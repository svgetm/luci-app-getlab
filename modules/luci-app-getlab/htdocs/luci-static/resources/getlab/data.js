'use strict';
'require baseclass';
'require getlab.common.client as client';
'require getlab.model as model';
'require getlab.optics as optics';
'require uci';
'require getlab.common.optional as optional';

const {call,read}=client;
const inventory=call('luci','getBuiltinEthernetPorts');
const board = call('system','board');
const sources = {
 sys:call('system','info'), dev:call('luci-rpc','getNetworkDevices'),
 physical:call('getlab','physicalPorts'), metrics:call('getlab','metrics'),
 routes:call('network.interface','dump')
};

async function labels() {
 const result = new Map();
 try {
  await uci.load('network');
  for (const x of uci.sections('network','device'))
   if (typeof x?.description === 'string') result.set(x.name,x.description);
 } catch { /* Optional UCI access */ }
 return result;
}

return baseclass.extend({
 create() {
  const thresholds=call('getlab','opticalThresholds');
  const supplement=optics.enrich(()=>read(thresholds));
  const list = optional.reader('luci.sfp-info','list');
  let once, pending, builtin, retryAt=0;
  async function boardPorts(){
   if(performance.now()>=retryAt){
    builtin=await read(inventory);
    retryAt=model.builtinPorts(builtin)?Infinity:performance.now()+60000;
   }
   return builtin;
  }
  async function sample() {
   once ??= Promise.all([read(board),labels()]);
   const [[device,descriptions],sfp,values,ports] = await Promise.all([
    once,list(),Promise.all(Object.values(sources).map(read)),boardPorts()
   ]);
   return {builtin:ports,device,descriptions,sfp:await supplement(sfp,performance.now()),...Object.fromEntries(Object.keys(sources).map((k,i)=>[k,values[i]]))};
  }
  return () => pending ??= sample().finally(()=>{pending=null;});
 }
});
