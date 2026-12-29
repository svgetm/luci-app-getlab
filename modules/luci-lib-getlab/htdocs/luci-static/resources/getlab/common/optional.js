'use strict';
'require baseclass';
'require rpc';

// Named lookups in LuCI 25.12 can omit methods with no arguments.
async function available(object) {
 const result = await rpc.list();
 const names = result?.length === 1 && Array.isArray(result[0]) ? result[0] : result;
 if (!Array.isArray(names) || !names.every(name => typeof name === 'string'))
  throw new Error('Invalid RPC list');
 return names.includes(object);
}

return baseclass.extend({
 reader(object, method) {
  const invoke = rpc.declare({object, method, reject:true});
  let present = false, next = 0;
  // Called by the view's existing poll. Only confirmed absence returns null.
  return async function() {
   const now = performance.now();
   try {
    if (now >= next) {
     present = await available(object);
     next = now + 60000;
    }
    if (!present) return null;
    const data = await invoke();
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
   } catch {
    next = 0;
    return {};
   }
  };
 }
});
