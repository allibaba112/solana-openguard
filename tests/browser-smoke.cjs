// Optional browser test: npm install --no-save --package-lock=false playwright
// npx playwright install chromium (or set CHROMIUM_PATH to an installed browser).
const { chromium } = require('playwright');
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const MINT = 'So11111111111111111111111111111111111111112';
const AUTH = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const LEGACY = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const EXTENDED = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const files = new Map([['/','index.html'],['/inspector-evidence.mjs','inspector-evidence.mjs']]);
const response = (program='spl-token') => ({jsonrpc:'2.0',id:1,result:{
  context:{slot:123456},value:{executable:false,owner:program==='spl-token'?LEGACY:EXTENDED,
  data:{program,parsed:{type:'mint',info:{isInitialized:true,supply:'12345678',decimals:6,
  mintAuthority:AUTH,freezeAuthority:null}}}}}});

test('real browser: token inspector UI, JSON evidence, failure paths and mobile layout', async t => {
  const server=http.createServer(async(req,res)=>{
    const file=files.get(req.url);
    if(!file){res.writeHead(404).end();return;}
    try {res.writeHead(200,{'Content-Type':file.endsWith('.mjs')?'application/javascript':'text/html; charset=utf-8'});
      res.end(await fs.readFile(path.join(__dirname,'..',file)));}
    catch{res.writeHead(500).end();}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
  const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
  let body=response(),status=200,requests=[];
  await page.route('**/*',async route=>{
    let url=route.request().url();
    if(url.startsWith('http://127.0.0.1:')) return route.continue();
    if(url.startsWith('https://solana.publicnode.com')||url.startsWith('https://api.devnet.solana.com')){
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'content-type'}});
      requests.push({url,body:route.request().postDataJSON()});
      return route.fulfill({status,headers:{'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body:JSON.stringify(body)});
    }
    return route.abort();
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.locator('#example').click();
  assert.equal(await page.locator('#mint').inputValue(),MINT);
  const submit=async()=>{
    await page.locator('#analyze').click();
    await page.waitForFunction(()=>document.getElementById('analyze').disabled===false);
    return page.locator('#results').innerText();
  };
  const download=page.getByRole('button',{name:'Download JSON evidence'});
  await t.test('mobile legacy observation shows active and explicit null',async()=>{
    const text=await submit();
    assert.match(text,/Active: EPjFW/);
    assert.match(text,/None \(explicit null/);
    assert.match(text,/Complete for mint and freeze fields only/);
    assert.match(text,/123456/);
    assert.match(text,/12\.345678/);
    assert.equal(requests.length,1);
    assert.equal(requests[0].body.method,'getAccountInfo');
    assert.equal(requests[0].body.params[1].commitment,'confirmed');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  });
  await t.test('download contains matching JSON and limitations',async()=>{
    const pending=page.waitForEvent('download');
    await download.click();
    const artifact=await pending;
    const f=await artifact.path();
    const parsed=JSON.parse(await fs.readFile(f,'utf8'));
    assert.equal(parsed.observation.mint,MINT);
    assert.equal(parsed.observation.slot,123456);
    assert.equal(parsed.observation.network,'mainnet');
    assert.equal(parsed.authorities.freeze.status,'absent');
    assert.equal(parsed.supply.display,'12.345678');
    assert(parsed.limitations.some(x=>x.includes('not a cryptographic state proof')));
    assert.match(artifact.suggestedFilename(),/^openguard-mainnet-.+-123456\.json$/);
  });
  await t.test('Token-2022 devnet missing mint authority stays unknown and warns',async()=>{
    body=response('spl-token-2022');
    delete body.result.value.data.parsed.info.mintAuthority;
    await page.locator('#network').selectOption('devnet');
    const text=await submit();
    assert.match(text,/Unknown \(missing or invalid authority data\)/);
    assert.match(text,/Incomplete/);
    assert.match(text,/extensions and additional authorities are not assessed/);
    assert.match(requests.at(-1).url,/api\.devnet\.solana\.com/);
    const pending=page.waitForEvent('download');await download.click();
    const parsed=JSON.parse(await fs.readFile(await (await pending).path(),'utf8'));
    assert.equal(parsed.authorityEvidenceStatus,'incomplete');
    assert.equal(parsed.authorities.mint.status,'unknown');
    assert.equal(parsed.observation.network,'devnet');
  });
  await t.test('owner mismatch fails closed and removes stale report',async()=>{
    body=response();body.result.value.owner=EXTENDED;
    const text=await submit();
    assert.match(text,/matching program ownership/);
    assert.match(text,/No evidence report generated/);
    assert.equal(await download.count(),0);
  });
  await t.test('HTTP 429 reports error, no report',async()=>{
    status=429;
    const text=await submit();
    assert.match(text,/HTTP 429/);assert.equal(await download.count(),0);
  });
  await t.test('syntactically valid but wrong-length address never queries RPC',async()=>{
    status=200;const before=requests.length;
    await page.locator('#mint').fill('2'.repeat(32));
    const text=await submit();
    assert.match(text,/valid 32-byte/);assert.equal(requests.length,before);
    assert.equal(await download.count(),0);
  });
  assert.deepEqual(pageErrors,[]);
});
