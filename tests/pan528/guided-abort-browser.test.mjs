import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { guidedBrowserFixture528, assertStarterControls } from "./browser-fixture.mjs";

test("PAN528 non-admin browser requests a bound native abort without claiming child completion or refunding unresolved usage", async () => {
  const f = await guidedBrowserFixture528();
  try {
    await f.page.setViewportSize({width:390,height:844});
    await f.page.goto(f.fixture.origin + "/t/tenant-a/guided");
    const abort = f.page.getByRole("button", { name: "Abort starter", exact: true });
    assert.equal(await abort.count(), 1, "PAN528_OPERABLE_BOUND_ABORT_REQUIRED: native abort alone is not a browser action");
    const native = f.guidance.nativeOwner("tenant-a");
    // Hold only the real owner observation of child close, not the abort acknowledgement.
    let releaseClose;const heldClose=new Promise(ok=>releaseClose=ok);
    await f.page.route('**/guided/status',async route=>{
      const response=await f.page.context().request.get(route.request().url(),{ignoreHTTPSErrors:true});
      const state=await response.json();if(state.abortAcknowledged&&state.childCompleted&&state.status==='OUTCOME_UNKNOWN')await heldClose;
      await route.fulfill({response});
    });
    const started = f.page.waitForResponse(r => r.url().endsWith("/guided/command") && r.request().postDataJSON().action === "RUN_STARTER");
    await f.page.getByRole("button", { name: "Run starter", exact: true }).click();
    assert.equal((await started).status(), 200);
    const response = f.page.waitForResponse(r => r.url().endsWith("/guided/command") && r.request().postDataJSON().action === "ABORT_STARTER");
    await f.page.waitForFunction(()=>!document.getElementById('abort-starter').disabled);await assertStarterControls(f.page,{run:[true,/already|under way/i],abort:[false,/request/i],reset:[true,/still unknown/i]});
    await abort.press('Enter'); const acknowledged = await response; assert.equal(acknowledged.status(), 200);
    const ack = await acknowledged.json(); assert.equal(ack.abortAcknowledged, true); assert.equal(ack.childCompleted, false); assert.equal(ack.status, "OUTCOME_UNKNOWN");
    await f.page.waitForFunction(()=>document.getElementById('abort-reason')?.textContent.includes('acknowledged'));await assertStarterControls(f.page,{run:[true,/^The starter is already under way\. Use Refresh status\.$/],abort:[true,/^Abort acknowledged; this is not confirmation of completion\. Use Refresh status\.$/],reset:[true,/^The business effect is still unknown\. Use Refresh status; do not start or reset the operation again\.$/]});releaseClose();
    await native.owner.waitForChildCompletion();
    await f.page.getByRole("button", { name: "Refresh status", exact: true }).click();
    await f.page.waitForFunction(() => document.getElementById("progress").textContent.includes("unresolved"));
    assert.equal(await f.page.getByTestId("business-result-status").innerText(), "OUTCOME_UNKNOWN");
    assert.match(await f.page.getByTestId("native-starter-result").innerText(), /OUTCOME_UNKNOWN/, "PAN528_ABORT_EVIDENCE_REQUIRED: an aborted real dispatch must not still say Not run");
    assert.equal(await f.page.getByTestId("technical-first-value-ms").innerText(), "Not measured");
    assert.equal(await f.page.getByRole("button", { name: "Reset own starter", exact: true }).isDisabled(), true);
    await f.page.waitForFunction(()=>document.getElementById('abort-reason').textContent.includes('finished'));await assertStarterControls(f.page,{run:[true,/^The business effect is unknown\. Use Refresh status\.$/],abort:[true,/^The child process has finished\. There is nothing to abort\.$/],reset:[true,/^The business effect is still unknown\. Use Refresh status; do not start or reset the operation again\.$/]});
    const reason="The business effect is still unknown. Use Refresh status; do not start or reset the operation again.";
    const commands=[];const track=r=>{if(r.url().endsWith('/guided/command'))commands.push(r.method());};f.page.on('request',track);
    const reset=f.page.getByRole('button',{name:'Reset own starter',exact:true});const ax=await f.page.context().newCDPSession(f.page);const tree=await ax.send('Accessibility.getFullAXTree');await ax.detach();assert.equal(tree.nodes.find(n=>n.role?.value==='button'&&n.name?.value==='Reset own starter')?.description?.value,reason,'disabled reset must expose its current reason');assert.ok(await f.page.getByText(reason,{exact:true}).isVisible());assert.ok(await reset.isDisabled());const refresh=f.page.getByRole('button',{name:'Refresh status',exact:true});await refresh.focus();assert.ok(await refresh.evaluate(e=>document.activeElement===e));assert.deepEqual(commands,[]);f.page.off('request',track);
    const resetStatus = await f.page.evaluate(async ({ binding, operationId }) => (await fetch(location.pathname + "/command", { method: "POST", headers: { "content-type": "application/json", "x-pan527-csrf": sessionStorage.getItem("pan528-csrf") }, body: JSON.stringify({ action: "RESET_STARTER", operationId, binding }) })).status, { binding: ack.binding, operationId: "operation:browser-unknown-reset" });
    assert.equal(resetStatus, 409);
    const stopped = native.client.readback(); assert.equal(stopped.childCompleted, true); assert.equal(stopped.status, "OUTCOME_UNKNOWN");
    assert.equal(stopped.budget.runtime.committedUnits, 1); assert.equal(stopped.budget.runtime.consumedUnits, 0);
    assert.throws(() => native.owner.cleanup(), /GUIDED_OUTCOME_UNKNOWN_RETAINED/);
    assert.deepEqual(f.errors, []);
    if (process.env.PAN528_EVIDENCE_DIR) await f.page.screenshot({ path: join(process.env.PAN528_EVIDENCE_DIR, "actual-browser-abort-retained-unknown.png"), fullPage: true });
    console.log(JSON.stringify({ actualChromiumAbort: true, childCompletedAtAck: ack.childCompleted, childCompletedAfterNativeClose: stopped.childCompleted, outcome: stopped.status, blindResetHttpStatus: resetStatus, runtimeCommitted: stopped.budget.runtime.committedUnits, runtimeConsumed: stopped.budget.runtime.consumedUnits }));
  } finally { await f.close(); }
});
