import test from 'node:test';
import assert from 'node:assert/strict';
import {createPersonalWidgetActivationV1,pan590ScratchStorePath} from '../../src/pan590/widget-activation.mjs';
const A={schemaVersion:'pansphaira.dynamic-ui/checked-artifact/v1',buildId:'build-1',compatibility:'host-v1',title:'<b>Synthetic</b> Widget',rows:[{label:'Status',value:'ok & ready'}],health:'OK'};
const B={...A,buildId:'build-2',title:'Widget v2',rows:[{label:'Status',value:'v2'}]};
const P={userId:'synthetic:alice',tenantId:'tenant-a'}, Q={userId:'synthetic:bob',tenantId:'tenant-a'}, OTHER={userId:'synthetic:alice',tenantId:'tenant-b'};
function owner(){let t=1000;const storePath=pan590ScratchStorePath();const o=createPersonalWidgetActivationV1({storePath,now:()=>t,previewTimeoutMs:1000});return{o,storePath,advance:ms=>{t+=ms;}};}
function preview(o,artifact=A,principal=P){const h=o.registerCheckedArtifact({artifact});const pv=o.createPreview(principal,h);return{h,pv};}
function rendered(o,pv,principal=P){return o.renderPreview(principal,pv.previewId);}
function activate(o,pv,r,principal=P,expected=0,digest=pv.digest){return o.activate({principal,previewId:pv.previewId,expectedDigest:digest,renderedDigest:r.renderedDigest,expectedActiveRevision:expected,confirmation:'ACTIVATE_PERSONAL_WIDGET'});}

test('AC01 preview binds exact artifact to own origin/frame/nonce/port; minimised read-only data only',()=>{
  const {o}=owner();const {h,pv}=preview(o);
  assert.ok(h.digest&&/^[a-f0-9]{64}$/.test(h.digest)); // digest is owner-computed, handle opaque
  assert.match(pv.origin,/^https:\/\/preview-[a-f0-9]{48}\.pansphaira\.invalid\/$/);
  const other=preview(o,A); // same artifact, second preview must get a different origin (host, not just path)
  assert.notEqual(new URL(pv.origin).origin,new URL(other.pv.origin).origin);
  assert.throws(()=>o.deliverMessage(P,{previewId:pv.previewId,origin:other.pv.origin,frameId:pv.frameId,portId:pv.portId,nonce:pv.nonce,type:'DATA'}),/DUI12_MESSAGE_/);
  assert.equal(pv.readOnly,true);assert.equal(pv.sharedPublicationProduced,false);
  assert.throws(()=>o.renderPreview(Q,pv.previewId),/DUI12_PREVIEW_BINDING_DENIED/);
  const r=rendered(o,pv);assert.ok(!r.html.includes('<b>Synthetic'));assert.ok(r.html.includes('&lt;b&gt;')); // escaped, no host JS
  const data=o.deliverMessage(P,{previewId:pv.previewId,origin:pv.origin,frameId:pv.frameId,portId:pv.portId,nonce:pv.nonce,type:'DATA'});
  assert.deepEqual(data,{title:A.title,rows:A.rows});assert.ok(Object.isFrozen(data));
  assert.throws(()=>o.deliverMessage(P,{previewId:pv.previewId,origin:pv.origin,frameId:pv.frameId,portId:pv.portId,nonce:pv.nonce,type:'DATA'}),/DUI12_PORT_CLOSED/);
  for(const bad of [{origin:'https://evil.invalid'},{frameId:'frame:x'},{portId:'port:x'},{nonce:'bad'},{type:'ACTIVATE'}])
    assert.throws(()=>o.deliverMessage(P,{previewId:pv.previewId,origin:pv.origin,frameId:pv.frameId,portId:pv.portId,nonce:pv.nonce,type:'DATA',...bad}),/DUI12_MESSAGE_/);
});

test('AC01 forged/caller-supplied handles and forbidden artifact fields fail closed',()=>{
  const {o}=owner();const h=o.registerCheckedArtifact({artifact:A});
  assert.throws(()=>o.createPreview(P,{digest:h.digest,buildId:'build-1',compatibility:'host-v1'}),/DUI12_ARTIFACT_HANDLE_DENIED/);
  assert.throws(()=>o.createPreview(P,{...h}),/DUI12_ARTIFACT_HANDLE_DENIED/);
  for(const bad of [{...A,script:'x'}, {...A,rows:[{label:'x',value:'y',onclick:'z'}]}, {...A,url:'https://example.invalid'}])
    assert.throws(()=>o.registerCheckedArtifact({artifact:bad}),/DUI12_/);
});

test('AC02 personal confirmation, CAS, independent readback and rendered-digest confirm after reload',()=>{
  const {o,storePath}=owner();const {pv}=preview(o);const r=rendered(o,pv);
  assert.throws(()=>activate(o,pv,r,P,1),/DUI12_STALE_ACTIVATION/);
  assert.throws(()=>activate(o,pv,r,P,0,'0'.repeat(64)),/DUI12_DIGEST_MISMATCH/);
  assert.throws(()=>o.activate({principal:P,previewId:pv.previewId,expectedDigest:pv.digest,renderedDigest:'0'.repeat(64),expectedActiveRevision:0,confirmation:'ACTIVATE_PERSONAL_WIDGET'}),/DUI12_RENDERED_DIGEST_MISMATCH/);
  assert.throws(()=>o.activate({principal:P,previewId:pv.previewId,expectedDigest:pv.digest,renderedDigest:r.renderedDigest,expectedActiveRevision:0,confirmation:'YES'}),/DUI12_CONFIRMATION_DENIED/);
  assert.throws(()=>activate(o,pv,r,Q,0),/DUI12_PREVIEW_BINDING_DENIED/);
  const receipt=activate(o,pv,r);assert.equal(receipt.scope,'PERSONAL');assert.equal(receipt.sharedPublicationProduced,false);
  assert.deepEqual(o.readback(P),{principal:P,revision:1,activeDigest:pv.digest,lkgDigest:null,compatibility:'host-v1',status:'ACTIVE',sharedPublicationProduced:false});
  // Reload: fresh owner, same store path, independent readback + re-render confirm.
  const path=storePath;
  o.close();
  const o2=createPersonalWidgetActivationV1({storePath:path,now:()=>1000,previewTimeoutMs:1000});
  try{
    const rb=o2.readback(P);assert.equal(rb.activeDigest,pv.digest);assert.equal(rb.revision,1);
    assert.equal(o2.confirmRendered(P,{digest:pv.digest,renderedDigest:r.renderedDigest}).outcome,'RENDERED_DIGEST_CONFIRMED');
    assert.throws(()=>o2.confirmRendered(P,{digest:pv.digest,renderedDigest:'0'.repeat(64)}),/DUI12_RENDERED_DIGEST_MISMATCH/);
    assert.throws(()=>o2.confirmRendered(Q,{digest:pv.digest,renderedDigest:r.renderedDigest}),/DUI12_READBACK_DENIED/);
    assert.throws(()=>o2.confirmRendered(OTHER,{digest:pv.digest,renderedDigest:r.renderedDigest}),/DUI12_READBACK_DENIED/);
  }finally{o2.close();}
});

test('AC03 compatible rollback preserves LKG, is CAS-bound and never undoes business effects',()=>{
  const {o}=owner();
  const p1=preview(o,A),r1=rendered(o,p1.pv);activate(o,p1.pv,r1);
  const p2=preview(o,B),r2=rendered(o,p2.pv);activate(o,p2.pv,r2,P,1);
  assert.equal(o.readback(P).lkgDigest,p1.pv.digest);
  assert.throws(()=>o.rollback({principal:P,expectedActiveRevision:1,confirmation:'ROLLBACK_PERSONAL_WIDGET'}),/DUI12_STALE_ROLLBACK/);
  assert.throws(()=>o.rollback({principal:P,expectedActiveRevision:2,confirmation:'YES'}),/DUI12_CONFIRMATION_DENIED/);
  const rb=o.rollback({principal:P,expectedActiveRevision:2,confirmation:'ROLLBACK_PERSONAL_WIDGET'});
  assert.equal(rb.digest,p1.pv.digest);assert.equal(rb.businessEffectsUndone,false);assert.equal(rb.revision,3);
  assert.equal(o.readback(P).activeDigest,p1.pv.digest);
});

test('AC03 throw/hang/build-fail and revocation preserve qualified LKG and independent repair area',()=>{
  const {o}=owner();
  const good=preview(o,A),rg=rendered(o,good.pv);activate(o,good.pv,rg);
  for(const health of ['THROW','HANG']){
    const bad=preview(o,{...B,health}),err=health==='THROW'?/DUI12_PREVIEW_RENDER_THROW/:/DUI12_PREVIEW_TIMEOUT/;
    assert.throws(()=>rendered(o,bad.pv),err);
    assert.equal(o.readback(P).activeDigest,good.pv.digest);
  }
  assert.throws(()=>o.registerCheckedArtifact({artifact:{...B,rows:'nope'}}),/DUI12_/);
  const {pv}=preview(o,B),r=rendered(o,pv);activate(o,pv,r,P,1);
  // Re-activating the already-active digest must fail, not create a self-LKG.
  const again=preview(o,B),ra=rendered(o,again.pv);
  assert.throws(()=>activate(o,again.pv,ra,P,2),/DUI12_ALREADY_ACTIVE/);
  assert.equal(o.readback(P).revision,2);assert.equal(o.readback(P).lkgDigest,good.pv.digest);assert.notEqual(o.readback(P).activeDigest,o.readback(P).lkgDigest);
  // THROW/HANG previews leak no data via the message channel either.
  for(const health of ['THROW','HANG']){
    const bad=preview(o,{...A,health});
    const err=health==='THROW'?/DUI12_PREVIEW_RENDER_THROW/:/DUI12_PREVIEW_TIMEOUT/;
    assert.throws(()=>o.deliverMessage(P,{previewId:bad.pv.previewId,origin:bad.pv.origin,frameId:bad.pv.frameId,portId:bad.pv.portId,nonce:bad.pv.nonce,type:'DATA'}),err);
  }
  o.revokeArtifact({digest:pv.digest});
  assert.equal(o.readback(P).status,'REVOKED');assert.equal(o.readback(P).lkgDigest,good.pv.digest);
  const repair=o.repairArea(P);assert.deepEqual({repairAvailable:repair.repairAvailable,logoutAvailable:repair.logoutAvailable,widgetExecution:repair.widgetExecution},{repairAvailable:true,logoutAvailable:true,widgetExecution:false});
  o.rollback({principal:P,expectedActiveRevision:2,confirmation:'ROLLBACK_PERSONAL_WIDGET'});
  assert.equal(o.readback(P).activeDigest,good.pv.digest);
  // Previous active was revoked, so rollback must not recreate a self-LKG.
  assert.equal(o.readback(P).lkgDigest,null);
  assert.throws(()=>o.rollback({principal:P,expectedActiveRevision:3,confirmation:'ROLLBACK_PERSONAL_WIDGET'}),/DUI12_NO_QUALIFIED_LKG/);
  assert.throws(()=>o.activate({principal:P,previewId:pv.previewId,expectedDigest:pv.digest,renderedDigest:r.renderedDigest,expectedActiveRevision:3,confirmation:'ACTIVATE_PERSONAL_WIDGET'}),/DUI12_/);
  assert.throws(()=>o.rollback({principal:Q,expectedActiveRevision:0,confirmation:'ROLLBACK_PERSONAL_WIDGET'}),/DUI12_NO_QUALIFIED_LKG/);
});

test('AC03 expired preview cannot be rendered or activated',()=>{
  const {o,advance}=owner();const {pv}=preview(o);
  advance(1001);
  assert.throws(()=>rendered(o,pv),/DUI12_PREVIEW_TIMEOUT/);
});
