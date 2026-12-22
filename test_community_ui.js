const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const file=path.resolve(process.argv[2]);
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 for(const width of [390,768,1200]){
  const page=await browser.newPage({viewport:{width,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://echodata.epa.gov/**',route=>route.abort());
  await page.goto(pathToFileURL(file).href);
  await page.locator('#example-zip').click();
  await page.locator('#county-evidence').waitFor({state:'visible'});
  assert.equal(await page.locator('#marker-values-table tbody tr').count(),5);
  for(const role of ['resident','farmer','healthcare']){
   await page.locator('#role-'+role).click();
   assert(await page.locator('#guidance-'+role).isVisible());
   assert(await page.locator('#local-'+role+'-resource').isVisible());
   assert.equal(await page.locator('#role-'+role).getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('#guidance-'+role+' .action-card').count(),3);
   assert(await page.locator('#marker-values-table').isVisible());
  }
  await page.locator('#role-resident').click();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page horizontal overflow '+width);
  if(process.argv[3]){
   await page.locator('#amr-evidence-card').screenshot({path:path.join(process.argv[3],'evidence-'+width+'.png')});
   await page.locator('#prevention-card').screenshot({path:path.join(process.argv[3],'guidance-'+width+'.png')});
  }
  await page.locator('#zip').fill('20148');await page.locator('#zip-form button[type=submit]').click();
  await page.locator('#no-county-evidence').waitFor({state:'visible'});
  assert(!(await page.locator('#marker-values-table').isVisible()));
  for(const role of ['resident','farmer','healthcare']){
    await page.locator('#role-'+role).click();
    assert(await page.locator('#guidance-'+role).isVisible());
    assert(!(await page.locator('#local-'+role+'-resource').isVisible()));
  }
  assert.equal(errors.length,0,errors.join('; '));
  console.log('PASS: '+width+'px actual Chromium browser, demo button, marker table, all roles, context-aware local resources, no overflow, unknown ZIP withholding.');
  await page.close();
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
