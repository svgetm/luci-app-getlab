'use strict';
'require baseclass';
const num=Number.isFinite;
const fixed=(x,n=1)=>num(x)?x.toFixed(n):'—';
const temperature=x=>fixed(x)+' °C';
function formatter(labels){
function unit(value,bytes=false) {
 const scale=bytes?1024:1000;
 const units=bytes?['B','KiB','MiB','GiB','TiB','PiB']:
  labels;
 let i=0;
 while (value>=scale && i<units.length-1) {value/=scale;i++;}
 return [scale**i,units[i]];
}
function format(value,bytes=false) {
 if (!num(value)||value<0) return '—';
 const [scale,suffix]=unit(value,bytes);
 const n=value/scale;
 return Number(n.toFixed(n>=100?0:n>=10?1:2))+' '+suffix;
}
return {unit,format};
}
class Ring {
 constructor(){this.buffer=new Array(181);this.index=0;this.length=0;}
 push(point){
  this.buffer[this.index]=point;
  this.index=(this.index+1)%181;
  this.length=Math.min(181,this.length+1);
 }
 points(minutes=15){
  const result=[];
  const end=this.buffer[(this.index+180)%181]?.t;
  for(let i=this.length;i>0;i--){
   const p=this.buffer[(this.index+181-i)%181];
   if(end-p.t<=Math.min(minutes,15)*60000) result.push(p);
  }
  return result;
 }
}
return baseclass.extend({formatter,Ring,fixed,temperature});
