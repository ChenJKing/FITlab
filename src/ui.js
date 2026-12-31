'use strict';
const $=id=>document.getElementById(id);
const paths={
 upload:'M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
 plus:'M12 5v14M5 12h14',filter:'M3 6h18M6 12h12M9 18h6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2c-1.5 1-2 1.3-2 3M12 17h.01',
 shield:'M12 2 3.8 5.4V11c0 5 3.7 9.1 8.2 11 4.5-1.9 8.2-6 8.2-11V5.4ZM8.5 11.5l2.5 2.6 4.8-5',
 down:'m6 9 6 6 6-6',calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18',
 file:'M5 3h9l5 5v13H5ZM14 3v6h5M8 13h8M8 17h6',
 undo:'M3 10h11a6 6 0 0 1 0 12H9M3 10l5-5M3 10l5 5',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
 sheet:'M3 4h18v16H3ZM3 10h18M3 15h18M10 4v16',
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 edit:'M4 16 16.5 3.5a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1ZM14 6l4 4',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.2',x:'m6 6 12 12M18 6 6 18',
 route:'M8 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm0 0h9a3 3 0 1 1 0 6H7a3 3 0 1 0 0 6h9m5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
 clock:'M21 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM10 2h4m-2 3V2m0 12 4-4m4-4-1 1',
 speed:'M3 19a10 10 0 1 1 18 0M12 15l5-6M5 14h1M9 8l-1-1m4 0V5m7 9h-1M11 15a1 1 0 1 1 2 0 1 1 0 1 1-2 0',
 heart:'M12 21S2 15 2 8.8C2 3 9 1.5 12 6c3-4.5 10-3 10 2.8C22 15 12 21 12 21ZM3 12h5l2-3 3 6 2-3h6',
 step:'M3 6v12M21 6v12M6 12h12M9 9l-3 3 3 3M15 9l3 3-3 3',
 cadence:'M2 13h4l4-10 4 18 4-11 2 3h2'
};
const icon=k=>'<i><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg></i>';
document.querySelectorAll('i[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
const pad=x=>String(x).padStart(2,'0'),fmt=s=>{s=Math.round(s);return (s>=3600?Math.floor(s/3600)+':':'')+pad(Math.floor(s/60)%60)+':'+pad(s%60)};
const paceFormat=v=>v>0&&Number.isFinite(v)?Math.floor(Math.round(v)/60)+':'+pad(Math.round(v)%60):'—';
const speedFormat=pace=>pace>0&&Number.isFinite(pace)?String(Number((3600/pace).toFixed(2))):'';
const stepFormat=(step,digits=2)=>step==null?'—':(step/10000).toFixed(digits);
const cadenceFormat=spm=>spm==null?'—':String(Math.round(spm));
function rateValue(input){
  return input.dataset.field==='speed'?Fit.paceFromKmh(input.value):Fit.pace(input.value);
}
function syncRate(input,container){
  const speed=input.dataset.field==='speed';
  const other=container.querySelector(speed?'[data-field=pace]':'[data-field=speed]');
  const pace=rateValue(input);
  other.value=pace?(speed?paceFormat(pace):speedFormat(pace)):'';
  return pace;
}
const km=(cm,n=2)=>(cm/1e5).toFixed(n);
const dateStr=(v,short=false)=>{const d=new Date(v);return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join(short?'.':' / ')+'  '+pad(d.getHours())+':'+pad(d.getMinutes())};
const roles={other:'其他',run:'跑步',rest:'恢复',fast:'快跑',warm:'热身',cool:'放松'};
const title=x=>(x.indoor?'跑步机':'')+(x.kind||x.auto);
const dirty=x=>Object.keys(x.edits).length>0||!!x.kind;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let foldRest=true,rangePace=null;
const histories=new WeakMap();
let entries=[],current,a,model,rows,points,db,showRaw=false,historyStack=[],selected=-1,hover=-1,toastTimer,formAction,showPace=true,showHr=true;
function toast(msg){
  $('toast').textContent=msg;$('toast').hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').hidden=true,3800);
}
function dialog(name,body,btn,action){
  $('dialogTitle').textContent=name;$('content').innerHTML=body;
  $('confirm').disabled=false;$('confirm').textContent=btn;$('cancel').hidden=!action;formAction=action;
  $('modal').showModal();
}
$('close').onclick=$('cancel').onclick=()=>$('modal').close();
$('form').onsubmit=e=>{e.preventDefault();if(formAction?.()!==false)$('modal').close()};
function unavailable(){
  $('storage').innerHTML=icon('info')+'仅本次打开有效，请及时导出';
}
let pendingWrites=0,writeFailed=false;
function save(x,remove=false){
  if(!db)return;
  const status=$('storage');
  pendingWrites++;
  status.innerHTML=icon('shield')+'正在保存到本机…';
  function done(failed){
    pendingWrites--;
    writeFailed ||= failed;
    if(writeFailed)unavailable();
    else if(!pendingWrites)status.innerHTML=icon('shield')+'已保存到本机';
  }
  try{
    const t=db.transaction('items','readwrite'),store=t.objectStore('items');
    if(remove)store.delete(x.key);else store.put(x);
    t.onabort=()=>done(true);t.oncomplete=()=>done(false);
    t.commit?.();
  }catch{done(true)}
}
function describe(s){
  if(s.suspected)return '疑似间歇 · 待核对';
  const fast=s.groups.filter(g=>g.role==='fast');
  if(!fast.length)return '';
  const times=fast.map(g=>Math.round(g.ms/1000));
  return Math.max(...times)-Math.min(...times)<=1?times.length+' × '+fmt(times[0]):times.length+' 组快跑';
}
function entry(bytes,name){
  const s=Fit.activity(bytes),key=s.start+'-'+bytes.length+'-'+new DataView(bytes.buffer,bytes.byteOffset).getUint16(bytes.length-2,true);
  const spark=Array.from({length:28},(_,i)=>{
    const lo=Math.floor(i*s.records.length/28),hi=Math.floor((i+1)*s.records.length/28);
    const chunk=s.records.slice(lo,hi).filter(p=>p.speed>=0);
    return chunk.length?chunk.reduce((r,p)=>r+p.speed,0)/chunk.length:s.total*10/s.timer;
  });
  return {bytes,name,key,pattern:describe(s),edits:{},auto:s.kind,kind:'',date:s.date,total:s.total,timer:s.timer,indoor:s.indoor,spark};
}
function matchesFilter(x){
  const fn=$('filter').value;
  return fn==='全部'||fn===(x.kind||x.auto)||(fn==='跑步机'&&x.indoor)||(fn==='已修改'&&dirty(x));
}
function list(inPlace=false){
  const data=entries.filter(matchesFilter);
  $('count').textContent=data.length;
  const html=data.map(x=>{
    const selected=x===current,col=selected?'#68e5bb':'#82a3ac',max=Math.max(...x.spark,1);
    const chart=x.spark.map((v,i)=>i*2.3+','+(23-v/max*20)).join(' ');
    return '<button class="activity '+(selected?'active':'')+'" data-id="'+x.key+'" aria-pressed="'+selected+'" title="'+esc(x.name)+'"><div class="line when">'+dateStr(x.date,true)+(dirty(x)?'<span class="dot"></span>':'')+'</div><div class="line"><div><b>'+title(x)+'</b>'+(x.pattern&&(x.kind||x.auto)==='间歇跑'?'<div class="pattern">'+x.pattern+'</div>':'')+'<div class="summary">'+km(x.total)+' km　'+fmt(x.timer/1000)+'</div></div><svg viewBox="0 0 64 25" aria-hidden="true"><polygon points="0,25 '+chart+' 63,25" fill="'+col+'" opacity=".13"/><polyline points="'+chart+'" stroke="'+col+'" fill="none" stroke-width="1.6" stroke-linejoin="round"/></svg></div></button>';
  }).join('')||(entries.length?'<div class="empty">没有符合条件的运动</div>':'');
  if(inPlace&&data.length===$('activities').children.length&&data.every((x,i)=>$('activities').children[i].dataset.id===x.key)){
    const next=document.createElement('nav');next.innerHTML=html;
    const i=data.indexOf(current);if(i>=0)$('activities').children[i].innerHTML=next.children[i].innerHTML;
  }else $('activities').innerHTML=html;
}
function select(x){
  current=x;historyStack=histories.get(x)||[];showRaw=false;selected=hover=-1;marker=null;
  rejectedInput=null;
  if(x)histories.set(x,historyStack);
  $('start').hidden=!!x;$('editor').hidden=!x;$('filter').disabled=!entries.length;
  if(!x){
    $('start').querySelector('h1').textContent=entries.length?'没有符合条件的运动':'拖入你的 FIT 文件';
    $('start').querySelector('p').textContent=entries.length?'切换运动库的筛选条件，或导入其他运动。':'支持一次导入多次跑步，查看曲线、调整配速和记录血乳酸。';
    a=model=rows=points=geom=null;
    for(const id of ['name','date','filename','stats','rows','tip','fastCount'])$(id).replaceChildren();
    $('filename').title='';$('plot').width=0;
    list();window.scrollTo(0,0);return;
  }
  a=Fit.activity(x.bytes);showRaw=!a.groups.length;
  foldRest=true;rangePace=null;
  $('fastRange').reset();
  const fastCount=a.groups.filter(g=>g.role==='fast').length;
  $('fastFrom').max=$('fastTo').max=fastCount;
  $('fastFrom').value=1;$('fastTo').value=fastCount;
  $('tip').hidden=true;$('filename').textContent=x.name;$('filename').title=x.name;
  $('date').textContent=dateStr(x.date);
  render();window.scrollTo(0,0);
}
$('activities').onclick=e=>{
  const b=e.target.closest('button');if(b&&current?.key!==b.dataset.id)select(entries.find(x=>x.key===b.dataset.id));
};
$('filter').onchange=()=>{
  if(current&&matchesFilter(current))list();
  else select(entries.find(matchesFilter));
};
function aggregate(){
  const groups=showRaw?model.laps.map(({i,cadence,step,stepUpdate})=>({i,n:1,role:'run',cadence,step,stepUpdate})):model.groups;
  let n=0;
  return groups.map((g,j)=>{
    const ls=model.laps.slice(g.i,g.i+g.n),end=ls.at(-1),sum=f=>ls.reduce((v,l)=>v+f(l),0);
    const cm=sum(l=>l.cm),ms=sum(l=>l.ms),hrMs=sum(l=>l.hr?l.ms:0);
    const role=g.role;
    const label=showRaw?(a.hasLaps?'第 '+(g.i+1)+' 圈':'整次运动'):roles[role]+(role==='fast'?' '+pad(++n):'');
    const pace=ls[0].pace&&ls.every(l=>l.pace===ls[0].pace)?ls[0].pace:cm?ms*100/cm:null;
    return {j,...g,label,ls,cm,ms,hr:hrMs?Math.round(sum(l=>(l.hr||0)*l.ms)/hrMs):'—',
      pace,old:sum(l=>a.laps[l.i].cm),end:end.i,lac:end.lactate,edited:ls.some(l=>current.edits[l.i]),
      start:ls[0].t,stop:end.end,extra:ls.slice(0,-1).filter(l=>l.lactate!=null).length};
  });
}
function reconstruct(){
  model=Fit.project(a,current.edits);points=Fit.timeline(a,model);rows=aggregate();
  current.total=model.total;
}
function render(inPlace=false){
  // Keep the current workout visible if a category edit or undo removes it from the filter.
  if(!matchesFilter(current))$('filter').value='全部';
  reconstruct();list(inPlace);
  $('name').textContent=title(current);
  $('type').title=a.reason+'，点击调整分类';
  $('undo').disabled=!historyStack.length;$('reset').disabled=!dirty(current);
  $('raw').classList.toggle('on',showRaw);$('groups').classList.toggle('on',!showRaw);
  const count=rows.filter(g=>g.role==='fast').length;
  $('fastRange').hidden=!count;
  $('batchText').textContent=count?'更多批量修改':'批量改配速 / 速度';
  $('modes').hidden=!a.groups.length;
  $('batch').hidden=rows.length<=1;
  $('editTitle').textContent=!a.hasLaps?'整次运动':showRaw?'原始圈':'分组编辑';
  $('stageTitle').textContent=!a.hasLaps?'范围':showRaw?'分圈':'阶段';
  $('lacTitle').textContent=showRaw?'血乳酸':'组后血乳酸';
  $('fastCount').textContent=!a.hasLaps?'无分圈':showRaw?rows.length+' 圈':count?count+' 组快跑':rows.length+' 组';
  const metrics=[['route','总距离',km(model.total),'km',model.changed],['clock','计时时长',fmt(a.timer/1000),''],['speed','平均配速',paceFormat(1000/model.speed),'/km',model.changed],['heart','平均心率',a.hr||'—','bpm'],['cadence','平均步频',cadenceFormat(a.cadence),'spm'],['step','平均步幅',stepFormat(model.stepUpdate??a.step),'m',model.stepUpdate!=null]];
  $('stats').innerHTML=metrics.map(([ic,name,num,u,changed],i)=>'<div class="stat"><label>'+icon(ic)+name+'</label><div class="'+(changed?'changed':'')+'">'+num+'<small>'+u+'</small></div>'+(model.changed&&i===0?'<span class="delta">原 '+km(a.total)+' km · '+(model.total>=a.total?'+':'')+((model.total-a.total)/100).toFixed(1)+' m</span>':'')+'</div>').join('');
  $('stats').children[1].title='经过时间 '+fmt(a.elapsed/1000)+'，暂停 '+fmt(Math.max(0,a.elapsed-a.timer)/1000);
  const html=rows.map(r=>{
    const idx=r.j+1,pace=paceFormat(r.pace),hasPace=r.ls.some(l=>l.pace);
    const step=r.stepUpdate??r.step;
    const stepNote=r.stepUpdate!=null&&r.step!=null?'原 '+stepFormat(r.step):
      hasPace&&r.stepUpdate==null&&r.step!=null?'保留原值':'';
    const motion='<td class="spm">'+cadenceFormat(r.cadence)+'</td><td class="step'+(r.stepUpdate!=null?' changed':'')+
      '" title="'+(step==null?'无可用步幅':stepFormat(step,4)+' m')+'"><span class="value">'+stepFormat(step)+'</span>'+(stepNote?'<small>'+stepNote+'</small>':'')+'</td>';
    const speedInput='<input aria-label="第'+idx+'行速度 km/h" data-field="speed" inputmode="decimal" class="'+(hasPace?'changed':'')+'" value="'+speedFormat(r.pace)+'" placeholder="km/h" maxlength="14" autocomplete="off" '+(!r.ms?'disabled':'')+'>';
    return '<tr data-row="'+r.j+'" class="'+(selected===r.j?'selected':'')+'"><td>'+pad(idx)+'</td><td><span class="tag '+r.role+'">'+r.label+'</span>'+(r.n>1?'<small>圈 '+(r.i+1)+'–'+(r.end+1)+'</small>':'')+'</td><td title="'+(r.ms/1000).toFixed(3)+' 秒">'+fmt(r.ms/1000)+'</td><td><label class="paceBox"><input aria-label="第'+idx+'行配速" data-field="pace" class="'+(hasPace?'changed':'')+'" value="'+(pace==='—'?'':pace)+'" placeholder="分:秒" maxlength="7" autocomplete="off" '+(!r.ms?'disabled':'')+'>'+icon('edit')+'</label>'+(hasPace?'<small>原 '+paceFormat(r.ms*100/r.old)+'</small>':'')+'</td><td>'+speedInput+(hasPace?'<small>原 '+(speedFormat(r.ms*100/r.old)||'—')+'</small>':'')+'</td><td class="'+(hasPace?'changed':'')+'" title="'+(r.cm/100).toFixed(2)+' 米">'+km(r.cm,3)+'</td><td>'+r.hr+'</td>'+motion+'<td><input type="text" inputmode="decimal" class="lac '+('lactate' in (current.edits[r.end]||{})?'changed':'')+'" aria-label="第'+idx+'行血乳酸" value="'+(r.lac??'')+'" data-field="lactate" maxlength="6" placeholder="＋ 记录">'+(r.extra?'<small>另有 '+r.extra+' 条见原始圈</small>':'')+'</td><td>'+(r.edited?'<button title="还原此行" aria-label="还原第'+idx+'行" class="rowUndo">'+icon('undo')+'</button>':'')+'</td></tr>';
  }).join('');
  if(inPlace&&tb.children.length===rows.length){
    // Preserve the focus destination while the previous input is committing on blur.
    const next=document.createElement('tbody');next.innerHTML=html;
    for(const [j,tr] of [...tb.children].entries()){
      const src=next.children[j];
      for(const [k,td] of [...tr.cells].entries()){
        const dest=src.cells[k];
        if(td.outerHTML===dest.outerHTML&&td.querySelector('input')?.value===dest.querySelector('input')?.value)continue;
        const el=td.querySelector('input');
        if(el){
          const field=dest.querySelector('input');
          el.className=field.className;el.defaultValue=field.value;el.value=field.value;
          td.querySelector('small')?.remove();
          if(dest.querySelector('small'))td.append(dest.querySelector('small'));
        }else td.replaceWith(dest.cloneNode(true));
      }
    }
  }else{
    rejectedInput=null;
    tb.innerHTML=html;
  }
  syncRecovery();
  previewRange();
  draw();
}
function snapshot(){return JSON.stringify({kind:current.kind,edits:current.edits})}
function commit(fn,inPlace=false){
  const before=snapshot();fn();
  for(const [i,e] of Object.entries(current.edits)){
    if(e.lactate===a.laps[i].lactate)delete e.lactate;
    if(!Object.keys(e).length)delete current.edits[i];
  }
  if(before!==snapshot()){historyStack.push(before);if(historyStack.length>80)historyStack.shift()}
  render(inPlace);save(current);
}
function changePace(r,v,edits=current.edits){
  for(const l of r.ls){
    const e=edits[l.i]??={};
    if(v&&l.ms&&Math.round(l.ms*100/v)!==a.laps[l.i].cm)e.pace=v;else delete e.pace;
  }
}
// Keep the full row list for charts, exports, and editing. Folding only affects visibility.
function isFolded(){
  return foldRest&&!showRaw&&rows.some(r=>r.role==='fast')&&rows.some(r=>r.role==='rest');
}
function syncRecovery(){
  const rests=rows.filter(r=>r.role==='rest'),hidden=isFolded();
  $('toggleRest').hidden=!rests.length||$('fastRange').hidden;
  $('toggleRest').setAttribute('aria-expanded',String(!hidden));
  $('restText').textContent=(hidden?'展开':'折叠')+'恢复（'+rests.length+'）';
  $('segments').classList.toggle('folded',hidden);
  for(const r of rests)tb.children[r.j].hidden=hidden;
  if(hidden&&rows[selected]?.role==='rest')mark(-1);
}
$('toggleRest').onclick=()=>{foldRest=!foldRest;syncRecovery()};
function rangeTargets(){
  return Fit.fastRange(rows,$('fastFrom').valueAsNumber,$('fastTo').valueAsNumber);
}
function previewRange(){
  if($('fastRange').hidden)return;
  const list=rangeTargets(),chosen=new Set(list),valid=list.length>0&&list.every(r=>r.ms>0);
  const typed=$('fastPace').value.trim()||$('fastSpeed').value.trim();
  const preview=$('fastPreview');
  $('applyFast').disabled=!valid||!rangePace;
  $('applyFast').textContent=valid?'应用到 '+list.length+' 组':'应用';
  for(const r of rows)tb.children[r.j].classList.toggle('targeted',!!rangePace&&valid&&chosen.has(r));
  preview.classList.toggle('error',!valid||!!typed&&!rangePace);
  if(!list.length)preview.textContent='组号须在 1 到 '+$('fastTo').max+' 之间，起始组不能大于结束组。';
  else if(!valid)preview.textContent='所选快跑中有计时时长为零的组，请调整范围。';
  else if(!rangePace)preview.textContent=typed?($('fastSpeed').value.trim()?'速度须大于 0 且不超过 60 km/h，最多两位小数。':'请填写有效配速，例如 4:30 或 430。'):'只修改快跑，热身、恢复和放松保持不变。';
  else{
    const draft=structuredClone(current.edits);
    for(const r of list)changePace(r,rangePace,draft);
    const total=Fit.project(a,draft).total;
    preview.textContent='未应用 · 快跑第 '+rangeLabel()+' 组 · '+paceFormat(rangePace)+'/km · 总距离 '+km(model.total,3)+' → '+km(total,3)+' km';
  }
}
function rangeLabel(){
  const from=$('fastFrom').valueAsNumber,to=$('fastTo').valueAsNumber;
  return from===to?String(from):from+'–'+to;
}
$('fastRange').oninput=e=>{
  if(e.target.dataset.field)rangePace=syncRate(e.target,$('fastRange'));
  previewRange();
};
$('fastRange').onsubmit=e=>{
  e.preventDefault();
  const list=rangeTargets(),pace=rangePace;
  if(!pace||!list.length||list.some(r=>!r.ms))return;
  rangePace=null;$('fastPace').value=$('fastSpeed').value='';
  commit(()=>list.forEach(r=>changePace(r,pace)));
  toast('快跑第 '+rangeLabel()+' 组已设为 '+paceFormat(pace)+'/km');
};
function mark(j){
  selected=j;[...$('rows').children].forEach((tr,i)=>tr.classList.toggle('selected',i===j));draw();
}
const tb=$('rows');
let rejectedInput=null;
function rejectInput(el,message){
  el.value=el.defaultValue;
  if(el.dataset.field!=='lactate')restoreRate(el);
  rejectedInput={el,message};
  toast(message);
}
tb.onfocusin=e=>{if(e.target.matches('input')){mark(+e.target.closest('tr').dataset.row);e.target.select()}};
tb.onclick=e=>{
  const tr=e.target.closest('tr');if(!tr)return;
  const j=+tr.dataset.row;
  if(e.target.closest('button'))commit(()=>rows[j].ls.forEach(l=>delete current.edits[l.i]));
  else mark(j);
};
function restoreRate(input){
  const tr=input.closest('tr');
  for(const field of tr.querySelectorAll('[data-field=pace],[data-field=speed]'))field.value=field.defaultValue;
}
tb.oninput=e=>{
  const el=e.target;
  if(rejectedInput){
    const prev=rejectedInput.el;
    if(prev===el||prev.closest('tr')===el.closest('tr')&&prev.dataset.field!=='lactate'&&el.dataset.field!=='lactate')rejectedInput=null;
  }
  if(el.dataset.field==='lactate')return;
  if(el.value===el.defaultValue)restoreRate(el);
  else syncRate(el,el.closest('tr'));
};
tb.onkeydown=e=>{
  const el=e.target;
  if(!el.matches('input'))return;
  if(e.key==='Escape'){el.value=el.defaultValue;restoreRate(el);el.blur()}
  if(e.key==='Enter'||e.key==='Tab'){
    e.preventDefault();
    const navFields='tr:not([hidden]) input:not(:disabled)';
    const pos=[...tb.querySelectorAll(navFields)].indexOf(el)+(e.shiftKey?-1:1);
    el.blur();
    if(e.key==='Tab'){const next=tb.querySelectorAll(navFields)[pos];(next||$('batch')).focus()}
  }
};
tb.onchange=e=>{
  const el=e.target,r=rows[+el.closest('tr').dataset.row],s=el.value.trim();
  if(s===el.defaultValue){if(el.dataset.field!=='lactate')restoreRate(el);return}
  if(el.dataset.field==='pace'||el.dataset.field==='speed'){
    const v=rateValue(el);
    if(s&&!v)return rejectInput(el,el.dataset.field==='speed'?'速度须大于 0 且不超过 60 km/h，最多两位小数':'请输入有效配速，例如 4:30 或 430');
    commit(()=>changePace(r,v),true);
  }else{
    const val=s.replace(',','.');
    if(s&&!/^\d{1,2}(\.\d{1,2})?$/.test(val))return rejectInput(el,'血乳酸可填 0–99.99，最多两位小数');
    commit(()=>{(current.edits[r.end]??={}).lactate=s?Number(val):null},true);
  }
};
$('undo').onclick=()=>{if(historyStack.length){Object.assign(current,JSON.parse(historyStack.pop()));render();save(current)}};
$('reset').onclick=()=>dialog('还原这次运动？','将移除本次导入后的配速、血乳酸和分类修改，保留导入文件。','还原',()=>commit(()=>{
  current.edits={};current.kind='';rangePace=null;$('fastPace').value=$('fastSpeed').value='';
}));
$('groups').onclick=()=>{showRaw=false;selected=-1;render()};
$('raw').onclick=()=>{showRaw=true;selected=-1;render()};
$('type').onclick=()=>{
  dialog('运动分类','<p>自动识别为 <b>'+a.kind+'</b>。'+a.reason+'。分类仅用于运动库筛选，不更改 FIT 原始运动类型或分组。</p><select id="kind"><option value="">自动识别</option><option>间歇跑</option><option>轻松跑</option><option>长距离</option></select>','保存',()=>commit(()=>current.kind=$('kind').value));
  $('kind').value=current.kind;
};
$('batch').onclick=()=>{
  const folded=isFolded(),numbered=rows.filter(r=>r.role==='fast'),fast=numbered.filter(r=>r.ms),all=rows.filter(r=>r.ms);
  const options=(fast.length?'<option value="fast">全部快跑（'+fast.length+' 组）</option>':'')+
    (folded?'':'<option value="all">全部可编辑行（'+all.length+' 行）</option>')+
    '<option value="custom">'+(numbered.length?'指定快跑组号':'指定行号')+'</option>'+
    (!folded&&numbered.length?'<option value="rows">指定表格行号（含恢复）</option>':'');
  const byFast=()=>$('scope').value==='custom'&&numbered.length>0;
  let targetPace=null;
  dialog('批量修改配速或速度','<label>应用范围<select id="scope">' +options+'</select></label><input hidden id="ids" placeholder="例如 2, 4, 6-8"><div id="rates"><label>配速 min/km<input id="target" data-field="pace" placeholder="例如 5:00" maxlength="7"></label><label>速度 km/h<input id="targetSpeed" data-field="speed" inputmode="decimal" placeholder="例如 12" maxlength="14"></label></div><p id="preview"></p>','应用修改',()=>{
    const pace=targetPace,list=targets();
    if(!pace||!list.length){preview();return false}
    commit(()=>list.forEach(r=>changePace(r,pace)));
  });
  function targets(){
    const v=$('scope').value;if(v==='fast')return fast;if(v==='all')return all;
    const source=byFast()?numbered:rows;
    const wanted=new Set();
    for(const item of $('ids').value.replaceAll('，',',').split(',')){
      const m=item.trim().match(/^(\d+)(?:-(\d+))?$/);
      if(!m||+m[1]<1||+(m[2]||m[1])>source.length||+m[1]>+(m[2]||m[1]))return [];
      for(let i=+m[1];i<=+(m[2]||m[1]);i++)wanted.add(i);
    }
    const selected=source.filter((r,i)=>wanted.has(i+1));
    return selected.every(r=>r.ms)?selected:[];
  }
  function preview(){
    $('ids').hidden=!['custom','rows'].includes($('scope').value);
    const p=targetPace,list=targets(),draft=structuredClone(current.edits);
    if(p)for(const r of list)changePace(r,p,draft);
    $('confirm').disabled=!p||!list.length;
    const scope=byFast()?list.length+' 组快跑':list.length+' 行';
    $('preview').textContent=!list.length?(byFast()?'请填写有效快跑组号':'请填写有效行号'):p?'修改 '+scope+'，预计总距离 '+km(Fit.project(a,draft).total,3)+' km':'输入配速或速度后可预览总距离';
  }
  $('rates').oninput=e=>{
    targetPace=syncRate(e.target,$('rates'));
    preview();
    if(!targetPace&&e.target.value.trim())$('preview').textContent=e.target.dataset.field==='speed'?
      '速度须大于 0 且不超过 60 km/h，最多两位小数':'请输入有效配速，例如 4:30 或 430';
  };
  $('scope').onchange=()=>{$('ids').value='';preview()};
  $('ids').oninput=preview;preview();
  $(a.indoor?'targetSpeed':'target').focus();
};
let geom,marker=null;
function draw(){
  if(!a)return;
  const el=$('plot'),w=el.clientWidth,h=el.clientHeight,dpr=window.devicePixelRatio||1;
  if(!w||!h)return;
  el.width=w*dpr;el.height=h*dpr;
  const ctx=el.getContext('2d');ctx.scale(dpr,dpr);
  const left=showPace?45:12,right=w-(showHr?37:22),top=16,bottom=h-27,H=bottom-top;
  const duration=Math.max(1,a.elapsed/1000,rows.at(-1).stop);
  const X=t=>left+(right-left)*Math.min(1,Math.max(0,t/duration));
  const stride=Math.max(1,Math.floor(points.length/(w*1.6)));
  const data=[];
  if(points.some(x=>x.speed>0||x.p.hr)){
    for(let i=0;i<points.length;i+=stride){
      const p=points[i];let v=0,n=0;
      for(let j=i;j<Math.min(points.length,i+stride);j++){
        const speed=points[j].speed;
        if(speed>=0){v+=speed;n++}
      }
      data.push({t:p.p.t,pace:n?v?1000*n/v:Infinity:model.laps[p.p.i].speed?1000/model.laps[p.p.i].speed:null,hr:p.p.hr});
    }
  }else for(const r of rows)for(const t of [r.start,r.stop])data.push({t,pace:r.pace,hr:Number(r.hr)});
  // Keep isolated stops from stretching the normal running scale.
  const paces=data.filter(d=>d.pace>40&&d.pace<1800).map(d=>d.pace).sort((a,b)=>a-b);
  const heart=data.map(x=>x.hr).filter(Boolean);
  const min=Math.max(0,Math.floor(((paces[Math.floor(paces.length*.015)]||210)-22)/60)*60);
  const step=Math.max(60,Math.ceil(((paces[Math.floor(paces.length*.975)]||480)+15-min)/120)*30);
  const hb=heart.length?Math.floor((heart.reduce((a,b)=>Math.min(a,b),255)-5)/20)*20:80;
  const hs=heart.length?Math.max(10,Math.ceil((heart.reduce((a,b)=>Math.max(a,b),0)+7-hb)/40)*10):25;
  const Y=p=>top+H*Math.max(0,Math.min(1,(p-min)/(4*step)));
  const R=hr=>bottom-H*(hr-hb)/(4*hs);
  geom={left,right,duration,data,bottom,dots:rows.filter(r=>r.lac!=null).map(r=>({x:X(r.stop),r}))};
  ctx.font='11px -apple-system, Arial';ctx.textBaseline='middle';
  for(let j=0;j<=4;j++){
    const y=top+j*H/4;
    ctx.fillStyle='#819099';ctx.textAlign='right';if(showPace)ctx.fillText(min+step*j?paceFormat(min+step*j):'0:00',left-12,y);
    ctx.textAlign='left';if(showHr)ctx.fillText(hb+hs*(4-j),right+10,y);
    ctx.strokeStyle='#e6ebed';ctx.lineWidth=1;ctx.setLineDash(j===4?[]:[3,4]);
    ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();
  }
  ctx.setLineDash([]);ctx.textAlign='center';
  const ticks=w<500?4:w<730?6:8;
  for(let j=0;j<=ticks;j++){const t=duration*j/ticks;ctx.fillText(fmt(t),X(t),bottom+17)}
  const highlight=rows[hover>=0?hover:selected];
  if(highlight){ctx.fillStyle='#0aa58111';ctx.fillRect(X(highlight.start),top,X(highlight.stop)-X(highlight.start),H)}
  ctx.save();ctx.beginPath();ctx.rect(left,top,right-left,H);ctx.clip();
  function curve(key,y,col,fill){
    ctx.beginPath();let first,last;
    for(const d of data){
      if(!d[key])continue;
      const x=X(d.t);
      if(first==null){ctx.moveTo(x,y(d[key]));first=x}else ctx.lineTo(x,y(d[key]));
      last=x;
    }
    if(first==null)return;
    ctx.strokeStyle=col;ctx.lineWidth=1.85;ctx.lineJoin='round';ctx.stroke();
    if(fill){
      const g=ctx.createLinearGradient(0,top,0,bottom);g.addColorStop(0,'#15ba9040');g.addColorStop(1,'#10b98c08');
      ctx.lineTo(last,bottom);ctx.lineTo(first,bottom);ctx.closePath();ctx.fillStyle=g;ctx.fill();
    }
  }
  if(showPace)curve('pace',Y,'#00a27d',true);
  if(showHr)curve('hr',R,'#f07359',false);
  ctx.restore();
  for(const dot of geom.dots){ctx.beginPath();ctx.arc(dot.x,bottom,4,0,2*Math.PI);ctx.fillStyle='#885abe';ctx.fill()}
  if(marker!=null){
    ctx.strokeStyle='#68847e';ctx.lineWidth=1;ctx.setLineDash([4,3]);
    ctx.beginPath();ctx.moveTo(X(marker),top);ctx.lineTo(X(marker),bottom);ctx.stroke();
  }
}
function locate(e){
  // A lactate dot belongs to the row that ended at this boundary.
  let hit,nearest=8;
  for(const dot of geom.dots){
    const distance=Math.hypot(e.offsetX-dot.x,e.offsetY-geom.bottom);
    if(distance<nearest){nearest=distance;hit=dot.r}
  }
  if(hit)return {t:hit.stop,j:hit.j,dot:true};
  const t=Math.max(0,Math.min(1,(e.offsetX-geom.left)/(geom.right-geom.left)))*geom.duration;
  const j=Math.max(0,rows.findLastIndex(r=>r.start<=t));return {t,j};
}
$('plot').onpointermove=e=>{
  if(!geom)return;
  const {t,j,dot}=locate(e),tip=$('tip'),r=rows[j];
  const d=dot?r:geom.data.reduce((v,d)=>Math.abs(d.t-t)<Math.abs(v.t-t)?d:v,geom.data[0]);
  marker=t;hover=j;draw();tip.hidden=false;
  const avg=dot?'平均':'';
  tip.innerHTML=fmt(t)+'　<b>'+r.label+'</b><br>'+avg+'配速　'+paceFormat(d?.pace)+' /km<br>'+avg+'心率　'+(d?.hr||'—')+' bpm'+(r.lac!=null?'<br>血乳酸　'+r.lac+' mmol/L':'');
  tip.style.top='8px';tip.style.left=Math.max(0,e.offsetX+tip.offsetWidth+15>e.target.clientWidth?e.offsetX-tip.offsetWidth-14:e.offsetX+14)+'px';
};
$('plot').onpointerleave=()=>{$('tip').hidden=true;marker=null;hover=-1;draw()};
$('plot').onclick=e=>{const {j}=locate(e);if(tb.children[j].hidden){foldRest=false;syncRecovery()}mark(j);tb.children[j].scrollIntoView({block:'nearest',behavior:'smooth'})};
$('showPace').onclick=()=>{showPace=!showPace;if(!showPace)showHr=true;legend()};
$('showHr').onclick=()=>{showHr=!showHr;if(!showHr)showPace=true;legend()};
function legend(){$('showPace').setAttribute('aria-pressed',showPace);$('showHr').setAttribute('aria-pressed',showHr);draw()}
new ResizeObserver(draw).observe($('plot'));
$('more').onclick=()=>$('menu').hidden=!$('menu').hidden;
document.addEventListener('click',e=>{if(!e.target.closest('#more'))$('menu').hidden=true});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('menu').hidden=true});
function canExport(){
  // Clicking export can itself blur a field and reject its value.
  if(rejectedInput?.el.isConnected){
    const {el,message}=rejectedInput;
    rejectedInput=null;
    if(el.closest('tr').hidden){foldRest=false;syncRecovery()}
    el.focus();
    toast(message+'。已还原该输入，请核对后重新导出');
    return false;
  }
  if(!$('fastPace').value.trim()&&!$('fastSpeed').value.trim())return true;
  if(showRaw){showRaw=false;selected=-1;render()}
  $('fastRange').scrollIntoView({block:'center'});
  toast($('applyFast').disabled?'请更正或清空快跑输入后再导出':'快跑配速尚未应用，请先点击「应用」或清空输入再导出');
  return false;
}
function download(data,type,ext){
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type}));
  link.href=url;link.download=current.name.replace(/\.fit$/i,'')+'_FITlab.'+ext;
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$('download').onclick=()=>{
  if(!canExport())return;
  try{download(Fit.exportFit(a,current.edits),'application/octet-stream','fit');toast('已生成 FIT 副本，原文件保持不变')}
  catch(e){dialog('无法导出',esc(e.message),'知道了')}
};
$('csv').onclick=()=>{
  if(!canExport())return;
  const lac=rows.some(r=>r.lac!=null);
  const data=[['行号',$('stageTitle').textContent,...(a.hasLaps?['原始圈']:[]),'计时时长 (s)','配速 (min/km)','距离 (m)','平均心率 (bpm)','平均步频 (spm)','平均步幅 (m)',...(lac?[$('lacTitle').textContent+' (mmol/L)']:[])],
    ...rows.map(r=>[r.j+1,r.label,...(a.hasLaps?[r.n>1?(r.i+1)+' 至 '+(r.end+1):r.i+1]:[]),r.ms/1000,paceFormat(r.pace),r.cm/100,r.hr,r.cadence?.toFixed(2)??'',(r.stepUpdate??r.step)==null?'':stepFormat(r.stepUpdate??r.step,4),...(lac?[r.lac??'']:[])])];
  download('\ufeff'+data.map(line=>line.join(',')).join('\r\n'),'text/csv;charset=utf-8','csv');
};
$('remove').onclick=()=>dialog('从运动库移除？','将删除本机运动库里的这次记录和编辑草稿。不会删除原始 FIT 文件。','移除',()=>{
  save(current,true);
  entries=entries.filter(x=>x!==current);$('filter').value='全部';select(entries[0]);
});
$('help').onclick=()=>dialog('使用 FITlab',
  '<p><b>导入与保存</b><br>可一次拖入多个单次跑步 FIT。运动和修改保存在当前浏览器的本机数据库，请及时导出备份。</p>'+
  '<p><b>分组与分类</b><br>只显示 FIT 文件中明确记录的训练组。没有完整分组时保留原始圈。配速变化仅用于运动分类。其余按 10 km 或 75 分钟初分长距离，短于两项时标为轻松跑。点击标题旁的箭头可调整分类。没有分圈的运动按整段显示。</p>'+
  '<p><b>快跑范围</b><br>训练组视图默认折叠恢复段。输入起止组号和配速或速度，点击应用即可统一修改。组号只数快跑，包含起止两组。点击展开恢复可查看全部阶段。折叠不影响总距离、曲线和导出。</p>'+
  '<p><b>配速与距离</b><br>在速度栏输入跑步机速度，例如 12.5 km/h 会换算为 4:48/km。也可以输入配速 4:30 或 430。按回车或点击别处确认。配速显示到秒，距离按实际输入值和计时时长计算。修改段按匀速写入采样点，保留暂停、心率和原有坐标。清空配速可撤销这段的修改。户外轨迹可能被第三方重新计算。</p>'+
  '<p><b>步幅</b><br>速度变化后，步幅（米）按每分钟跑过的米数除以每分钟步数计算。只更新改速段和受影响的汇总。暂停、步频为零或没有可用步频时保留原步幅。没有步幅数据时显示“—”。</p>'+
  '<p><b>血乳酸</b><br>单位 mmol/L，写入对应圈的 Blood Lactate 字段。训练组写在最后一圈，无圈时写入整次运动。留空不写。部分平台不显示此字段，可重新导入 FITlab 或导出当前视图的 CSV。紫色圆点标记有记录的位置。</p>','知道了');
$('browse').onclick=$('add').onclick=()=>$('files').click();
$('files').onchange=()=>{importFiles([...$('files').files]);$('files').value=''};
document.addEventListener('dragover',e=>{e.preventDefault();$('drag').hidden=false});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drag').hidden=true});
document.addEventListener('drop',e=>{e.preventDefault();$('drag').hidden=true;importFiles([...e.dataTransfer.files])});
async function importFiles(files){
  if(!files.length)return;
  const errors=[],added=[];
  $('browse').disabled=$('add').disabled=true;
  let first,duplicates=0;
  for(const f of files){
    try{
      const x=entry(new Uint8Array(await f.arrayBuffer()),f.name);
      const prev=entries.find(y=>y.key===x.key&&y.bytes.every((b,i)=>b===x.bytes[i]));
      if(prev){duplicates++;first??=prev;continue}
      while(entries.some(y=>y.key===x.key))x.key+='a';
      entries.push(x);added.push(x);first??=x;save(x);
    }catch(e){errors.push(esc(f.name)+' · '+esc(e.message))}
  }
  if(first){
    entries.sort((x,y)=>y.date-x.date);$('filter').value='全部';
    select(first);$('activities').querySelector('.active')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  $('browse').disabled=$('add').disabled=false;
  const status='已导入 '+added.length+' 次运动'+(duplicates?'，已有 '+duplicates+' 次，保留原编辑':'');
  if(errors.length)dialog(status,'<b>以下文件未导入</b><p>'+errors.join('<br>')+'</p>','知道了');
  else toast(status);
}
async function init(){
  $('browse').disabled=$('add').disabled=true;
  try{
    entries=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('FITlab.local.1',1);
      req.onerror=reject;req.onblocked=reject;
      req.onupgradeneeded=()=>req.result.createObjectStore('items',{keyPath:'key'});
      req.onsuccess=()=>{db=req.result;const q=db.transaction('items').objectStore('items').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=reject};
    });
  }catch{unavailable()}

  // Older saved labels may include inferred group counts. Refresh only the
  // display metadata, preserving the imported bytes and lap-indexed edits.
  for(const x of entries){
    const parsed=Fit.activity(x.bytes);
    x.auto=parsed.kind;x.pattern=describe(parsed);
  }
  entries.sort((a,b)=>b.date-a.date);select(entries[0]);$('browse').disabled=$('add').disabled=false;
}
init();
