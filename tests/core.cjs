'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fixture=require('./fixture.cjs');
const F=require('../src/fit.js');
const {pack,wrap,activity,project,exportFit,binary,read}=F;
const u32=134,u16=132;
function paused(withLap=true){
  const parts=[],push=(id,fields)=>parts.push(...pack(id,fields)),t=1100000000;
  push(0,[[0,0,4],[1,u16,255],[4,u32,t]]);
  const timer=(s,v)=>push(21,[[253,u32,t+s],[0,0,0],[1,0,v]]);
  timer(0,0);
  for(let i=0;i<=90;i++){
    if(i===30)timer(i,1);
    if(i===60)timer(i,0);
    push(20,[[253,u32,t+i],[3,2,130+i%5],[5,u32,250*(i-Math.min(30,Math.max(0,i-30)))],[73,u32,2500]]);
  }
  timer(90,4);
  const times=[[253,u32,t+90],[2,u32,t],[7,u32,90000],[8,u32,60000],[9,u32,15000]];
  if(withLap)push(19,[...times,[13,u16,2500],[110,u32,2500]]);
  push(18,[...times,[5,0,1],[6,0,1],[14,u16,2500],[124,u32,2500]]);
  return wrap(parts);
}
test('pace parsing',()=>{
  for(const s of ['4:30','430','04：30','4′30″'])assert.equal(F.pace(s),270);
  for(const s of ['9:60','0:00','-2:20','4.3','1:2'])assert.equal(F.pace(s),null);
});
test('no changes are byte-identical, invalid CRC rejected',()=>{
  const src=fixture();assert.deepEqual(exportFit(activity(src),{}),src);
  src[100]^=1;assert.throws(()=>activity(src),/校验/);
});
test('timer pause is excluded from distance and speed',()=>{
  const a=activity(paused()),edits={0:{pace:300}},b=activity(exportFit(a,edits));
  assert.equal(b.total,20000);assert.equal(b.timer,60000);assert.equal(b.elapsed,90000);
  for(const p of b.records){
    assert.equal(p.hr,a.records[p.t].hr);
    if(p.t>=30&&p.t<60){assert.equal(p.speed,0);assert.equal(p.cm,10000)}
    else assert.equal(p.speed,3.333);
  }
  assert.equal(read(b.session,14),3333);assert.equal(read(b.session,124),3333);
  assert.equal(read(b.laps[0].m,110),3333);assert.equal(read(b.laps[0].m,13),3333);
  assert.equal(b.file.of(206).length,0);assert.equal(b.file.of(207).length,0);
});
test('one optional developer value is written only on the target lap, then removed',()=>{
  const a=activity(fixture()),v=activity(exportFit(a,{3:{lactate:3.25}}));
  assert.equal(v.total,a.total);assert.equal(v.laps[3].lactate,3.25);
  assert.equal(v.laps.filter(l=>l.m.d.dev.length).length,1);
  const c=activity(exportFit(v,{3:{lactate:null}}));
  assert.equal(c.file.of(206).length+c.file.of(207).length,0);
  assert.equal(c.laps.filter(l=>l.m.d.dev.length).length,0);
});
test('an activity with no laps accepts pace and optional lactate',()=>{
  const a=activity(paused(false)),b=activity(exportFit(a,{0:{pace:270,lactate:0}}));
  assert.equal(b.file.of(19).length,0);assert.equal(b.groups.length,0);
  assert.equal(read(b.file.of(206)[0],14),18);
  assert.equal(b.laps[0].lactate,0);assert.equal(b.total,22222);
});
test('classification and recalculation leave recovery and other laps untouched',()=>{
  const [a,b,c]=[0,1,2].map(i=>activity(fixture(i)));
  assert.deepEqual([a.kind,b.kind,c.kind],['间歇跑','轻松跑','长距离']);
  const fast=a.groups.filter(g=>g.role==='fast');assert.equal(fast.length,5);
  const edits=Object.fromEntries(fast.map(g=>[g.i,{pace:240}]));
  const calc=project(a,edits),out=activity(exportFit(a,edits));
  for(const l of out.laps)assert.equal(l.cm,fast.some(g=>g.i===l.i)?100000:a.laps[l.i].cm);
  assert.equal(out.total,calc.total);assert.equal(out.total,out.records.at(-1).cm);
});
test('unmarked speed repetitions are flagged without inventing lap boundaries',()=>{
  const start=1000000000,parts=pack(0,[[0,0,4]]);
  for(let s=0;s<240;s++)parts.push(...pack(20,[[253,u32,start+s],[6,u16,s%60<40?4100:2200]]));
  parts.push(...pack(18,[[2,u32,start],[5,0,1],[6,0,1],[8,u32,240000],[9,u32,83200]]));
  const a=activity(wrap(parts));
  assert.equal(a.kind,'间歇跑');assert(a.suspected);assert.equal(a.groups.length,0);
});
test('12-byte headers and other developer fields are retained on re-export',()=>{
  const t=1000000000,parts=pack(0,[[0,0,4]]);
  parts.push(...pack(207,[[1,13,Array(16).fill(10)],[3,2,0]]),...pack(206,[[0,2,0],[1,2,0],[2,2,2],[3,7,'Other']]));
  const times=[[2,u32,t],[7,u32,120000],[8,u32,120000],[9,u32,40000]];
  const [definition,bytes]=pack(19,times);
  definition[0]|=32;
  parts.push(definition,[1,0,1,0],bytes,[18],...pack(18,[...times,[5,0,1]]));
  const input=wrap(parts,Uint8Array.from([12,32,0,8,0,0,0,0,46,70,73,84]));
  const a=activity(exportFit(activity(input),{0:{pace:240,lactate:2.25}}));
  assert.equal(a.file.header.length,12);assert.equal(a.file.index,1);assert.equal(a.laps[0].lactate,2.25);
  assert.equal(a.laps[0].m.raw.at(-5),18);
  const b=activity(exportFit(a,{0:{lactate:null}}));
  assert.equal(b.laps[0].m.raw.at(-1),18);assert.equal(b.file.of(206).length,1);
});

function splitFile(spans=[]){
  const t=1100000000,parts=pack(0,[[0,0,4]]);
  for(let i=0;i<5;i++){
    parts.push(...pack(19,[[254,u16,i],[2,u32,t+60*i],[8,u32,60000],[9,u32,i%2?10000:22000],
      [23,0,5],[24,0,2],[71,u16,0]]));
  }
  for(const [kind,i,n] of spans)parts.push(...pack(312,[[0,0,kind],[67,u16,i],[68,u16,n]]));
  parts.push(...pack(18,[[2,u32,t],[5,0,1],[8,u32,300000],[9,u32,86000]]));
  return wrap(parts);
}
test('pace peaks and repeated workout step indices do not merge or label original laps',()=>{
  const a=activity(splitFile());
  assert.equal(a.kind,'间歇跑');assert.equal(a.groups.length,0);
  assert.equal(a.laps.length,5);assert(a.laps.every(l=>l.role===undefined));
  const b=activity(exportFit(a,{2:{pace:240,lactate:2.9}}));
  assert.deepEqual(b.laps.map(l=>l.cm),[22000,10000,25000,10000,22000]);
  assert.equal(b.groups.length,0);assert.equal(b.file.of(312).length,0);
  assert.equal(b.laps[2].lactate,2.9);
  const marked=activity(fixture(0,false));
  assert.equal(marked.groups.length,0);assert.equal(marked.laps.length,12);
});
test('only complete non-overlapping device splits enable groups',()=>{
  for(const spans of [
    [[3,0,5]], [[3,0,2],[4,3,2]], [[3,0,3],[4,2,3]], [[3,0,2],[4,2,4]],
    [[3,0,1],[4,1,1]], [[17,0,3],[18,3,2]]
  ])assert.deepEqual(activity(splitFile(spans)).groups,[]);
  const a=activity(splitFile([[3,3,2],[3,0,2],[4,2,1]]));
  assert.deepEqual(a.groups.map(g=>[g.i,g.n,g.role]),[[0,2,'fast'],[2,1,'rest'],[3,2,'fast']]);
  const b=activity(exportFit(a,{0:{pace:280},1:{pace:280,lactate:2.4}}));
  assert.deepEqual(b.groups.map(g=>[g.i,g.n]),[[0,2],[2,1],[3,2]]);
  assert.equal(b.file.of(19).length,5);
});
test('treadmill km/h input converts to fractional seconds per km',()=>{
  for(const s of ['12.5','12.50 km/h','12,5','１２．５','12.5KM/H'])assert.equal(F.paceFromKmh(s),288);
  assert.equal(F.paceFromKmh('12'),300);
  assert.equal(F.paceFromKmh('15'),240);
  assert.equal(F.paceFromKmh('13'),3600/13);
  for(const s of ['0','-1','', 'NaN','60.01','1.234','12.4.2','4:30','1e1'])assert.equal(F.paceFromKmh(s),null);
});
test('exported distance uses actual treadmill speed before display rounding and excludes pauses',()=>{
  const a=activity(paused()),pace=F.paceFromKmh('13');
  assert.equal(Math.round(pace),277);
  const b=activity(exportFit(a,{0:{pace}}));
  assert.equal(b.total,21667);
  assert.equal(b.laps[0].cm,21667);
  assert.equal(b.records.at(-1).cm,21667);
  assert.equal(b.records[10].speed,3.611);
  assert.equal(b.records[40].speed,0);
  assert.equal(b.records[30].cm,b.records[59].cm);
});
test('fast ranges are inclusive and skip warmup, recoveries and cooldown',()=>{
  const a=activity(fixture());
  const list=F.fastRange(a.groups,2,4);
  assert.deepEqual(list.map(g=>g.i),[3,5,7]);
  assert.deepEqual(F.fastRange(a.groups,5,5).map(g=>g.i),[9]);
  assert.equal(F.fastRange(a.groups,1,5).length,5);
  for(const args of [[0,1],[2,1],[4,6],[1.5,3],[NaN,1]]){
    assert.deepEqual(F.fastRange(a.groups,...args),[]);
  }
  assert.deepEqual(F.fastRange(activity(fixture(0,false)).groups,1,2),[]);
  const grouped=activity(splitFile([[3,0,2],[4,2,1],[3,3,2]]));
  assert.deepEqual(F.fastRange(grouped.groups,2,2).map(g=>[g.i,g.n]),[[3,2]]);
});
test('pace export keeps unrelated splits intact and includes unedited fast groups in totals',()=>{
  const t=1100000000,parts=pack(0,[[0,0,4]]);
  const push=(id,fields)=>parts.push(...pack(id,fields));
  for(let k=0;k<=30;k++)push(20,[[253,u32,t+k],[5,u32,300*k],[6,u16,3000]]);
  for(let i=0;i<3;i++){
    push(19,[[2,u32,t+10*i],[8,u32,10000],[9,u32,3000],[14,u16,4000]]);
    push(312,[[0,0,i===1?7:3],[67,u16,i],[68,u16,1],[2,u32,10000],
      [3,u32,3000],[4,u16,2999],[25,u16,3500]]);
  }
  // A timed stand segment inside the unedited recovery has its own zero peak.
  push(312,[[0,0,22],[9,u32,t+12],[27,u32,t+14],[2,u32,3000],[3,u32,0],[4,u16,0],[25,u16,0]]);
  push(312,[[0,0,17],[9,u32,t+2],[27,u32,t+5],[2,u32,4000],[3,u32,1200],[4,u16,3000],[25,u16,3100]]);
  push(313,[[0,0,3],[4,u32,20000],[5,u32,6000],[6,u16,3000],[7,u16,3500],[60,u32,3000]]);
  push(313,[[0,0,7],[4,u32,10000],[5,u32,3000],[6,u16,2999],[7,u16,3500],[60,u32,3000]]);
  push(18,[[2,u32,t],[5,0,1],[8,u32,30000],[9,u32,9000]]);
  const a=activity(wrap(parts)),b=activity(exportFit(a,{0:{pace:250}}));
  const splits=b.file.of(312),summaries=b.file.of(313);
  for(const i of [1,2,3])assert.deepEqual(splits[i].raw,a.file.of(312)[i].raw);
  assert.deepEqual(summaries[1].raw,a.file.of(313)[1].raw);
  assert.deepEqual([3,4,25].map(f=>read(splits[0],f)),[4000,4000,4000]);
  assert.deepEqual([3,4,25].map(f=>read(splits[4],f)),[1600,4000,4000]);
  assert.deepEqual([5,6,7,60].map(f=>read(summaries[0],f)),[7000,3500,4000,4000]);
});
function stepFile(){
  const t=1100000000,parts=pack(0,[[0,0,4]]);
  const push=(id,fields)=>parts.push(...pack(id,fields));
  for(let k=0;k<=22;k++){
    if([0,4,6,22].includes(k))push(21,[[253,u32,t+k],[0,0,0],[1,0,k===4?1:k===22?4:0]]);
    const cadence=k===1?[[4,2,89],[53,2,64]]:k===2?[[52,u16,90*256+128]]:
      k===3?[]:[[4,2,k===7?0:k===8?1:90]];
    push(20,[[253,u32,t+k],[6,u16,k===10?3750:3000],...cadence,...(k===9?[]:[[85,u16,10000+k]])]);
  }
  for(const i of [0,1]){
    const cm=i?2000:3000,step=11111+i;
    push(19,[[2,u32,t+12*i],[7,u32,i?10000:12000],[8,u32,10000],[9,u32,cm],
      [17,2,i?82:90],[80,2,0],[120,u16,step]]);
    push(312,[[0,0,i?4:3],[2,u32,10000],[3,u32,cm],[4,u16,cm],[29,u16,(i?82:90)*128],
      [39,u16,step],[67,u16,i],[68,u16,1]]);
    push(313,[[0,0,i?4:3],[4,u32,10000],[5,u32,cm],[6,u16,cm],[14,u16,(i?82:90)*128],[24,u16,step]]);
  }
  push(18,[[2,u32,t],[5,0,1],[7,u32,22000],[8,u32,20000],[9,u32,5000],
    [18,2,85],[92,2,64],[134,u16,10765]]);
  return wrap(parts);
}
test('speed edit recomputes step length at each cadence, without touching recovery or pauses',()=>{
  const a=activity(stepFile()),edits={0:{pace:F.paceFromKmh('13.5')}};
  const b=activity(exportFit(a,edits));
  assert.equal(b.records[0].step,12500);
  assert.equal(b.records[1].step,Math.round(2250000/179));
  assert.equal(b.records[2].step,Math.round(2250000/181));
  // Missing cadence, pause, zero cadence, uint16 overflow and unchanged speed.
  for(const k of [3,4,5,7,8,10])assert.equal(b.records[k].step,10000+k);
  assert.equal(b.records[6].step,12500);
  assert.equal(b.records[9].step,12500);
  assert.deepEqual(b.records.map(p=>p.cadence),a.records.map(p=>p.cadence));
  for(let k=12;k<b.records.length;k++)assert.equal(b.records[k].step,a.records[k].step);
  assert.deepEqual(b.laps.map(l=>l.step),[12500,11112]);
  assert.equal(read(b.file.of(312)[0],39),12500);
  assert.equal(read(b.file.of(313)[0],24),12500);
  for(const type of [19,312,313])assert.deepEqual(b.file.of(type)[1].raw,a.file.of(type)[1].raw);
  assert.equal(b.step,Math.round(2.875*600000/171));
  assert.equal(b.cadence,171);
  assert.equal(project(a,edits).groups[0].stepUpdate,12500);
  assert.deepEqual(exportFit(a,{0:{pace:1000/3}}),stepFile());
});
test('lactate, removing a speed edit and missing cadence preserve the device step length',()=>{
  const a=activity(stepFile()),onlyLactate=activity(exportFit(a,{0:{lactate:2.6}}));
  assert.equal(onlyLactate.step,a.step);
  assert.deepEqual(onlyLactate.laps.map(l=>l.step),a.laps.map(l=>l.step));
  assert.deepEqual(onlyLactate.records.map(p=>p.step),a.records.map(p=>p.step));
  assert.equal(project(a,{0:{lactate:2.6}}).groups[0].stepUpdate,undefined);
  const t=1100000000;
  for(const cadence of [[],[[18,2,0]],[[18,2,90]]]){
    const x=activity(wrap([...pack(0,[[0,0,4]]),...pack(18,[[2,u32,t],[5,0,1],[8,u32,60000],
      [9,u32,15000],[134,u16,10250],...cadence])]));
    const y=activity(exportFit(x,{0:{pace:300}}));
    assert.equal(y.step,x.cadence?11111:10250);
    assert.equal(y.hasLaps,false);
  }
});
test('missing average cadence can use recorded samples without inventing step length on other laps',()=>{
  const a=activity(fixture()),b=activity(exportFit(a,{1:{pace:240}}));
  assert.equal(a.laps[1].step,undefined);
  assert.equal(b.laps[1].step,Math.round(2500000/a.laps[1].cadence));
  assert.equal(b.laps[2].step,undefined);
  assert.equal(b.records[0].step,undefined);
  assert.equal(b.step,Math.round(b.total*10/b.timer*600000/b.cadence));
});
