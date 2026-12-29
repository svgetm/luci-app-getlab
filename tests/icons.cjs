const {chromium}=require('playwright-core'),server=require('../preview/server.cjs');
const assert=require('node:assert/strict');
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({channel:'msedge'});
 try{
  const page=await browser.newPage();
  page.on('pageerror',console.error);
  await page.goto('http://127.0.0.1:'+server.address().port+'/icons.html');
  await page.waitForSelector('.dark .getlab-port',{timeout:3000});
  assert.equal(await page.locator('.getlab-port').count(),42);
  assert(await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return new Set(ids).size===ids.length}));
  require('fs').mkdirSync('dist/screenshots',{recursive:true});
  for(const [width,height] of [[1920,1080],[1366,768],[1280,720],[768,1024],[390,844],[360,800]]){
   await page.setViewportSize({width,height});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width));
   if(width===1920) for(const theme of ['light','dark'])
    await page.locator('section.'+theme).screenshot({path:'dist/screenshots/icons-'+theme+'.png'});
  }
  await page.locator('.getlab-port').first().click();
  assert.equal(await page.locator('.getlab-details').count(),1);
  await page.setViewportSize({width:1920,height:1080});
  for(let width=700;width<=1400;width+=25){
   assert(await page.evaluate(w=>{
    const el=document.querySelector('main');el.style.width=w+'px';
    return [...document.querySelectorAll('.getlab-port,.compare')].every(n=>n.scrollWidth<=n.clientWidth+1);
   },width),String(width));
  }
  console.log('Icons OK');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
