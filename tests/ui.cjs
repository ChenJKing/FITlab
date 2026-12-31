'use strict';
// Optional local browser checks. Uses an isolated profile and generated FIT files.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const fixture=require('./fixture.cjs');
const Fit=require('../src/fit.js');

async function check(page){
  const errors=[],downloads=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('download',d=>downloads.push(d.suggestedFilename()));
  page.setDefaultTimeout(5000);
  await page.goto(pathToFileURL(__dirname+'/../FITlab.html').href);
  await page.waitForSelector('#start');
  async function upload(name,bytes){
    await page.setInputFiles('#files',{name,mimeType:'application/octet-stream',buffer:Buffer.from(bytes)});
    await page.waitForFunction(name=>document.getElementById('filename').textContent===name,name);
  }
  async function download(id){
    const event=page.waitForEvent('download');
    await page.click(id);
    return fs.readFileSync(await (await event).path());
  }
  const src=fixture(0,true,8),original=Fit.activity(src);
  await upload('intervals.fit',src);
  const body=page.locator('#rows tr'),canvas=page.locator('#plot');
  const lac=body.nth(1).locator('.lac');
  const step=body.nth(1).locator('.step');
  assert.equal(await step.innerText(),'—');
  await body.nth(1).locator('[data-field=speed]').fill('98');
  await page.click('#download');
  assert.match(await page.innerText('#toast'),/已还原/);
  await lac.fill('1..5');
  await page.click('#more');await page.click('#csv');
  assert.match(await page.innerText('#toast'),/血乳酸.*已还原/);
  assert.equal(await lac.inputValue(),'');
  assert.deepEqual(downloads,[]);
  await lac.fill('3.2');await lac.press('Enter');
  const box=await canvas.boundingBox();
  // Slightly to the right of the dot at the end of the first fast group.
  const position={x:Math.ceil(45+(box.width-82)*original.laps[1].end*1000/original.elapsed)+1,y:box.height-27};
  await canvas.hover({position});
  assert.match(await page.innerText('#tip'),/快跑 01[\s\S]*3\.2 mmol\/L/);
  await canvas.click({position});
  assert.equal(await page.getAttribute('#toggleRest','aria-expanded'),'false');
  assert.match(await body.nth(1).getAttribute('class'),/selected/);

  for(const [from,to,speed,pace] of [[1,3,13,'4:37'],[4,6,13.5,'4:27'],[7,8,14,'4:17']]){
    await page.fill('#fastFrom',String(from));await page.fill('#fastTo',String(to));
    await page.fill('#fastSpeed',String(speed));
    assert.equal(await page.inputValue('#fastPace'),pace);
    if(from===1){
      await page.click('#download');
      assert.match(await page.innerText('#toast'),/未应用/);
      await page.click('#raw');await page.click('#more');await page.click('#csv');
      assert(await page.isVisible('#fastRange'));
      assert.equal(await page.inputValue('#fastSpeed'),'13');
      assert.deepEqual(downloads,[]);
    }
    if(from===4)await page.press('#fastSpeed','Enter');
    else await page.click('#applyFast');
  }
  const result=Fit.activity(await download('#download'));
  assert.deepEqual(downloads,['intervals_FITlab.fit']);
  const expected=original.laps.map(l=>l.cm);
  original.groups.filter(g=>g.role==='fast').forEach((g,i)=>{
    const speed=[13,13,13,13.5,13.5,13.5,14,14][i];
    expected[g.i]=Math.round(g.ms*speed/36);
  });
  assert.deepEqual(result.laps.map(l=>l.cm),expected);
  assert.equal(result.total,expected.reduce((a,b)=>a+b,0));
  assert.equal(result.laps[1].lactate,3.2);
  assert.equal(await step.innerText(),(result.laps[1].step/10000).toFixed(2));
  assert.equal(result.laps[2].step,undefined);
  assert.equal(await page.locator('#stats .stat:last-child div').textContent(),(result.step/10000).toFixed(2)+'m');
  await page.click('#more');
  const csv=String(await download('#csv'));
  assert(csv.includes('平均步幅 (m)'));
  assert(csv.includes((result.laps[1].step/10000).toFixed(4)+',3.2'));
  assert.equal(csv.match(/恢复/g).length,8);
  assert.match(csv,/快跑 01,.*4:37,.*3\.2/);

  for(const expanded of [false,true]){
    if(expanded)await page.click('#toggleRest');
    await page.click('#batch');await page.selectOption('#scope','custom');
    await page.fill('#ids','2-4');await page.fill('#targetSpeed','11');await page.click('#confirm');
    const labels=await body.evaluateAll(trs=>trs.filter(tr=>tr.querySelector('[data-field=speed]').value==='11')
      .map(tr=>tr.querySelector('.tag').textContent));
    assert.deepEqual(labels,['快跑 02','快跑 03','快跑 04']);
    await page.click('#undo');
  }
  await page.click('#batch');await page.selectOption('#scope','custom');await page.fill('#ids','2-4');
  await page.selectOption('#scope','rows');assert.equal(await page.inputValue('#ids'),'');
  await page.fill('#ids','3');await page.fill('#targetSpeed','8');await page.click('#confirm');
  assert.equal(await body.nth(2).locator('[data-field=speed]').inputValue(),'8');
  await page.click('#undo');

  await page.selectOption('#filter','连续跑');
  assert(await page.isHidden('#download'));assert(await page.isEnabled('#filter'));
  await page.selectOption('#filter','全部');
  await upload('plain.fit',fixture(0,false));
  assert(await page.isHidden('#fastRange'));assert(await page.isHidden('#modes'));
  assert(await page.isDisabled('#undo'));
  await page.click('#activities button[title="intervals.fit"]');
  assert(await page.isEnabled('#undo'));await page.click('#undo');
  assert.equal(await page.locator('#rows input[data-field=speed].changed').count(),6);
  assert.equal(await lac.inputValue(),'3.2');
  await page.click('#undo');await page.click('#undo');
  assert.equal(await step.innerText(),'—');
  assert.equal(await lac.inputValue(),'3.2');
  await upload('edited.fit',result.file.b);
  const originalStep=await step.innerText();
  const speed=body.nth(1).locator('[data-field=speed]');
  await speed.fill('15');await speed.press('Enter');
  assert.equal(await step.locator('small').innerText(),'原 '+originalStep);
  assert.equal(await body.nth(1).locator('.step.changed').count(),1);
  await page.click('#undo');
  assert.equal(await step.innerText(),originalStep);
  assert.deepEqual(errors,[]);
  console.log('PASS three speed ranges, exports, lactate marker, recovery, filters and undo');
}
async function checkLanguages(browser){
  const page=await browser.newPage({locale:'en-US'});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.FITLAB_TEST_URL||pathToFileURL(__dirname+'/../FITlab.html').href);
  await page.waitForSelector('#start');
  assert.equal(await page.getAttribute('html','lang'),'en');
  const english=async()=>{
    const visible=await page.locator('body').innerText();
    assert.doesNotMatch(visible.replace('简体中文',''),/[一-龥]/);
  };
  await english();
  const repo='https://github.com/ChenJKing/FITlab';
  assert.equal(await page.getAttribute('#star','href'),repo);
  assert.equal(await page.getAttribute('#star','target'),'_blank');
  assert.deepEqual(await page.locator('footer a').evaluateAll(links=>links.map(a=>a.href)),
    ['https://github.com/ChenJKing',repo,repo+'/issues']);
  for(const width of [1280,390,320]){
    await page.setViewportSize({width,height:844});
    const brand=await page.locator('.brand').boundingBox(),bar=await page.locator('.topbar').boundingBox();
    assert(brand.x+brand.width<=bar.x);
    assert(await page.isVisible('#star svg'));
    const footer=await page.locator('footer').boundingBox();
    assert(footer.y+footer.height<=845);
    if(process.env.FITLAB_SCREEN)await page.screenshot({animations:'disabled',fullPage:true,path:process.env.FITLAB_SCREEN+'empty'+width+'.png'});
  }
  await page.setViewportSize({width:1280,height:900});
  await page.setInputFiles('#files',{name:'run.fit',mimeType:'application/octet-stream',buffer:Buffer.from(fixture())});
  await page.waitForSelector('#editor');
  await english();
  for(const id of ['help','type','batch','reset']){
    if(await page.isDisabled('#'+id))continue;
    await page.click('#'+id);await english();await page.click('#close');
  }
  await page.click('#type');
  assert.deepEqual(await page.locator('#kind option').allTextContents(),['Automatic','Intervals','Continuous run']);
  await page.selectOption('#kind','连续跑');await page.click('#confirm');
  assert.match(await page.innerText('#name'),/Continuous run/);
  await page.selectOption('#filter','连续跑');
  assert.equal(await page.locator('#activities button').count(),1);
  await page.click('#undo');
  assert.match(await page.innerText('#name'),/Intervals/);
  await page.fill('#fastSpeed','13.5');
  await page.click('#language');
  assert.equal(await page.innerText('#applyFast'),'应用到 5 组');
  assert.equal(await page.inputValue('#fastSpeed'),'13.5');
  await page.click('#applyFast');await page.click('#language');
  await english();
  assert.equal(await page.locator('#rows .changed[data-field=speed]').count(),5);
  const download=page.waitForEvent('download');
  await page.click('#more');await page.click('#csv');
  const csv=fs.readFileSync(await (await download).path(),'utf8');
  assert.doesNotMatch(csv,/[一-龥]/);
  assert.match(csv,/Rep 01/);
  for(const width of [1280,390,360]){
    await page.setViewportSize({width,height:844});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.FITLAB_SCREEN)await page.screenshot({path:process.env.FITLAB_SCREEN+width+'.png'});
  }
  await page.click('#language');await page.reload();await page.waitForSelector('#editor');
  assert.equal(await page.getAttribute('html','lang'),'zh-CN');
  assert.equal(await page.locator('#rows .changed[data-field=speed]').count(),5);
  assert.deepEqual(errors,[]);
  console.log('PASS English interface, CSV, mobile layout, switching and persistence');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await checkLanguages(browser);await check(await browser.newPage({locale:'zh-CN',viewport:{width:1280,height:900}}))}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
