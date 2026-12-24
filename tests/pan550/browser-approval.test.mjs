import{join}from'node:path';import test from'node:test';import assert from'node:assert/strict';import {existsSync,readFileSync,writeFileSync}from'node:fs';import{contactBrowserFixture,browserFixture550,openAdministration550,capture550}from'./browser-fixture.mjs';
const card=f=>f.page.locator('.administration-card:has([data-admin-diff="business"])');
async function prepare(f){await openAdministration550(f);await card(f).locator('[role="status"]').waitFor();await f.page.locator('[data-approval-state="EMPTY"]').waitFor();await f.page.getByRole('button',{name:'Bestehenden synthetischen Fachproposal nur vorbereiten',exact:true}).click();await f.page.locator('[data-approval-state="PENDING"]').waitFor();assert.equal(f.counts.mutations,0);}
async function approve(f){await f.page.locator('#pan550-proposal-confirmation').check();await f.page.getByRole('button',{name:'Nur sichtbaren fachlichen Proposal freigeben',exact:true}).click();await f.page.locator('[data-approval-state="APPROVED"]').waitFor();assert.equal(f.counts.mutations,0);}
async function execute(f){await f.page.locator('#pan550-effect-confirmation').check();await f.page.getByRole('button',{name:'Signierten lokalen Auftrag genau einmal ausführen',exact:true}).click();await f.page.locator('[data-approval-state="OUTCOME_UNCONFIRMED"]').waitFor();}
async function reread(f,phase){await f.page.getByRole('button',{name:'Freigabe und persistiertes Fachziel unabhängig lesen',exact:true}).click();await f.page.locator('[data-approval-state="'+phase+'"]').waitFor();}

test('703 contact owner separately confirms and revokes an exact synthetic rule',async()=>{
 const f=await contactBrowserFixture();try{
  await f.page.locator('[data-backend="administration"][data-outcome="READBACK_RECEIVED"]').waitFor();
  const area=f.page.getByRole('region',{name:'Synthetische Kontaktregel'});assert.equal(await area.count(),1,'separate contact policy decision absent');
  const status=area.getByRole('status');await status.filter({hasText:'Keine Kontaktregel'}).waitFor();
  await f.page.getByRole('button',{name:'Lokalen Angebotsentwurf prüfen',exact:true}).click();await f.page.getByText(/^Keine Position →/).waitFor();assert.equal(f.contactOwner.manager.readContactRule().state,'NONE');
  const press=name=>area.getByRole('button',{name,exact:true}).click();await press('Genau diese Kontaktregel bestätigen');await status.filter({hasText:'Änderung nicht bestätigt'}).waitFor();assert.equal(f.contactOwner.manager.readContactRule().state,'NONE');f.contactOwner.sign('ENABLE');await press('Genau diese Kontaktregel bestätigen');await status.filter({hasText:'Aktiv'}).waitFor();
  for(let i=1;i<=2;i++){await press('Synthetischen Kontakt einmal anwenden');await status.filter({hasText:'Belege: '+i}).waitFor();}
  await f.page.reload();await status.filter({hasText:'Belege: 2'}).waitFor();f.contactOwner.sign('REVOKE');await press('Nur diese Kontaktregel widerrufen');await status.filter({hasText:'Widerrufen'}).waitFor();
  assert.equal(await area.getByRole('button',{name:'Synthetischen Kontakt einmal anwenden'}).isDisabled(),true);assert.match(await status.innerText(),/Generation 1/);
  assert.equal(f.contactOwner.manager.record.dispatch,'ACTIVE');const state=f.contactOwner.manager.readContactRule();assert.equal(state.state,'REVOKED');assert.equal(state.uses.length,2);assert.equal(new Set(state.uses.map(u=>u.actionDigest)).size,2);
  for(const u of state.uses){const effect=f.contactOwner.readEffect(u.replayKey);assert.equal(effect.receipt.actionDigest,u.actionDigest);assert.equal(effect.receipt.policyGeneration,state.generation);assert.equal(u.ruleVersion,1);}
  const directory=process.env.PAN550_BROWSER_EVIDENCE, path=join(directory,'703-contact-revoked.png'), screenshot=await area.screenshot({path}),{createHash}=await import('node:crypto'),hash=b=>createHash('sha256').update(b).digest('hex');
  const readback=Buffer.from(JSON.stringify({state,effects:state.uses.map(u=>f.contactOwner.readEffect(u.replayKey).receipt)},null,2));writeFileSync(join(directory,'703-contact-readback.json'),readback);
  const meta={schema:'contact-evidence/v2',scope:'isolated browser fixture',image:'703-contact-revoked.png',sha256:hash(screenshot),readback:'703-contact-readback.json',readbackSha256:hash(readback),status:await status.innerText(),actionDigests:state.uses.map(u=>u.actionDigest)};writeFileSync(path+'.json',JSON.stringify(meta,null,2));assert.equal(hash(readFileSync(path)),JSON.parse(readFileSync(path+'.json')).sha256);
  f.contactOwner.advance();await press('Regelstand unabhängig lesen');await status.filter({hasText:'Regelstand nicht bestätigt'}).waitFor();await press('Historische Kontaktbelege lesen');for(const u of state.uses)await area.getByText(new RegExp(f.contactOwner.readEffect(u.replayKey).receipt.receiptDigest)).waitFor();assert.equal(await area.getByRole('button',{name:'Synthetischen Kontakt einmal anwenden'}).isDisabled(),true);
  await f.page.context().clearCookies();await press('Historische Kontaktbelege lesen');await area.getByText('Historische Belege nicht verfügbar.').waitFor();assert.equal((await area.innerText()).includes(state.uses[0].actionDigest),false);
 }finally{await f.close();}
});
test('703 reviewer distinguishes no consent, proposal-only consent and a separately authorized bounded rule',async()=>{
 const f=await browserFixture550({approval:true});try{
  await prepare(f);const area=card(f),status=area.getByRole('status');
  assert.match(await status.innerText(),/Keine Freigabe/);
  const rule=area.getByText(/^Begrenzte Regel:/);assert.equal(await rule.isVisible(),true);
  assert.match(await rule.innerText(),/nicht eingerichtet.*Erweiterung.*neue ausdrückliche Zustimmung/);
  const journal=()=>Object.values(JSON.parse(readFileSync(f.approvalRuntime.workbench.receiptPath,'utf8')).decisions);
  assert.equal(journal().length,0);await approve(f);await f.page.reload();await f.page.locator('[data-approval-state="APPROVED"]').waitFor();
  const response=f.page.waitForResponse(r=>r.url().endsWith('/administration/approval')&&r.request().postDataJSON().operation==='READ');await reread(f,'APPROVED');const v=await (await response).json();
  assert.equal(v.activationAuthorized,false);assert.equal(v.decision.ownerDecision,'APPROVE');assert.equal(v.authority.kind,'OWNER_ESCALATION_LEASE_HMAC_V1');assert.equal(v.decision.receiptDigest,journal()[0].receipt.receiptDigest);
  assert.match(await status.innerText(),/Einmalzustimmung.*nur für diesen Vorschlag/);assert.equal(await rule.isVisible(),true);assert.equal(journal().length,1);assert.equal(f.counts.mutations,0);assert.equal(existsSync(f.orderTarget),false);
  await status.scrollIntoViewIfNeeded();await capture550(f,'703-einmalzustimmung-und-regelgrenze');
 }finally{await f.close();}
});
test('730 authorized administration tour explains three current targets without dispatch',async()=>{const f=await browserFixture550();try{const p=f.page;await openAdministration550(f);const title='Hilfe zur Administration',trigger=p.getByRole('button',{name:title,exact:true}),d=p.getByRole('dialog',{name:title});assert.equal(await trigger.count(),1,'authorized administration needs its own help');const before=JSON.stringify(f.status()),requests=f.requests.length;await trigger.press('Enter');for(const [i,label] of ['Einrichtungsstand','Berechtigung','Wiederaufnahme'].entries()){if(i)await d.getByRole('button',{name:'Weiter'}).press('Enter');const step=d.locator('[aria-current=step]');await step.filter({hasText:new RegExp(label)}).waitFor();assert.doesNotMatch(await step.innerText(),/nicht zur Verfügung/);}await p.keyboard.press('Escape');assert.ok(await trigger.evaluate(e=>document.activeElement===e));await trigger.press('?');await d.getByText(/^Schritt 1 von 3/).waitFor();assert.equal(f.requests.length,requests);assert.equal(JSON.stringify(f.status()),before);}finally{await f.close();}});
test('704 explicitly approve one synthetic local offer line and reopen its version-bound sources',async()=>{
 const f=await browserFixture550({approval:true,localOfferDraft:true});try{await openAdministration550(f);await f.page.locator('[data-approval-state="EMPTY"]').waitFor();const btn=n=>f.page.getByRole('button',{name:n,exact:true}),file=join(f.approvalRuntime.dir,'offer-draft-line-v1.json');assert.equal(await btn('Lokalen Angebotsentwurf prüfen').count(),1,'separate offer draft path required');
  await btn('Lokalen Angebotsentwurf prüfen').click();await f.page.getByText('Keine Position → SYN-CLIP · 3 Stück zu 125 Cent EUR',{exact:true}).waitFor();assert.equal(existsSync(file),false);const save=btn('Genau diese Entwurfsposition speichern');assert.equal(await save.isDisabled(),true);await f.page.getByLabel('Diese Angebotsposition mit diesen Quellen einmalig freigeben',{exact:true}).check();await save.press('Enter');await f.page.getByText('Speicherantwort ist kein Nachweis. Position unabhängig lesen.',{exact:true}).waitFor();
  const persisted=JSON.parse(readFileSync(file,'utf8'));assert.deepEqual([persisted.line.article,persisted.line.quantity,persisted.line.unitPriceMinor,persisted.line.currency],['SYN-CLIP',3,125,'EUR']);await f.page.reload();await f.page.locator('[data-approval-state="EMPTY"]').waitFor();await btn('Gespeicherte Entwurfsposition lesen').click();await f.page.getByText('Gespeicherte Position: SYN-CLIP · 3 Stück zu 125 Cent EUR',{exact:true}).waitFor();for(const source of [persisted.line.request,persisted.line.catalog])await f.page.getByText(source.ref+' · '+source.digest,{exact:true}).waitFor();const native=f.approvalRuntime,proposal=Object.values(native.workbench.state.proposals).find(p=>p.requestKind==='LOCAL_SYNTHETIC_OFFER_LINE');assert.ok(proposal);assert.deepEqual(proposal.businessDiff.after,persisted.line);const stored=JSON.parse(readFileSync(native.workbench.receiptPath,'utf8')).decisions[proposal.decisionDigest];assert.equal(stored.receipt.ownerDecision,'APPROVE');assert.equal(stored.receipt.actionDigest,proposal.actionDigest);assert.equal(stored.authority.purpose,'CREATE_LOCAL_SYNTHETIC_OFFER_LINE');assert.equal(Object.keys(native.gate.state.effects).length,1);assert.equal(f.counts.mutations,0,'no ERP provider call');assert.equal(existsSync(f.orderTarget),false);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('704 default denies offer and rejected local draft never writes an offer or an order',async()=>{
 for(const enabled of [false,true]){const f=await browserFixture550({approval:true,localOfferDraft:enabled});try{
  await openAdministration550(f);await f.page.locator('[data-approval-state="EMPTY"]').waitFor();const btn=name=>f.page.getByRole('button',{name,exact:true}),path=join(f.approvalRuntime.dir,'offer-draft-line-v1.json');
  if(!enabled){assert.equal(await btn('Lokalen Angebotsentwurf prüfen').count(),0);const {decision}=f.approvalRuntime.poc.decide({schemaVersion:'chimpmaera.demo/admin-ai-request/v1',actor:'agent:admin-ai-poc',requestKind:'LOCAL_SYNTHETIC_OFFER_LINE',replayKey:'admin-ai:poc:offer:'+'0'.repeat(40)});assert.equal(decision.outcome,'DENY');assert.equal(decision.authority,null);}
  else{await btn('Lokalen Angebotsentwurf prüfen').click();await btn('Diese Entwurfsposition ablehnen').click();await f.page.getByText('Entwurf abgelehnt.',{exact:true}).waitFor();assert.equal(await btn('Genau diese Entwurfsposition speichern').isDisabled(),true);const [d]=Object.values(JSON.parse(readFileSync(f.approvalRuntime.workbench.receiptPath,'utf8')).decisions);assert.equal(d.receipt.ownerDecision,'REJECT');assert.equal(d.authority,null);}
  assert.equal(existsSync(path),false);assert.equal(existsSync(f.orderTarget),false);assert.equal(f.counts.mutations,0);
 }finally{await f.close();}}
});
test('704 an Order approval cannot save an offer; lost offer reply is read without a second create',async()=>{
 const f=await browserFixture550({approval:true,localOfferDraft:true});try{await prepare(f);await approve(f);const [order]=Object.values(f.approvalRuntime.workbench.state.proposals);const button=name=>f.page.getByRole('button',{name,exact:true}),file=join(f.approvalRuntime.dir,'offer-draft-line-v1.json');await button('Lokalen Angebotsentwurf prüfen').click();await f.page.getByText(/^Keine Position →/).waitFor();
  const {forward549}=await import('../pan549/browser-fixture.mjs');let attempts=0;await f.page.route('**/administration/approval',async route=>{const b=route.request().postDataJSON();if(b.operation!=='SAVE')return route.continue();attempts++;if(attempts===1){const denied=await forward549(f,route,v=>{v.expectedProposalDigest=order.proposalDigest;});assert.equal(denied.status,409);assert.equal(existsSync(file),false);await route.fulfill({status:denied.status,body:denied.body,contentType:'application/json'});}else{const committed=await forward549(f,route);assert.equal(committed.status,200);assert.ok(existsSync(file));await route.abort();}});
  for(let i=0;i<2;i++){if(i){await button('Gespeicherte Entwurfsposition lesen').click();await f.page.getByText(/^Keine Position →/).waitFor();}await f.page.getByLabel('Diese Angebotsposition mit diesen Quellen einmalig freigeben',{exact:true}).check();await button('Genau diese Entwurfsposition speichern').click();await f.page.getByText('Entwurf nicht bestätigt. Nur unabhängig lesen, nicht erneut speichern.',{exact:true}).waitFor();}
  await button('Gespeicherte Entwurfsposition lesen').click();await f.page.getByText(/^Gespeicherte Position: SYN-CLIP/).waitFor();assert.equal(attempts,2);assert.equal(Object.keys(f.approvalRuntime.gate.state.effects).length,1);assert.equal(f.counts.mutations,0);assert.equal(existsSync(f.orderTarget),false);
 }finally{await f.close();}
});
test('702 reopen two independently bound decision entries by their recorded IDs, not by time or latest receipt',async()=>{
 const clock={value:Date.now()},f=await browserFixture550({approval:true,clock});try{
  await prepare(f);await approve(f);const rt=f.approvalRuntime,records=()=>Object.values(JSON.parse(readFileSync(rt.workbench.receiptPath,'utf8')).decisions);
  const first=records()[0];assert.ok(first.historyEvent,'the deciding owner must persist the entry with its original receipt');
  // The protected UI offers one fixed proposal. A separate native proposal uses the same guarded
  // workbench, reviewer and scope, and the same clock instant, without adding a browser mutation route.
  const session=f.sessions.authenticate({cookie:f.issued.cookieHeader});const guard=()=>assert.equal(f.sessions.authenticate({cookie:f.issued.cookieHeader}).subjectId,session.subjectId);
  await rt.withCurrentOwnerGuard(guard,async()=>{const d=rt.poc.decide({schemaVersion:'chimpmaera.demo/admin-ai-request/v1',actor:'agent:admin-ai-poc',requestKind:'SYNTHETIC_DOLIBARR_ORDER_CREATE',replayKey:'admin-ai:poc:order:pan550:second-native-review'}).decision;await rt.workbench.register(d);await rt.workbench.decide({decisionDigest:d.decisionDigest,ownerDecision:'REJECT',ownerActor:session.subjectId,historyScope:f.sessions.binding.identityDigest});});
  const both=records();assert.equal(both.length,2);assert.equal(both[0].receipt.decidedAtMs,both[1].receipt.decidedAtMs);assert.notEqual(both[0].historyEvent.entryId,both[1].historyEvent.entryId);
  await f.page.reload();await f.page.locator('[data-approval-state="APPROVED"]').waitFor();const rec=f.page.getByRole('region',{name:'Taskverlauf'}),list=rec.getByRole('button',{name:'Entscheidungseinträge laden'}),count=f.requests.length;
  await list.click();for(const {historyEvent:event,receipt} of both.toReversed()){const row=rec.getByRole('listitem').filter({hasText:event.entryId});assert.equal(event.receiptDigest,receipt.receiptDigest);
   const response=f.page.waitForResponse(r=>r.url().endsWith('/administration/approval')&&r.request().postDataJSON().operation==='RECEIPT');await row.getByRole('button',{name:'Originalbeleg öffnen'}).press('Enter');const r=await response;assert.equal(r.status(),200);assert.equal(r.request().postDataJSON().entryId,event.entryId);const d=await r.json();assert.deepEqual(d.entries,[{entryId:event.entryId,receiptDigest:receipt.receiptDigest,proposalDigest:receipt.proposalDigest,actionDigest:receipt.actionDigest,ownerDecision:receipt.ownerDecision,decidedAtMs:receipt.decidedAtMs}]);await rec.getByText(receipt.receiptDigest,{exact:true}).waitFor();await rec.getByText(receipt.proposalDigest,{exact:true}).waitFor();}
  assert.deepEqual(f.requests.slice(count).filter(q=>q.path.endsWith('/approval')).map(q=>q.body.operation),['LIST_DECISIONS','RECEIPT','RECEIPT']);assert.equal(f.counts.mutations,0);assert.equal(existsSync(f.orderTarget),false);
  // Compatibility control: restore the original (receipt+authority only) record shape for the first decision.
  const path=rt.workbench.receiptPath,legacy=JSON.parse(readFileSync(path,'utf8'));delete legacy.decisions[first.receipt.decisionDigest].historyEvent;writeFileSync(path,JSON.stringify(legacy));
  await list.click();await rec.getByText('Altentscheidung ohne aufgezeichnete Eintragsbindung. Kein Beleg über den Verlauf zugeordnet.',{exact:true}).waitFor();assert.equal(await rec.getByRole('listitem').count(),1);assert.equal(await rec.getByText(first.historyEvent.entryId,{exact:false}).count(),0);assert.equal(Object.hasOwn(records().find(x=>x.receipt.receiptDigest===first.receipt.receiptDigest),'historyEvent'),false);
  const reader=f.sessions.issueOwnerSession({subjectId:'owner:local-demo',role:'reader',expiresAtMs:Date.now()+60000});await f.context.clearCookies();await f.context.addCookies([{name:'__Host-pan527-session',value:reader.cookieHeader.split('=')[1],url:f.tls.origin,secure:true,httpOnly:true,sameSite:'Strict'}]);await list.click();await rec.getByText('Entscheidungsbeleg nicht verfügbar.',{exact:true}).waitFor();assert.equal(await rec.getByText(first.receipt.receiptDigest,{exact:true}).count(),0);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('702 inspect the recorded proposal source before approval and after a regular reload',async()=>{
 const f=await browserFixture550({approval:true});try{
  await prepare(f);const proposals=JSON.parse(readFileSync(f.approvalRuntime.workbench.receiptPath,'utf8')).proposals;const [proposal]=Object.values(proposals);assert.equal(Object.keys(proposals).length,1);
  for(const reload of [false,true]){if(reload){await f.page.reload();await f.page.locator('[data-approval-state="PENDING"]').waitFor();}
   const field=card(f).locator('details').filter({has:f.page.getByText('Quelle des Vorschlags prüfen',{exact:true})});assert.equal(await field.count(),1,'the pending proposal has an inspectable source, not only the current target digest');const summary=field.locator('summary');const calls=f.requests.length;await summary.focus();await summary.press('Enter');
   assert.equal(await field.getByText(proposal.snapshotDigest,{exact:true}).isVisible(),true);assert.equal(await field.getByText(proposal.businessDiff.priorState.snapshotVersion,{exact:true}).isVisible(),true);assert.equal(await field.getByText(proposal.businessDiff.policy.id,{exact:true}).isVisible(),true);assert.equal(f.requests.length,calls);assert.equal(await f.page.locator('#pan550-proposal-confirmation').isChecked(),false);
  }
  assert.equal(f.counts.mutations,0);assert.equal(existsSync(f.orderTarget),false);assert.equal(Object.keys(f.approvalRuntime.workbench.state.decisions).length,0);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('REC-03 unconfirmed browser rejection allows a real reread but not another attempt',async()=>{
 const f=await browserFixture550({approval:true});
 try{
  await prepare(f);
  let intercepted=0;
  // Fail this one local fixture request before it reaches the real owner. READs are not stubbed.
  await f.page.route('**/workspace/administration/approval',route=>{
   if(route.request().postDataJSON()?.operation!=='REJECT')return route.fallback();
   intercepted++;return route.abort('failed');
  });
  const reject=f.page.getByRole('button',{name:'Sichtbaren fachlichen Vorschlag ablehnen',exact:true});
  const confirmation=f.page.getByRole('checkbox',{name:'Diesen Vorschlag endgültig ablehnen. Keine Ausführung.',exact:true});
  await confirmation.check();await reject.click();
  await f.page.locator('[data-approval-state="OUTCOME_UNCONFIRMED"]').waitFor();
  assert.equal(intercepted,1);
  const reads=()=>f.requests.filter(x=>x.path.endsWith('/approval')&&x.body.operation==='READ').length;
  const before=reads();
  await reread(f,'PENDING');
  assert.equal(reads(),before+1,'the independent reread must reach the native read path');
  assert.equal(await confirmation.isDisabled(),true,'a reread must not re-arm a fenced rejection');
  assert.equal(await confirmation.isChecked(),false);
  assert.equal(await reject.isDisabled(),true);
  assert.match(await card(f).getByRole('status').innerText(),/noch offen.*Ablehnungsversuch.*unbestätigt.*nicht erneut senden/iu);
  assert.equal(intercepted,1);
  assert.equal(Object.keys(f.approvalRuntime.workbench.state.decisions).length,0);
  assert.equal(f.counts.mutations,0);assert.equal(existsSync(f.orderTarget),false);
 }finally{await f.close();}
});

test('REC-03 real browser rejects the visible proposal once and independently rereads the terminal no-effect decision',async()=>{
 const f=await browserFixture550({approval:true});
 try{
  await prepare(f);
  const pending=Object.values(f.approvalRuntime.workbench.state.proposals)[0];
  assert.ok(pending,'native proposal exists before decision');
  const status=card(f).getByRole('status');assert.equal(await status.isVisible(),true);
  assert.match(await status.innerText(),/wartet auf Freigabe.*nicht ausgeführt/iu);
  assert.equal(Object.keys(f.approvalRuntime.workbench.state.decisions).length,0);
  assert.equal(await f.page.getByRole('button',{name:'Signierten lokalen Auftrag genau einmal ausführen',exact:true}).isDisabled(),true);
  assert.match(await f.page.locator('[data-admin-diff="business"]').innerText(),/CM-ADMIN-AI-ESCALATION-001/u);
  const reject=f.page.getByRole('button',{name:'Sichtbaren fachlichen Vorschlag ablehnen',exact:true});
  assert.equal(await reject.count(),1,'PENDING exposes exactly one explicit rejection control');
  const confirmation=f.page.getByRole('checkbox',{name:'Diesen Vorschlag endgültig ablehnen. Keine Ausführung.',exact:true});
  assert.equal(await confirmation.isChecked(),false);
  assert.equal(await reject.isDisabled(),true);
  await confirmation.focus();await f.page.keyboard.press('Space');
  await reject.focus();await f.page.keyboard.press('Enter');await f.page.keyboard.press('Enter');
  await f.page.locator('[data-approval-state="REJECTED"]').waitFor();
  assert.match(await card(f).getByRole('status').innerText(),/abgelehnt.*keine Freigabe.*keine Fachwirkung/iu);
  assert.equal(await confirmation.isChecked(),false);
  assert.equal(await reject.isDisabled(),true);
  assert.equal(await f.page.getByRole('button',{name:'Nur sichtbaren fachlichen Proposal freigeben',exact:true}).isDisabled(),true);
  assert.equal(await f.page.getByRole('button',{name:'Signierten lokalen Auftrag genau einmal ausführen',exact:true}).isDisabled(),true);
  const approvalPage=f.page.url();
  await f.page.reload();
  assert.equal(f.page.url(),approvalPage,'reload preserves the actual administration route');
  await f.page.locator('[data-approval-state="REJECTED"]').waitFor();
  await reread(f,'REJECTED');
  const decisions=f.requests.filter(x=>['REJECT','APPROVE','EXECUTE','RECONCILE'].includes(x.body?.operation));
  assert.deepEqual(decisions.map(x=>[x.body.operation,x.body.expectedProposalDigest,x.body.confirmation]),[['REJECT',pending.proposalDigest,'CONFIRM_OWNER_REJECT_NO_AUTHORITY']]);
  const decision=f.approvalRuntime.workbench.state.decisions[pending.decisionDigest];
  assert.equal(decision.receipt.ownerDecision,'REJECT');assert.equal(decision.authority,null);
  assert.equal(f.counts.mutations,0);assert.equal(existsSync(f.orderTarget),false);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('PUI09 real browser factual proposal-before-approve and separate signed effect, independent persisted target, responsive390 keyboard/DUI10 same-panel',async()=>{const f=await browserFixture550({approval:true});try{await prepare(f);const diff=await f.page.locator('[data-admin-diff="business"]').innerText();assert.match(diff,/Kundenreferenz: nicht vorhanden → CM-ADMIN-AI-ESCALATION-001/);assert.match(diff,/Kunden-ID: nicht vorhanden → 7/);assert.match(diff,/Auftragsdatum.*nicht vorhanden → 1767225600/);assert.match(diff,/Budgetobergrenze 0.00 EUR/);assert.equal(await f.page.getByRole('button',{name:'Nur sichtbaren fachlichen Proposal freigeben',exact:true}).isDisabled(),true);await f.page.locator('#pan550-proposal-confirmation').focus();await f.page.keyboard.press('Space');assert.equal(await f.page.locator('#pan550-proposal-confirmation').isChecked(),true);await f.page.locator('[data-admin-diff="business"]').scrollIntoViewIfNeeded();await capture550(f,'desktop-current-authoritative-proposal-before-approval');await approve(f);await f.page.setViewportSize({width:390,height:844});await f.page.locator('#pan550-effect-confirmation').scrollIntoViewIfNeeded();await capture550(f,'390-current-approved-not-executed');await execute(f);assert.equal(f.counts.mutations,1);assert.doesNotMatch(await card(f).innerText(),/Persistierten fachlichen Zielzustand unabhängig gelesen/);await reread(f,'PERSISTED');assert.match(await card(f).innerText(),/Persistierten fachlichen Zielzustand unabhängig gelesen: genau ein synthetischer Auftrag/);assert.deepEqual(JSON.parse(readFileSync(f.orderTarget,'utf8')),{id:42,date:1767225600,ref_client:'CM-ADMIN-AI-ESCALATION-001',socid:7});assert.equal(f.counts.mutations,1);assert.equal(await f.page.getByRole('button',{name:'Signierten lokalen Auftrag genau einmal ausführen',exact:true}).isDisabled(),true);await f.page.locator('[data-admin-diff="business"]').scrollIntoViewIfNeeded();await capture550(f,'390-current-fachziel-independently-persisted');assert.deepEqual(f.requests.filter(x=>x.path.endsWith('/approval')).map(x=>x.body.operation),['READ','PREPARE','APPROVE','EXECUTE','READ']);for(const x of f.requests.filter(x=>x.path.endsWith('/approval')))assert.deepEqual(Object.keys(x.body).sort(),['schemaVersion','operation','expectedProposalDigest','confirmation','context'].sort());assert.equal(await f.page.locator('[id="shell.agent-panel"]').count(),1);assert.deepEqual(f.errors,[]);}finally{await f.close();}});
test('PUI09 real ambiguous browser effect no success or blind retry, independent UNKNOWN and explicit existing453 read-only recovery',async()=>{const f=await browserFixture550({approval:true,effectMode:'UNCONFIRMED'});try{await prepare(f);await approve(f);await execute(f);assert.equal(f.counts.mutations,1);await reread(f,'OUTCOME_UNKNOWN');assert.match(await card(f).innerText(),/Effekt unklar/);assert.equal(await f.page.getByRole('button',{name:'Signierten lokalen Auftrag genau einmal ausführen',exact:true}).isDisabled(),true);await f.page.setViewportSize({width:390,height:844});await f.page.locator('#pan550-reconcile-confirmation').scrollIntoViewIfNeeded();await capture550(f,'390-current-ambiguous-native-effect-no-retry');await f.page.getByRole('heading',{name:'Fachliche Freigaben',exact:true}).scrollIntoViewIfNeeded();await capture550(f,'390-current-ambiguous-status-and-proposal');await f.page.locator('#pan550-reconcile-confirmation').check();await f.page.getByRole('button',{name:'Unklaren Effekt ausdrücklich nur autoritativ abgleichen',exact:true}).click();await f.page.locator('[data-approval-state="OUTCOME_UNCONFIRMED"]').waitFor();await reread(f,'PERSISTED');assert.equal(f.counts.mutations,1);assert.equal(f.counts.reconciliations,1);assert.equal(f.requests.filter(x=>x.body.operation==='EXECUTE').length,1);assert.equal(f.requests.filter(x=>x.body.operation==='RECONCILE').length,1);assert.deepEqual(f.errors,[]);}finally{await f.close();}});
test('PUI09 browser signed lease expiry disables effect and actual server-denied Resume is not a success; other native views survive',async()=>{const clock={value:Date.now()},f=await browserFixture550({approval:true,clock});try{await prepare(f);await approve(f);clock.value+=31000;await reread(f,'EXPIRED');assert.equal(await f.page.getByRole('button',{name:'Signierten lokalen Auftrag genau einmal ausführen',exact:true}).isDisabled(),true);assert.equal(f.counts.mutations,0);const before=f.status().statusDigest;const reader=f.sessions.issueOwnerSession({subjectId:'owner:local-demo',role:'reader',expiresAtMs:Date.now()+180000});await f.context.clearCookies();await f.context.addCookies([{name:'__Host-pan527-session',value:reader.cookieHeader.split('=')[1],url:f.tls.origin,secure:true,httpOnly:true,sameSite:'Strict'}]);await f.page.locator('#pan550-setup-confirmation').check();await f.page.getByRole('button',{name:'Bestehende Einrichtung ausdrücklich fortsetzen',exact:true}).click();await f.page.locator('[data-backend="administration"][data-outcome="OUTCOME_UNCONFIRMED"]').waitFor();assert.equal(f.status().statusDigest,before);await f.page.getByRole('button',{name:'Aktuellen Kontext und persistiertes Setupziel unabhängig lesen',exact:true}).click();await f.page.locator('[data-backend="administration"][data-outcome="DENIED"]').waitFor();assert.doesNotMatch(await f.page.locator('main').innerText(),/PERSISTED_TARGET_RECONCILED|Erfolgreich fortgesetzt/);await f.context.clearCookies();await f.context.addCookies([{name:'__Host-pan527-session',value:f.issued.cookieHeader.split('=')[1],url:f.tls.origin,secure:true,httpOnly:true,sameSite:'Strict'}]);await f.page.getByRole('button',{name:'Eingangsrechnungsprüfung — nur lesen',exact:true}).click();await f.page.locator('[data-backend="erv"]').waitFor();await f.page.getByRole('button',{name:'Abmelden',exact:true}).click();await f.page.getByRole('heading',{name:'Abgemeldet',exact:true}).waitFor();assert.equal(f.counts.mutations,0);assert.deepEqual(f.errors,[]);}finally{await f.close();}});

test('PUI09 repeated explicit read-only453 recovery after still UNKNOWN really dispatches, bounded original core; never second EXECUTE/mutation',async()=>{const f=await browserFixture550({approval:true,effectMode:'UNKNOWN_THEN_PASS'});try{await prepare(f);await approve(f);await execute(f);await reread(f,'OUTCOME_UNKNOWN');for(let attempt=1;attempt<=2;attempt++){await f.page.locator('#pan550-reconcile-confirmation').check();await f.page.getByRole('button',{name:'Unklaren Effekt ausdrücklich nur autoritativ abgleichen',exact:true}).click();await f.page.locator('[data-approval-state="OUTCOME_UNCONFIRMED"]').waitFor();await reread(f,attempt===1?'OUTCOME_UNKNOWN':'PERSISTED');assert.equal(f.counts.reconciliations,attempt);assert.equal(f.counts.mutations,1);assert.equal(f.requests.filter(x=>x.body.operation==='EXECUTE').length,1);assert.equal(f.requests.filter(x=>x.body.operation==='RECONCILE').length,attempt);}assert.deepEqual(f.errors,[]);}finally{await f.close();}});
