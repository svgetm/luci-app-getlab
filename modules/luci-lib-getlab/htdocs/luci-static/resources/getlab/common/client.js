'use strict';
'require baseclass';
'require rpc';
const call = (object, method) => rpc.declare({object, method, reject:true});
async function read(fn) {
 try {
  const x = await fn();
  return x && typeof x === 'object' && !Array.isArray(x) ? x : {};
 } catch { return {}; }
}

return baseclass.extend({call,read});
