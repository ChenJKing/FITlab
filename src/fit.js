// FITlab · FIT binary I/O. Retain opaque fields and vendor-specific messages.
const Fit = (() => {
'use strict';
const u16=0x84, u32=0x86, u8=2, epoch=631065600;
const appID=[0x46,0x49,0x54,0x6c,0x61,0x62,0x45,0xe6,0x88,0x6b,0x91,0x3c,0xd3,0xb9,0x01,0x27];
const round=Math.round, sum=(a,f)=>a.reduce((s,x)=>s+f(x),0), clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const requireFit=(b,msg='FIT 文件不完整或格式不支持')=>{if(!b)throw Error(msg)};
function crc(bytes) {
  let c=0;
  for(const byte of bytes){
    c^=byte;
    for(let i=0;i<8;i++) c=(c>>>1)^((c&1)?0xa001:0);
  }
  return c;
}
function concat(parts){
  const bytes=new Uint8Array(sum(parts,p=>p.length));
  let n=0;
  for(const p of parts){bytes.set(p,n);n+=p.length}
  return bytes;
}
function wrap(parts,header,dev=false){
  const data=concat(parts),h=header?.slice()||Uint8Array.of(14,32,0x4c,0x08,0,0,0,0,46,70,73,84,0,0);
  if(dev) h[1]=Math.max(h[1],32);
  const view=new DataView(h.buffer);
  view.setUint32(4,data.length,true);
  if(h.length===14)view.setUint16(12,crc(h.subarray(0,12)),true);
  const all=concat([h,data,[0,0]]);
  new DataView(all.buffer).setUint16(all.length-2,crc(all.subarray(0,-2)),true);
  return all;
}
function defBytes(d,fields=d.fields,dev=d.dev){
  const bytes=[64|d.local|(dev.length?32:0),0,d.le?0:1,...(d.le?[d.id&255,d.id>>8]:[d.id>>8,d.id&255]),fields.length];
  for(const f of fields) bytes.push(f.id,f.size,f.type);
  if(dev.length)bytes.push(dev.length);
  for(const f of dev)bytes.push(f.id,f.size,f.index);
  return Uint8Array.from(bytes);
}
function pack(id,values,local=15){
  const fields=[],payload=[local];
  for(const [num,type,v] of values){
    const raw=typeof v==='string'?[...new TextEncoder().encode(v),0]:Array.isArray(v)?v:
      Array.from({length:type===u32?4:type===u16?2:1},(_,i)=>(v>>>(8*i))&255);
    fields.push({id:num,size:raw.length,type});
    payload.push(...raw);
  }
  return [defBytes({id,local,le:true,fields,dev:[]}),Uint8Array.from(payload)];
}
function read(m,id){
  const f=m?.d.byId[id];
  if(!f)return;
  const v=m.view,offset=f.offset,le=m.d.le;
  let n,invalid;
  switch(f.type&31){
    case 0:case 2:case 10:case 13:n=v.getUint8(offset);invalid=f.type===10?0:255;break;
    case 4:case 11:n=v.getUint16(offset,le);invalid=(f.type&31)===11?0:65535;break;
    case 6:case 12:n=v.getUint32(offset,le);invalid=(f.type&31)===12?0:4294967295;break;
    case 7:return new TextDecoder().decode(m.raw.subarray(offset,offset+f.size)).split('\0')[0];
    default:return;
  }
  return n===invalid?undefined:n;
}
function binary(input){
  const b=input instanceof Uint8Array?new Uint8Array(input.buffer,input.byteOffset,input.byteLength):new Uint8Array(input);
  const h=b[0],v=new DataView(b.buffer,b.byteOffset,b.length);
  requireFit(b.length>=14&&(h===12||h===14)&&v.getUint32(8,false)===0x2e464954,'请选择完整的 .fit 运动文件');
  const end=h+v.getUint32(4,true);
  requireFit(end+2===b.length,'文件长度不匹配，可能被截断或含多个 FIT 文件');
  requireFit(crc(b)===0,'FIT 校验失败，文件可能已损坏');
  const defs=[],messages=[],types=new Map(),used=new Set();
  let off=h,last;
  while(off<end){
    const start=off,c=b[off++],compressed=!!(c&128),local=compressed?(c>>5)&3:c&15;
    if(!compressed&&(c&64)){
      const le=b[off+1]===0,id=v.getUint16(off+2,le),count=b[off+4];
      off+=5;
      const fields=[],dev=[],byId={};
      let size=1;
      for(let i=0;i<count;i++){
        const f={id:b[off++],size:b[off++],type:b[off++],offset:size};
        fields.push(f);byId[f.id]=f;size+=f.size;
      }
      const nDev=(c&32)?b[off++]:0;
      for(let i=0;i<nDev;i++){
        const f={id:b[off++],size:b[off++],index:b[off++],offset:size};
        used.add(f.index);dev.push(f);size+=f.size;
      }
      requireFit(off<=end&&size>0);
      defs[local]={id,local,le,size,fields,dev,byId,raw:b.subarray(start,off)};
      continue;
    }
    const d=defs[local];
    requireFit(d&&start+d.size<=end);
    off=start+d.size;
    const m={d,id:d.id,raw:b.subarray(start,off),view:new DataView(b.buffer,b.byteOffset+start,d.size)};
    if(compressed){
      requireFit(last!=null,'缺少压缩时间戳的基准时间');
      last+=((c&31)-(last&31)+32)%32;
      m.ts=last;
    }else{
      m.ts=read(m,253);
      if(m.ts!=null)last=m.ts;
    }
    if(m.id===207)used.add(read(m,3));
    messages.push(m);
    if(!types.has(m.id))types.set(m.id,[]);
    types.get(m.id).push(m);
  }
  const of=id=>types.get(id)||[];
  const own=of(207).find(m=>{
    const f=m.d.byId[1];
    return f?.size===16&&appID.every((x,i)=>x===m.raw[f.offset+i]);
  });
  return {b,header:b.slice(0,h),messages,of,used,index:read(own,3)};
}
function getLactate(m,index){
  const f=m?.d.dev.find(f=>f.index===index&&f.id===0&&f.size===4);
  if(!f)return null;
  const v=m.view.getFloat32(f.offset,m.d.le);
  return Number.isFinite(v)?round(v*100)/100:null;
}
// FIT stores running cycles per minute. Keep both steps and all fractional bits.
function cadenceOf(m){
  if(m.id===312||m.id===313){
    const avg=read(m,m.id===312?29:14);
    return avg==null?undefined:avg/64;
  }
  if(m.id===20){
    const precise=read(m,52);
    if(precise!=null)return precise/128;
  }
  const [whole,fraction]=m.id===20?[4,53]:m.id===19?[17,80]:[18,92];
  const value=read(m,whole);
  return value==null?undefined:2*(value+(read(m,fraction)??0)/128);
}
// FIT step_length and avg_step_length are uint16 in tenths of a millimetre.
// Undefined means leave the original field (including an absent field) alone.
function stepFromSpeed(speed,spm){
  if(!(speed>0&&spm>0))return;
  const step=round(speed*60*10000/spm);
  if(step>0&&step<65535)return step;
}
function sampleCadence(points){
  let weight=0,total=0;
  for(let i=0;i<points.length;i++){
    const p=points[i];
    if(p.paused||p.cadence==null)continue;
    const duration=(points[i+1]?.progress??1)-p.progress;
    if(duration>0){weight+=duration;total+=duration*p.cadence}
  }
  return weight?total/weight:undefined;
}
function lapCadence(laps){
  const ms=sum(laps,l=>l.ms);
  if(ms&&laps.every(l=>!l.ms||l.cadence!=null))return sum(laps,l=>l.ms*(l.cadence??0))/ms;
}
function groupMotion(laps,split){
  const cadence=cadenceOf(split)??lapCadence(laps);
  let step=read(split,39);
  if(step==null&&laps.length===1)step=laps[0].step;
  if(step==null&&laps.every(l=>l.step!=null&&l.cadence>0)){
    const weight=sum(laps,l=>l.ms*l.cadence);
    if(weight)step=round(sum(laps,l=>l.ms*l.cadence*l.step)/weight);
  }
  let stepUpdate;
  if(laps.some(l=>l.pace)&&sum(laps,l=>l.cm)!==read(split,3)){
    const pace=laps[0].pace;
    const speed=pace&&laps.every(l=>l.pace===pace)?1000/pace:sum(laps,l=>l.cm)*10/sum(laps,l=>l.ms);
    stepUpdate=stepFromSpeed(speed,cadence);
  }
  return {cadence,step,stepUpdate};
}
function activity(input){
  const file=binary(input),{of}=file;
  requireFit(of(18).length===1,'支持单次运动的 FIT 文件，请单独导出这次跑步');
  const session=of(18)[0],sport=read(session,5);
  requireFit(sport==null||sport===0||sport===1,'仅支持跑步运动');
  const sub=read(session,6),start=read(session,2)??read(of(19)[0],2)??of(20)[0]?.ts;
  const timer=read(session,8)??read(session,7),elapsed=read(session,7)??timer;
  requireFit(start!=null&&timer>0,'运动缺少时间信息');
  const records=of(20).filter(m=>m.ts!=null).map(m=>({m,t:m.ts-start,cm:read(m,5),speed:(read(m,73)??read(m,6))/1000,hr:read(m,3),
    cadence:cadenceOf(m),step:read(m,85)}));
  const total=read(session,9)??records.at(-1)?.cm??sum(of(19),l=>read(l,9)||0);
  const original=of(19),laps=[];
  let cursor=0,base=0;
  for(const [i,m] of (original.length?original:[session]).entries()){
    const ms=read(m,8)??read(m,7)??0,wall=read(m,7)??ms;
    const t=read(m,2)==null?cursor:read(m,2)-start;
    const cm=read(m,9)??(original.length<=1?total:null);
    requireFit(cm!=null&&t>=0&&(!i||t>=laps[i-1].t),'圈距离缺失或时间次序异常');
    const l={i,m:m===session?null:m,t,ms,wall,base,cm,hr:read(m,m===session?16:15),
      cadence:cadenceOf(m),step:read(m,m===session?134:120),
      max:(read(m,m===session?125:111)??read(m,m===session?15:14)??0)/1000,
      intensity:m===session?undefined:read(m,23),
      lactate:getLactate(m,file.index),points:[]};
    laps.push(l);base+=cm;cursor=t+wall/1000;
  }
  let k=0;
  for(const p of records){
    while(k+1<laps.length&&p.t>=laps[k+1].t)k++;
    laps[k].points.push(p);p.i=k;
  }
  const stops=[];
  let paused=null;
  for(const e of of(21).filter(e=>read(e,0)===0&&e.ts!=null).sort((a,b)=>a.ts-b.ts)){
    const type=read(e,1),t=e.ts-start;
    if(type===0&&paused!=null){stops.push([paused,t]);paused=null}
    if([1,4,8,9].includes(type)&&paused==null)paused=t;
  }
  if(paused!=null&&paused<elapsed/1000-1)stops.push([paused,elapsed/1000]);
  for(const l of laps){
    l.end=laps[l.i+1]?.t??Math.max(l.t+l.wall/1000,elapsed/1000);
    const gaps=stops.filter(([a,b])=>a<l.end&&b>l.t);
    const active=t=>t-l.t-sum(gaps,([a,b])=>Math.max(0,Math.min(t,b)-Math.max(l.t,a)));
    const span=active(l.end);
    for(const p of l.points){
      p.progress=span>0?clamp(active(p.t)/span,0,1):0;
      p.paused=gaps.some(([a,b])=>p.t>=a&&p.t<b);
    }
    l.cadence??=sampleCadence(l.points);
    if(!l.hr){
      const hrs=l.points.filter(p=>p.hr);
      if(hrs.length)l.hr=round(sum(hrs,p=>p.hr)/hrs.length);
    }
  }
  const a={file,session,start,date:(start+epoch)*1000,sub,timer,elapsed,total,laps,records,hasLaps:original.length>0,
    hr:read(session,16),cadence:cadenceOf(session)??lapCadence(laps),step:read(session,134),stops,
    indoor:sub===1||/treadmill|跑步机/i.test(read(session,110)||''),
    gps:records.some(p=>p.m.d.byId[0]&&p.m.view.getInt32(p.m.d.byId[0].offset,p.m.d.le)!==2147483647)};
  classify(a);
  return a;
}
// Look for repeated sustained speed changes when only distance auto-laps exist.
// A suggestion can change classification, never the original lap boundaries.
function speedIntervals(a){
  const bins=new Map();
  for(const p of a.records){
    if(p.t<0||p.paused||!Number.isFinite(p.speed)||p.speed>12)continue;
    const k=Math.floor(p.t/5);
    if(!bins.has(k))bins.set(k,[]);
    bins.get(k).push(p.speed);
  }
  const samples=[...bins].sort((a,b)=>a[0]-b[0]).map(([k,vs])=>[k,vs.sort((a,b)=>a-b)[vs.length>>1]]);
  if(samples.length<24)return false;
  const speeds=samples.map(x=>x[1]).sort((a,b)=>a-b);
  const slow=speeds[Math.floor(speeds.length*.17)],fast=speeds[Math.floor(speeds.length*.85)];
  if(fast<2||fast-slow<Math.max(.65,fast*.21))return false;
  const blocks=[];
  for(const [k,v] of samples){
    const prev=blocks.at(-1);
    const on=v>=slow+(fast-slow)*(prev?.on ? .40 : .60);
    if(!prev||on!==prev.on||k-prev.end>2)blocks.push({on,k,end:k});
    else prev.end=k;
  }
  const stable=blocks.filter(x=>x.end-x.k>=2);
  const efforts=[];
  for(let i=0;i<stable.length;i++){
    const b=stable[i];
    if(!b.on||b.end-b.k<4)continue;
    if(efforts.length&&(!stable[i-1]||stable[i-1].on||b.k-efforts.at(-1).end>72))efforts.length=0;
    efforts.push(b);
    if(efforts.length>=3){
      const lengths=efforts.slice(-3).map(x=>x.end-x.k+1);
      if(Math.max(...lengths)<=Math.min(...lengths)*1.45)return true;
    }
  }
  return false;
}
// Only explicit interval splits may define a training group. A workout step
// number can repeat, and Garmin can mark every distance lap as 'interval'.
function recordedGroups(a){
  if(!a.hasLaps)return [];
  const spans=a.file.of(312).map(m=>({split:m,kind:read(m,0),i:read(m,67),n:read(m,68)}))
    .filter(s=>s.kind>=3&&s.kind<=8).sort((x,y)=>x.i-y.i);
  if(spans.length<2)return [];
  // Do not fill gaps, guess indices, or resolve ambiguous overlaps.
  let next=0;
  for(const {i,n} of spans){
    if(i!==next||!n||i+n>a.laps.length)return [];
    next+=n;
  }
  if(next!==a.laps.length)return [];
  const recovery=spans.some(g=>g.kind===4||g.kind===7);
  const roles={3:recovery?'fast':'run',4:'rest',5:'warm',6:'cool',7:'rest',8:'other'};
  return spans.map(({i,n,kind,split})=>{
    const members=a.laps.slice(i,i+n);
    return {i,n,split,role:roles[kind],ms:sum(members,l=>l.ms),cm:sum(members,l=>l.cm)};
  });
}
// Classification is a library filter only. Never derive editing rows from pace.
function classify(a){
  a.groups=recordedGroups(a);
  const interval=a.groups.filter(g=>g.role==='fast').length>=2;
  const valid=a.laps.filter(l=>l.ms>=12000);
  const speeds=valid.map(l=>l.cm*10/l.ms);
  const peak=i=>speeds[i]>1.5&&(!i||speeds[i]>=speeds[i-1]*1.22)&&
    (i===speeds.length-1||speeds[i]>=speeds[i+1]*1.22);
  const alternating=speeds.some((_,i)=>i>=2&&peak(i)&&peak(i-2));
  const marked=valid.some((l,i)=>i>0&&i<valid.length-1&&[1,4].includes(l.intensity)&&
    [0,5].includes(valid[i-1].intensity)&&[0,5].includes(valid[i+1].intensity));
  a.suspected=!a.groups.length&&(marked||alternating||speedIntervals(a));
  a.kind=(interval||a.suspected)?'间歇跑':a.total>=1000000||a.timer>=4500000?'长距离':'轻松跑';
  a.reason=interval?'FIT 文件中有明确的跑步和恢复分组':a.suspected?
    '根据恢复标记或配速变化推测为间歇跑，仅用于分类。原文件没有完整分组':
    '未识别到重复间歇，按 10 km 或 75 分钟区分长距离与轻松跑';
}
function pace(text){
  const s=String(text).trim().replace(/[：′’']/g,':').replace(/[″"”]$/,'');
  const m=s.match(/^(\d{1,2}):([0-5]\d)$/)||s.match(/^(\d{1,2})([0-5]\d)$/);
  if(!m)return null;
  const seconds=Number(m[1])*60+Number(m[2]);
  return seconds>=60?seconds:null;
}
// Keep fractional seconds per kilometre in the draft. Only the display rounds.
function paceFromKmh(text){
  const s=String(text).normalize('NFKC').trim().replace(/\s*km\s*\/\s*h$/i,'').replace(',','.');
  if(!/^(?:\d{1,2}(?:\.\d{0,2})?|\.\d{1,2})$/.test(s))return null;
  const kmh=Number(s);
  return kmh>0&&kmh<=60?3600/kmh:null;
}
// Inclusive workout ordinals do not depend on hidden rows or native lap indices.
function fastRange(groups,from,to){
  const fast=groups.filter(g=>g.role==='fast');
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<from||to>fast.length)return [];
  return fast.slice(from-1,to);
}
function project(a,edits={}){
  let base=0;
  const laps=a.laps.map(l=>{
    const e=edits[l.i]||{};
    const cm=e.pace&&l.ms?round(l.ms*100/e.pace):l.cm;
    const pace=cm!==l.cm?e.pace:undefined;
    const stepUpdate=pace?stepFromSpeed(1000/pace,l.cadence):undefined;
    const speed=l.ms?cm*10/l.ms:0;
    const r={...l,cm,base,pace,speed,stepUpdate,max:pace?speed:Math.max(l.max,speed),lactate:'lactate' in e?e.lactate:l.lactate};
    base+=cm;
    return r;
  });
  const changed=laps.some(l=>l.pace),total=changed?base:a.total,speed=total*10/a.timer;
  const stepUpdate=!a.hasLaps?laps[0].stepUpdate:total!==a.total?stepFromSpeed(speed,a.cadence):undefined;
  const groups=a.groups.map(g=>({...g,...groupMotion(laps.slice(g.i,g.i+g.n),g.split)}));
  return {laps,groups,total,changed,speed,stepUpdate,max:laps.reduce((n,l)=>Math.max(n,l.max),0)};
}
function timeline(a,model){
  let prev=0;
  return a.records.map((p,i)=>{
    const l=model.laps[p.i],src=a.laps[p.i];
    let cm=p.cm,speed=p.speed;
    if(model.changed){
      const part=l.pace||cm==null?l.cm*p.progress:cm-src.base;
      cm=Math.max(prev,l.base+clamp(round(part),0,l.cm));
      if(i===a.records.length-1)cm=model.total;
      if(l.pace)speed=p.paused?0:1000/l.pace;
      prev=cm;
    }
    const speedChanged=l.pace&&!p.paused&&round(speed*1000)!==round(p.speed*1000);
    const stepUpdate=speedChanged?stepFromSpeed(speed,p.cadence):undefined;
    return {p,cm,speed,stepUpdate};
  });
}
function exportFit(a,edits){
  const model=project(a,edits),{file}=a,modified=new Map(),lactates=new Map();
  const hasLac=model.laps.some(l=>l.lactate!=null);
  if(!model.changed&&model.laps.every((l,i)=>l.lactate===a.laps[i].lactate))return file.b.slice();
  let index=file.index??0;
  if(file.index==null)while(file.used.has(index))index++;
  requireFit(!hasLac||index<255,'没有空余的开发者字段编号');
  const set=(m,field,value,addType)=>{
    if(!m||(!m.d.byId[field]&&!addType))return;
    if(!modified.has(m))modified.set(m,new Map());
    modified.get(m).set(field,{value:round(value),addType});
  };
  function setSummary(m,cm,speed,max,session=false){
    set(m,9,cm,u32);
    const slow=session?14:13,enh=session?124:110;
    set(m,slow,speed*1000,m.d.byId[enh]?null:u16);
    set(m,enh,speed*1000);
    set(m,slow+1,max*1000);set(m,enh+1,max*1000);
  }
  for(const l of model.laps){
    if(l.m&&l.pace)setSummary(l.m,l.cm,l.speed,l.max);
    if(l.m&&l.stepUpdate!=null)set(l.m,120,l.stepUpdate,u16);
    if(l.lactate!=null)lactates.set(l.m??a.session,l.lactate);
  }
  if(model.changed){
    requireFit(!a.records.some(p=>p.m.d.byId[8]),'此文件使用压缩速度距离字段，暂不支持修改配速');
    requireFit(!file.of(20).some(m=>m.ts==null),'采样点缺少时间戳，无法同步距离');
    setSummary(a.session,model.total,model.speed,model.max,true);
    if(model.stepUpdate!=null)set(a.session,134,model.stepUpdate,u16);
    const points=timeline(a,model);
    for(const {p,cm,speed,stepUpdate} of points){
      set(p.m,5,cm,u32);
      if(stepUpdate!=null)set(p.m,85,stepUpdate,u16);
      if(model.laps[p.i].pace){
        set(p.m,6,speed*1000,p.m.d.byId[73]?null:u16);set(p.m,73,speed*1000);
      }
    }
    // A lap can contain several run/walk/stand splits. Only rewrite a split
    // that intersects edited data, and never give it the entire lap's peak.
    const summaries=new Map();
    function upperBound(t){
      let lo=0,hi=points.length;
      while(lo<hi){const mid=(lo+hi)>>1;if(points[mid].p.t<=t)lo=mid+1;else hi=mid}
      return lo;
    }
    for(const m of file.of(312)){
      const i=read(m,67),n=read(m,68),ms=read(m,2),type=read(m,0);
      const start=read(m,9)-a.start,end=read(m,27)-a.start;
      let cm=read(m,3),peak=read(m,25),changed=false,stepUpdate;
      if(i!=null&&n&&i+n<=model.laps.length){
        const seg=model.laps.slice(i,i+n);
        changed=seg.some(l=>l.pace);
        if(changed){
          cm=sum(seg,l=>l.cm);
          peak=round(seg.reduce((s,l)=>Math.max(s,l.max),0)*1000);
          stepUpdate=groupMotion(seg,m).stepUpdate;
        }
      }else if(start<=end&&points.length&&cm!=null){
        const first=upperBound(start-1),limit=upperBound(end);
        let max=0;
        for(let k=first;k<limit;k++){
          const {p,speed}=points[k];
          if(model.laps[p.i].pace)changed=true;
          if(Number.isFinite(speed))max=Math.max(max,speed);
        }
        if(changed){
          const before=points[first-1],last=points[limit-1];
          cm=Math.max(0,last.cm-(before?.cm??0));
          peak=round(max*1000);
          if(ms&&cm!==read(m,3))stepUpdate=stepFromSpeed(cm*10/ms,cadenceOf(m));
        }
      }
      if(changed){
        set(m,3,cm);
        if(ms)set(m,4,cm*10000/ms);
        set(m,25,peak);
        if(stepUpdate!=null)set(m,39,stepUpdate,u16);
      }
      // A changed type's totals must still include its unedited splits.
      const s=summaries.get(type)||{changed:false,cm:0,peak:0,longest:0};
      s.changed ||= changed;
      s.cm+=cm??0;s.longest=Math.max(s.longest,cm??0);s.peak=Math.max(s.peak,peak??0);
      summaries.set(type,s);
    }
    for(const m of file.of(313)){
      const s=summaries.get(read(m,0)),ms=read(m,4);
      if(!s?.changed)continue;
      set(m,5,s.cm);if(ms)set(m,6,s.cm*10000/ms);
      set(m,7,s.peak);set(m,60,s.longest);
      const stepUpdate=ms?stepFromSpeed(s.cm*10/ms,cadenceOf(m)):undefined;
      if(stepUpdate!=null&&s.cm!==read(m,5))set(m,24,stepUpdate,u16);
    }
  }
  const parts=[],active=[],cache=new Map();
  function write(m,lac){
    const d=m.d,ed=modified.get(m),add=[];
    if(ed)for(const [id,e] of ed)if(!d.byId[id])add.push({id,type:e.addType,size:e.addType===u32?4:2});
    const strip=file.index!=null&&d.dev.some(f=>f.index===file.index&&f.id===0)&&m.id===(a.hasLaps?19:18);
    const key=add.map(f=>f.id).join(',')+'/'+(lac!=null);
    if(!cache.has(d))cache.set(d,new Map());
    let variant=cache.get(d).get(key);
    if(!variant){
      const keep=strip?d.dev.filter(f=>f.index!==file.index||f.id!==0):d.dev;
      const dev=lac==null?keep:[...keep,{id:0,index,size:4}];
      const diff=strip||add.length||lac!=null;
      const raw=diff?defBytes(d,d.fields.concat(add),dev):d.raw;
      variant={keep,raw,diff};cache.get(d).set(key,variant);
    }
    if(active[d.local]!==variant){parts.push(variant.raw);active[d.local]=variant}
    if(!ed&&!variant.diff){parts.push(m.raw);return}
    const cut=d.dev[0]?.offset??d.size;
    const raw=new Uint8Array(cut+sum(add,f=>f.size)+sum(variant.keep,f=>f.size)+(lac==null?0:4));
    raw.set(m.raw.subarray(0,cut));
    const v=new DataView(raw.buffer);
    let pos=cut;
    for(const f of add){f.offset=pos;pos+=f.size}
    if(ed)for(const [id,e] of ed){
      const f=d.byId[id]||add.find(x=>x.id===id);
      requireFit((f.size===4||f.size===2)&&e.value>=0&&e.value<(f.size===2?65535:4294967295),'数据超出 FIT 字段范围');
      if(f.size===2)v.setUint16(f.offset,e.value,d.le);
      else v.setUint32(f.offset,e.value,d.le);
    }
    for(const f of variant.keep){raw.set(m.raw.subarray(f.offset,f.offset+f.size),pos);pos+=f.size}
    if(lac!=null)v.setFloat32(pos,lac,d.le);
    parts.push(raw);
  }
  let announced=false;
  for(const m of file.messages){
    if(file.index!=null&&((m.id===207&&read(m,3)===file.index)||(m.id===206&&read(m,0)===file.index)))continue;
    if(hasLac&&!announced&&m.id!==0){
      parts.push(...pack(207,[[1,13,appID],[3,u8,index],[4,u32,1]]),
        ...pack(206,[[0,u8,index],[1,u8,0],[2,u8,0x88],[3,7,'Blood Lactate'],[8,7,'mmol/L'],[14,u16,a.hasLaps?19:18]]));
      active[15]=null;announced=true;
    }
    write(m,lactates.get(m));
  }
  const result=wrap(parts,file.header,hasLac);
  const check=activity(result);
  requireFit(check.file.of(19).length===file.of(19).length&&check.total===model.total&&check.laps.length===model.laps.length&&check.laps.every((l,i)=>l.cm===model.laps[i].cm&&l.lactate===model.laps[i].lactate),'导出复核未通过');
  requireFit(check.step===(model.stepUpdate??a.step)&&check.laps.every((l,i)=>l.step===(model.laps[i].stepUpdate??a.laps[i].step)),'平均步幅复核未通过');
  return result;
}
return {activity,fastRange,project,timeline,exportFit,pace,paceFromKmh,binary,read,pack,wrap,crc};
})();
if(typeof module!=='undefined')module.exports=Fit;
