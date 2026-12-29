const {chromium}=require('playwright-core');
const server=require('../preview/server.cjs'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({channel:process.env.GETLAB_BROWSER||'msedge'});
 try {
  fs.mkdirSync('dist/screenshots',{recursive:true});
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  for(const profile of ['bpi','vm']) for(const colorScheme of ['light','dark']){
   await page.emulateMedia({colorScheme});
   for(const [width,height] of [[1920,1080],[1366,768],[1280,720],[768,1024],[390,844],[360,800]]){
    const lang=colorScheme==='dark'?'ru':'en';
    await page.setViewportSize({width,height});
    await page.goto('http://127.0.0.1:'+server.address().port+'/?profile='+profile+'&lang='+lang);
    await page.waitForSelector('.getlab-port',{timeout:4000});
    assert.equal(await page.locator('.getlab-port').count(),profile==='vm'?2:7);
    assert.equal(await page.locator('.getlab-module').count(),profile==='vm'?0:1);
    assert.equal(await page.locator('select').inputValue(),profile==='vm'?'eth1':'wan');
    const file=profile+'-'+colorScheme+'-'+width;
    await page.screenshot({path:'dist/screenshots/'+file+'.png',fullPage:true});
    const overflow=await page.evaluate(()=>[...document.querySelectorAll('main,main *')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2&&n.localName!=='select').map(n=>n.className+' '+n.scrollWidth+'/'+n.clientWidth));
    assert.deepEqual(overflow,[],file);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(profile==='bpi'){
     assert.equal(await page.locator('.getlab-scale i').count(),10);
     for(const [i,expected] of [[0,'-20.00'],[1,'0.00']]){
      const power=page.locator('.getlab-power').nth(i);
      if(i) await power.focus(); else await power.hover();
      const tip=power.locator('.getlab-limits');
      assert(await tip.isVisible());
      assert.equal(await tip.locator('.getlab-limit').count(),4);
      assert((await tip.textContent()).includes(expected));
      const rect=await tip.boundingBox();
      assert(rect.x>=0 && rect.x+rect.width<=width);
     }
    }
    await page.locator('.getlab-port').first().click();
    await page.waitForSelector('.getlab-details');
    await page.locator('.getlab-period button').last().click();
    await page.selectOption('select',{index:0});
    await page.locator('.getlab-plot').hover();
    assert.match(await page.locator('.getlab-tooltip').textContent(),/RX.*TX/);
    if(width===1366 && profile==='bpi' && colorScheme==='light'){
     const select=await page.locator('select').elementHandle();
     const stamp=await page.locator('.getlab-health').textContent();
     await page.waitForFunction(old=>document.querySelector('.getlab-health').textContent!==old,stamp,{timeout:8500});
     assert(await select.evaluate(el=>el.isConnected&&el.selectedIndex===0));
     assert.equal(await page.locator('.getlab-period button').last().getAttribute('aria-pressed'),'true');
     assert.equal(await page.locator('.getlab-details').count(),1);
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   }
  }
  await page.setViewportSize({width:1920,height:1080});
  await page.goto('http://127.0.0.1:'+server.address().port+'/?profile=bpi');
  await page.waitForSelector('.getlab-port');
  for(const width of [360,540,768,900,1100,1200,1400,1600]){
   const rects=await page.evaluate(async w=>{
    const slot=document.querySelector('.getlab-slot-ports');
    slot.style.width=w+'px';
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const bounds=slot.getBoundingClientRect();
    return [...slot.querySelectorAll('.getlab-port')].map(el=>{
     const {x,y,width,height}=el.getBoundingClientRect();
     return {x:x-bounds.x,y,width,height,name:el.querySelector('strong').textContent};
    });
   },width);
   assert.deepEqual(rects.map(r=>r.name),['lan1','lan2','lan3','lan4','lan5','lan6','wan']);
   const sizes=width>=1194?[7]:width>=678?[4,3]:width>=506?[3,2,2]:[2,2,2,1];
   const cell=(width-10*(sizes[0]-1))/sizes[0];
   let index=0;
   for(const [row,n] of sizes.entries()) for(let col=0;col<n;col++){
    const r=rects[index++];
    assert(Math.abs(r.x-col*(cell+10))<1 && Math.abs(r.width-cell)<1,JSON.stringify(rects));
    assert(Math.abs(r.y-rects[0].y-row*(rects[0].height+10))<1,JSON.stringify(rects));
   }
   await page.locator('.getlab-slot-ports').screenshot({path:'dist/screenshots/ports-'+width+'.png'});
  }
  assert.deepEqual(errors,[]);
  console.log('24 preview screens OK');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
