'use strict';
'require view';
'require getlab.common.watch as watch';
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
  watch.start(root,this.sample,paint,update);
  return E('div',{},[E('link',{rel:'stylesheet',href:L.resource('getlab/dashboard.css')+'?layout=3'}),root]);
 },
 handleSave:null,handleSaveApply:null,handleReset:null
});
