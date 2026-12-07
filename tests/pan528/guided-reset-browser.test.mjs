import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { guidedBrowserFixture528, assertStarterControls } from "./browser-fixture.mjs";

test('731 reload reads the completed owner before enabling any starter action',async()=>{
 const f=await guidedBrowserFixture528({width:390,height:844});let release;try{
  const p=f.page,url=f.fixture.origin+'/t/tenant-a/guided',native=f.guidance.nativeOwner('tenant-a');await p.goto(url);await p.getByRole('button',{name:'Run starter',exact:true}).press('Enter');await p.waitForFunction(()=>document.querySelector('#business-status').textContent==='SUCCEEDED'&&!document.querySelector('#reset-starter').disabled);const before=native.client.readback();assert.equal(before.status,'SUCCEEDED');const calls=[];p.on('request',r=>{if(/\/guided\/(status|command)$/.test(r.url()))calls.push([r.method(),r.url().split('/').pop()]);});
  const hold=new Promise(ok=>release=ok);await p.route('**/guided/status',async route=>{await hold;await route.continue();});const doc=await p.reload();assert.equal(await p.locator('#run-starter').isDisabled(),true,'reload must not offer Start before a status response');const markup=await doc.text();for(const id of ['run','abort','reset'])assert.match(markup,new RegExp('<button[^>]*id="'+id+'-starter"[^>]*\\bdisabled\\b'));
  await assertStarterControls(p,{run:[true,/waiting.*status/i],abort:[true,/waiting.*status/i],reset:[true,/waiting.*status/i]});assert.deepEqual(native.client.readback(),before);const response=p.waitForResponse(r=>r.url().endsWith('/guided/status'));release();assert.equal((await (await response).json()).status,'SUCCEEDED');await p.waitForFunction(()=>!document.querySelector('#reset-starter').disabled);await assertStarterControls(p,{run:[true,/reset/i],abort:[true,/finished/i],reset:[false,/budget.*not/i]});assert.deepEqual(calls,[['GET','status']]);assert.deepEqual(native.client.readback(),before);
 }finally{release?.();await f.close();}
});

for(const failure of ['denied','missing','unusable','superseded'])test('731 initial status '+failure+' never enables a mutation',async()=>{
 const f=await guidedBrowserFixture528({width:390,height:844});let release;try{
  const p=f.page,seen=[],owner=f.guidance.nativeOwner('tenant-a'),before=owner.client.readback();p.on('request',r=>{if(r.url().endsWith('/guided/command'))seen.push(r.method());});let first=true,arrived;const ready=new Promise(ok=>arrived=ok),hold=new Promise(ok=>release=ok);
  await p.route('**/guided/status',async route=>{if(!first)return route.abort();first=false;if(failure==='denied')return route.fulfill({status:403,body:''});if(failure==='missing')return route.abort();if(failure==='unusable')return route.fulfill({json:{status:'IDLE'}});const response=await p.context().request.get(route.request().url(),{ignoreHTTPSErrors:true});assert.equal((await response.json()).status,'IDLE');arrived();await hold;await route.fulfill({response});});await p.goto(f.fixture.origin+'/t/tenant-a/guided');
  if(failure==='superseded'){await ready;await p.getByRole('button',{name:'Refresh status',exact:true}).press('Enter');}
  await p.waitForFunction(()=>document.querySelector('#run-reason').textContent.includes('unavailable'));
  if(failure==='superseded'){const done=p.waitForResponse(r=>r.url().endsWith('/guided/status')&&r.status()===200);release();await (await done).finished();await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));}
  await assertStarterControls(p,{run:[true,/unavailable/i],abort:[true,/unavailable/i],reset:[true,/unavailable/i]});assert.deepEqual(seen,[]);assert.deepEqual(owner.client.readback(),before);
 }finally{release?.();await f.close();}
});

for(const failure of ['denied','missing','late'])test('731 refresh '+failure+' grants no starter action',async()=>{
 const f=await guidedBrowserFixture528({width:390,height:844});try{
  const p=f.page,refresh=p.getByRole('button',{name:'Refresh status',exact:true}),actions=[];p.on('request',r=>{if(r.url().endsWith('/guided/command'))actions.push(r.method());});await p.goto(f.fixture.origin+'/t/tenant-a/guided');
  // Finish the cookie-refreshing initial read before isolating the two explicit reads.
  await p.waitForFunction(()=>document.getElementById('business-status').textContent==='IDLE'&&!document.getElementById('run-starter').disabled);
  let release,arrived;const hold=new Promise(ok=>release=ok),ready=new Promise(ok=>arrived=ok);let first=true;
  if(failure==='late')await p.route('**/guided/status',async route=>{if(!first)return route.continue();first=false;const response=await p.context().request.get(route.request().url(),{ignoreHTTPSErrors:true});assert.equal(response.status(),200);assert.equal((await response.json()).status,'IDLE');arrived();await hold;await route.fulfill({response});});
  if(failure==='late'){await refresh.press('Enter');await ready;}
  if(failure==='missing')await p.route('**/guided/status',r=>r.abort());else await p.context().clearCookies();
  await refresh.press('Enter');await p.waitForFunction(()=>document.getElementById('progress').textContent.includes('denied')||document.getElementById('progress').textContent.includes('fetch'));
  if(failure==='late'){const delivered=p.waitForResponse(r=>r.url().endsWith('/guided/status')&&r.status()===200);release();await (await delivered).finished();await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));}
  await assertStarterControls(p,{run:[true,/status.*unavailable/i],abort:[true,/status.*unavailable/i],reset:[true,/status.*unavailable/i]});assert.ok(await refresh.isEnabled());assert.deepEqual(actions,[]);assert.equal(f.guidance.nativeOwner('tenant-a').client.readback().status,'IDLE');
 }finally{await f.close();}
});

test("PAN528 non-admin browser resets only its completed native starter without replenishing budget or rewriting first visible time", async () => {
  const f = await guidedBrowserFixture528({width:390,height:844});
  try {
    await f.page.goto(f.fixture.origin + "/t/tenant-a/guided");
    const native = f.guidance.nativeOwner("tenant-a"); const foreign = f.guidance.nativeOwner("tenant-b"); const foreignBefore = foreign.client.readback();
    await f.page.waitForFunction(()=>!document.getElementById('run-starter').disabled);const idle={run:[false,/ready/i],abort:[true,/no running/i],reset:[true,/no completed/i]};await assertStarterControls(f.page,idle);
    await f.page.keyboard.press('Tab');assert.equal(await f.page.locator(':focus').getAttribute('id'),'run-starter');await f.page.keyboard.press('Enter');
    await f.page.waitForFunction(() => ["SUCCEEDED", "FAILED"].includes(document.getElementById("business-status").textContent));
    await f.page.waitForFunction(() => Number(document.getElementById("first-value").textContent) > 0);
    assert.equal(await f.page.getByTestId("business-result-status").innerText(), "SUCCEEDED");
    const first = await f.page.getByTestId("technical-first-value-ms").innerText(); assert.ok(Number(first) > 0);
    const reset = f.page.getByRole("button", { name: "Reset own starter", exact: true });
    assert.equal(await reset.count(), 1, "PAN528_OPERABLE_OWN_RESET_REQUIRED: an internal reset is not a non-admin browser journey");
    const response = f.page.waitForResponse(r => r.url() === f.fixture.origin + "/t/tenant-a/guided/command" && r.request().postDataJSON().action === "RESET_STARTER");
    await f.page.waitForFunction(()=>!document.getElementById('reset-starter').disabled);await assertStarterControls(f.page,{run:[true,/reset/i],abort:[true,/finished/i],reset:[false,/budget.*not/i]});await reset.press('Enter'); assert.equal((await response).status(), 200);
    await f.page.waitForFunction(() => document.getElementById("business-status").textContent === "IDLE");
    assert.equal(await f.page.getByTestId("observed-business-value").innerText(), "Not observed");
    assert.equal(await f.page.getByTestId("technical-first-value-ms").innerText(), first);
    assert.equal(native.client.readback().budget.runtime.consumedUnits, 1);
    await assertStarterControls(f.page,idle);
    assert.deepEqual(foreign.client.readback(), foreignBefore);
    assert.equal(await f.page.getByRole("button", { name: "Run starter", exact: true }).isEnabled(), true);
    assert.deepEqual(f.errors, []);
    if (process.env.PAN528_EVIDENCE_DIR) await f.page.screenshot({ path: join(process.env.PAN528_EVIDENCE_DIR, "actual-browser-own-reset-preserved-budget-and-first-time.png"), fullPage: true });
  } finally { await f.close(); }
});
