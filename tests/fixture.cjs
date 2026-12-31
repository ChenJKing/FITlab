'use strict';
const {pack,wrap}=require('../src/fit.js');
const u16=0x84,u32=0x86,u8=2,epoch=631065600,round=Math.round;
module.exports=function fixture(kind=0,withSplits=kind===0,fastCount=5){
  const start=Date.UTC(2026,11,18-kind*2,10+kind,30)/1000-epoch;
  const plan=kind===0?[[480,350,2],...Array.from({length:fastCount},(_,i)=>[[240,259-i*2,0],[120,425+i*4,4]]).flat(),[360,366,3]]:
    Array.from({length:kind===1?6:13},(_,i)=>[340+round(Math.cos(i)*10)+kind*6,340+round(Math.cos(i)*10)+kind*6,0]);
  const parts=[];
  const push=(id,values,local)=>parts.push(...pack(id,values,local));
  push(0,[[0,0,4],[1,u16,255],[2,u16,1],[4,u32,start]],0);
  push(21,[[253,u32,start],[0,0,0],[1,0,0]],1);
  let t=0,total=0,hr=94,heart=0,peak=0,seed=78;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const rec=(time,cm,v,hr)=>pack(20,[[253,u32,start+time],[5,u32,cm],[6,u16,round(v*1000)],[3,u8,round(hr)],[4,u8,round(70+v*5)]],2);
  parts.push(...rec(0,0,1000/plan[0][1],hr));
  for(const [i,[duration,pace,intensity]] of plan.entries()){
    const from=t,base=total;
    let lh=0,max=0;
    for(let j=1;j<=duration;j++){
      t++;
      const v=1000/pace*(1+0.016*Math.sin(t/12)+0.007*Math.sin(t/3)+0.028*(rand()-.5));
      max=Math.max(max,v);
      hr+=((intensity===4?126:pace<300?169+i*.65:138)+4*Math.sin(t/65)-hr)/34+1.1*(rand()-.5);
      lh+=hr;heart+=hr;total+=v*100;
      parts.push(rec(t,round(total),v,hr)[1]);
    }
    const cm=round(total)-round(base);peak=Math.max(max,peak);
    push(19,[[253,u32,start+t],[254,u16,i],[2,u32,start+from],[0,0,9],[1,0,1],[7,u32,duration*1000],[8,u32,duration*1000],[9,u32,cm],[13,u16,round(cm*10/duration)],[14,u16,round(max*1000)],[15,u8,round(lh/duration)],[23,0,intensity],[24,0,kind?2:1],[25,0,1]],3);
  }
  if(withSplits)for(const [i,[,,intensity]] of plan.entries()){
    push(312,[[0,0,({0:3,2:5,3:6,4:7})[intensity]],[67,u16,i],[68,u16,1]],6);
  }
  push(21,[[253,u32,start+t],[0,0,0],[1,0,4]],1);
  push(18,[[253,u32,start+t],[254,u16,0],[2,u32,start],[5,0,1],[6,0,kind?0:1],[7,u32,t*1000],[8,u32,t*1000],[9,u32,round(total)],[14,u16,round(total*10/t)],[15,u16,round(peak*1000)],[16,u8,round(heart/t)],[18,u8,86],[25,u16,0],[26,u16,plan.length],[0,0,8],[1,0,1]],4);
  push(34,[[253,u32,start+t],[0,u32,t*1000],[1,u16,1],[2,0,0],[3,0,26],[4,0,1]],5);
  return wrap(parts);
}
