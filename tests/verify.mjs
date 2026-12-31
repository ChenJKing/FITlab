import fixture from './fixture.cjs';
import Fit from '../src/fit.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {Decoder,Stream}=await import(process.argv[2]);
const data=[0,1,2].map(i=>fixture(i));
const dir=process.argv[3];
if(dir) for(const name of fs.readdirSync(dir).filter(n=>/\.fit$/i.test(n)))data.push(fs.readFileSync(dir+'/'+name));
let kinds={},ok=0,updatedSteps=0,keptSteps=0;
for(const b of data){
 const a=Fit.activity(b),g=a.groups.find(g=>g.role==='fast')||a.groups[1]||a.groups[0]||{i:0,n:1};
 kinds[a.kind]=(kinds[a.kind]||0)+1;
 const edits={};
 for(let i=g.i;i<g.i+g.n;i++)edits[i]={pace:272};
 edits[g.i+g.n-1].lactate=3.67;
 const result=Fit.exportFit(a,edits);
 const d=new Decoder(Stream.fromByteArray(result));
 assert(d.checkIntegrity());
 const {messages:m,errors}=d.read();
 assert.deepEqual(errors,[]);
 const l=m.lapMesgs, s=m.sessionMesgs[0], p=m.recordMesgs;
 assert.equal(l.length,a.file.of(19).length);
 const after=Fit.activity(result);
 assert.deepEqual(after.groups.map(g=>[g.i,g.n]),a.groups.map(g=>[g.i,g.n]));
 const selected=a.laps.slice(g.i,g.i+g.n);
 for(const lap of a.laps){
   if(!edits[lap.i])assert.deepEqual(after.laps[lap.i].m.raw,lap.m.raw);
 }
 const splits=after.file.of(312);
 assert.equal(splits.length,a.file.of(312).length);
 for(const [i,split] of a.file.of(312).entries()){
   const first=Fit.read(split,67),count=Fit.read(split,68);
   const from=Fit.read(split,9)-a.start,to=Fit.read(split,27)-a.start;
   const overlaps=first!=null&&count&&first+count<=a.laps.length
     ?selected.some(lap=>lap.i>=first&&lap.i<first+count)
     :selected.some(lap=>to>=lap.t&&from<lap.end);
   if(!overlaps)assert.deepEqual(splits[i].raw,split.raw);
 }
 const changed=l[g.i];
 assert(Math.abs(changed.totalDistance-changed.totalTimerTime*1000/272)<0.006);
 assert(Math.abs(l.reduce((s,x)=>s+x.totalDistance,0)-s.totalDistance)<0.001);
 assert(Math.abs(p.at(-1).distance-s.totalDistance)<0.001);
 assert(p.every((x,i)=>!i||x.distance>=p[i-1].distance));
 assert.equal(p.length,a.records.length);
 // The official SDK reports millimetres and cadence in running cycles/min.
 for(const [i,r] of p.entries()){
   const src=a.records[i];
   const spm=2*(r.cadence256??(r.cadence+(r.fractionalCadence??0)));
   if(Number.isFinite(spm))assert.equal(spm,src.cadence);
   const candidate=Math.round(1000/272*600000/spm);
   const changedSpeed=edits[src.i]&&!src.paused&&Math.round(src.speed*1000)!==Math.round(1e6/272);
   const computed=changedSpeed&&candidate>0&&candidate<65535;
   const expected=computed?candidate:src.step;
   assert.equal(r.stepLength,expected==null?undefined:expected/10);
   if(computed)updatedSteps++;else keptSteps++;
 }
 for(const lap of selected){
   const msg=l[lap.i];
   const spm=msg.avgCadence==null?lap.cadence:2*(msg.avgCadence+(msg.avgFractionalCadence??0));
   const step=Math.round(1000/272*600000/spm);
   if(step>0&&step<65535)assert.equal(msg.avgStepLength,step/10);
 }
 const sessionStep=Math.round(s.totalDistance/s.totalTimerTime*600000/a.cadence);
 if(sessionStep>0&&sessionStep<65535&&after.total!==a.total)assert.equal(s.avgStepLength,sessionStep/10);
 assert.equal(m.fieldDescriptionMesgs.at(-1).units,'mmol/L');
 assert(Math.abs(Object.values(l[g.i+g.n-1].developerFields).at(-1)-3.67)<.0001);
 const restored=Fit.exportFit(Fit.activity(result),{[g.i+g.n-1]:{lactate:null}});
 assert.equal(Fit.binary(restored).of(206).length,a.file.of(206).length);
 ok++;
}
console.log(ok,kinds,{updatedSteps,keptSteps});
