// PAN590 / DUI-12: separate read-only preview, personal versioned digest
// activation and LKG rollback. Owner of Preview-Origin, activeDigest/CAS,
// readback and LKG only. It does not build (#589/#591), does not publish
// shared artifacts (#593) and never executes artifact code: checked
// artifacts are declarative data, rendered by a pure escaping renderer.
// No network, no cookies/secrets, no host-JS execution.
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,existsSync,mkdtempSync} from 'node:fs';
import {join,dirname} from 'node:path';

const fail=code=>{throw new Error(code);};
const sha=v=>createHash('sha256').update(typeof v==='string'?v:stable(v)).digest('hex');
function stable(v){
  if(v===null||typeof v!=='object')return JSON.stringify(v);
  if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
  return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
}
function frozen(v){if(v&&typeof v==='object'){for(const x of Object.values(v))frozen(x);Object.freeze(v);}return v;}
function exact(value,keys,code){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype)fail(code);
  const ds=Object.getOwnPropertyDescriptors(value);
  if(Reflect.ownKeys(ds).length!==keys.length||keys.some(k=>!Object.hasOwn(ds,k))||Object.values(ds).some(d=>!d.enumerable||!('value'in d)))fail(code);
}
const ID=/^[A-Za-z0-9._:-]{1,128}$/;
function principal(p,code='DUI12_PRINCIPAL_DENIED'){
  exact(p,['userId','tenantId'],code);
  if(typeof p.userId!=='string'||!ID.test(p.userId)||typeof p.tenantId!=='string'||!ID.test(p.tenantId))fail(code);
  return frozen({...p});
}
const FORBIDDEN=/^(script|handler|on\w+|url|href|src|fetch|cookie|token|secret|password|authorization)$/i;
function scanForbidden(v){
  if(!v||typeof v!=='object')return;
  for(const [k,val] of Object.entries(v)){if(FORBIDDEN.test(k))fail('DUI12_ARTIFACT_FORBIDDEN_FIELD');scanForbidden(val);}
}
function validateArtifact(a){
  exact(a,['schemaVersion','buildId','compatibility','title','rows','health'],'DUI12_ARTIFACT_DENIED');
  if(a.schemaVersion!=='pansphaira.dynamic-ui/checked-artifact/v1'||typeof a.buildId!=='string'||!ID.test(a.buildId)
    ||typeof a.compatibility!=='string'||!ID.test(a.compatibility)||typeof a.title!=='string'||a.title.length>200
    ||!Array.isArray(a.rows)||a.rows.length>20||!['OK','THROW','HANG'].includes(a.health))fail('DUI12_ARTIFACT_DENIED');
  for(const r of a.rows){
    exact(r,['label','value'],'DUI12_ARTIFACT_DENIED');
    if(typeof r.label!=='string'||r.label.length>100||typeof r.value!=='string'||r.value.length>200)fail('DUI12_ARTIFACT_DENIED');
  }
  scanForbidden(a);
  return frozen(structuredClone(a));
}
const escapeHtml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
function renderHtml(artifact){
  return '<!doctype html><html><head><meta charset="utf-8"><title>'+escapeHtml(artifact.title)+'</title></head>'
    +'<body><main><h1>'+escapeHtml(artifact.title)+'</h1><dl>'
    +artifact.rows.map(r=>'<dt>'+escapeHtml(r.label)+'</dt><dd>'+escapeHtml(r.value)+'</dd>').join('')
    +'</dl></main></body></html>';
}
const renderedDigestOf=a=>sha({digest:sha(a),title:a.title,rows:a.rows});

export function createPersonalWidgetActivationV1(options){
  exact(options,['storePath','now','previewTimeoutMs'],'DUI12_OWNER_DENIED');
  if(typeof options.storePath!=='string'||!options.storePath||typeof options.now!=='function'
    ||!Number.isInteger(options.previewTimeoutMs)||options.previewTimeoutMs<=0)fail('DUI12_OWNER_DENIED');
  const {storePath,now,previewTimeoutMs}=options;
  let closed=false;
  const checkOpen=()=>{if(closed)fail('DUI12_OWNER_CLOSED');};
  function emptyState(){return {schemaVersion:'pansphaira.dynamic-ui/personal-activation/v1',artifacts:{},revoked:[],principals:{}};}
  function load(){
    if(!existsSync(storePath))return emptyState();
    let s;try{s=JSON.parse(readFileSync(storePath,'utf8'));}catch{fail('DUI12_STORE_CORRUPT');}
    if(!s||s.schemaVersion!=='pansphaira.dynamic-ui/personal-activation/v1'||typeof s.artifacts!=='object'||typeof s.principals!=='object'||!Array.isArray(s.revoked))fail('DUI12_STORE_CORRUPT');
    return s;
  }
  function save(s){
    const tmp=join(dirname(storePath),'pan590-'+process.pid+'-'+randomBytes(8).toString('hex')+'.tmp');
    writeFileSync(tmp,JSON.stringify(s),'utf8');renameSync(tmp,storePath);
  }
  const key=p=>p.tenantId+'/'+p.userId;
  const current=(s,p)=>s.principals[key(p)]??{revision:0,activeDigest:null,lkgDigest:null,compatibility:null,history:[]};
  const previews=new Map(); // previewId -> internal record (never caller-supplied authority)
  const artifactHandles=new WeakMap(); // handle object -> digest

  function registerCheckedArtifact(input){
    checkOpen();exact(input,['artifact'],'DUI12_ARTIFACT_DENIED');
    const artifact=validateArtifact(input.artifact),digest=sha(artifact);
    const s=load();if(!s.artifacts[digest]){s.artifacts[digest]=artifact;save(s);}
    const handle=Object.freeze({digest,buildId:artifact.buildId,compatibility:artifact.compatibility});
    artifactHandles.set(handle,digest);return handle;
  }
  function createPreview(pInput,handle){
    checkOpen();const p=principal(pInput);const digest=artifactHandles.get(handle);
    if(!digest)fail('DUI12_ARTIFACT_HANDLE_DENIED');
    const s=load(),artifact=s.artifacts[digest];
    if(!artifact||s.revoked.includes(digest))fail('DUI12_ARTIFACT_UNAVAILABLE');
    const previewId='preview:'+randomBytes(24).toString('hex'),nonce=randomBytes(32).toString('hex'),
      frameId='frame:'+randomBytes(16).toString('hex'),portId='port:'+randomBytes(16).toString('hex');
    // Per-instance origin: unique host per preview (URL.origin differs, so
    // browser cookie/storage/frame isolation is real, not path-only).
    const record={previewId,p,digest,artifact,nonce,frameId,portId,origin:'https://preview-'+previewId.slice('preview:'.length)+'.pansphaira.invalid/',
      expiresAtMs:now()+previewTimeoutMs,portUsed:false,renderedDigest:null,html:null};
    previews.set(previewId,record);
    return frozen({schemaVersion:'pansphaira.dynamic-ui/preview/v1',previewId,origin:record.origin,frameId,portId,nonce,digest,
      compatibility:artifact.compatibility,expiresAtMs:record.expiresAtMs,readOnly:true,personalScope:true,sharedPublicationProduced:false});
  }
  function lookupPreview(pInput,previewId){
    checkOpen();const p=principal(pInput);
    if(typeof previewId!=='string'||!/^preview:[a-f0-9]{48}$/.test(previewId))fail('DUI12_PREVIEW_DENIED');
    const r=previews.get(previewId);
    if(!r||JSON.stringify(r.p)!==JSON.stringify(p))fail('DUI12_PREVIEW_BINDING_DENIED');
    if(now()>r.expiresAtMs)fail('DUI12_PREVIEW_TIMEOUT');
    return r;
  }
  function renderPreview(pInput,previewId){
    const r=lookupPreview(pInput,previewId);
    if(r.artifact.health==='THROW')fail('DUI12_PREVIEW_RENDER_THROW');
    if(r.artifact.health==='HANG')fail('DUI12_PREVIEW_TIMEOUT');
    r.html=renderHtml(r.artifact);r.renderedDigest=renderedDigestOf(r.artifact);
    return frozen({previewId:r.previewId,digest:r.digest,renderedDigest:r.renderedDigest,html:r.html,readOnly:true});
  }
  function deliverMessage(pInput,msg){
    exact(msg,['previewId','origin','frameId','portId','nonce','type'],'DUI12_MESSAGE_DENIED');
    const r=lookupPreview(pInput,msg.previewId);
    // Same health gate as renderPreview: unrenderable previews leak no data.
    if(r.artifact.health==='THROW')fail('DUI12_PREVIEW_RENDER_THROW');
    if(r.artifact.health==='HANG')fail('DUI12_PREVIEW_TIMEOUT');
    if(msg.type!=='DATA'||msg.origin!==r.origin||msg.frameId!==r.frameId||msg.portId!==r.portId||msg.nonce!==r.nonce)fail('DUI12_MESSAGE_SOURCE_DENIED');
    if(r.portUsed)fail('DUI12_PORT_CLOSED');
    r.portUsed=true;
    // Minimised, frozen snapshot only: title + rows. No cookies, storage, egress or host state.
    return frozen({title:r.artifact.title,rows:r.artifact.rows.map(x=>({...x}))});
  }
  function activate(input){
    checkOpen();exact(input,['principal','previewId','expectedDigest','renderedDigest','expectedActiveRevision','confirmation'],'DUI12_ACTIVATION_DENIED');
    const p=principal(input.principal);
    if(input.confirmation!=='ACTIVATE_PERSONAL_WIDGET')fail('DUI12_CONFIRMATION_DENIED');
    const r=lookupPreview(p,input.previewId);
    if(input.expectedDigest!==r.digest)fail('DUI12_DIGEST_MISMATCH');
    if(!r.renderedDigest||input.renderedDigest!==r.renderedDigest)fail('DUI12_RENDERED_DIGEST_MISMATCH');
    const s=load();
    if(s.revoked.includes(r.digest))fail('DUI12_ARTIFACT_REVOKED');
    const c=current(s,p);
    if(input.expectedActiveRevision!==c.revision)fail('DUI12_STALE_ACTIVATION');
    if(r.digest===c.activeDigest)fail('DUI12_ALREADY_ACTIVE'); // never overwrite LKG with the active digest (self-LKG)
    const qualified=d=>d&&s.artifacts[d]&&!s.revoked.includes(d);
    const next={...c,revision:c.revision+1,activeDigest:r.digest,lkgDigest:qualified(c.activeDigest)?c.activeDigest:(qualified(c.lkgDigest)?c.lkgDigest:null),compatibility:r.artifact.compatibility,
      history:[...c.history,{kind:'ACTIVATE',revision:c.revision+1,digest:r.digest,renderedDigest:r.renderedDigest,atMs:now()}]};
    s.principals[key(p)]=next;save(s);
    return frozen({schemaVersion:'pansphaira.dynamic-ui/activation-receipt/v1',outcome:'PERSONAL_WIDGET_ACTIVATED',scope:'PERSONAL',
      principal:p,digest:r.digest,renderedDigest:r.renderedDigest,revision:next.revision,expectedActiveRevision:input.expectedActiveRevision,
      lkgDigest:next.lkgDigest,sharedPublicationProduced:false,businessEffectProduced:false,independentReadbackRequired:true});
  }
  function readback(pInput){
    checkOpen();const p=principal(pInput),s=load(),c=current(s,p);
    return frozen({principal:p,revision:c.revision,activeDigest:c.activeDigest,lkgDigest:c.lkgDigest,compatibility:c.compatibility,
      status:c.activeDigest&&s.revoked.includes(c.activeDigest)?'REVOKED':c.activeDigest?'ACTIVE':'EMPTY',sharedPublicationProduced:false});
  }
  function confirmRendered(pInput,input){
    checkOpen();const p=principal(pInput);exact(input,['digest','renderedDigest'],'DUI12_READBACK_DENIED');
    const s=load(),c=current(s,p),artifact=s.artifacts[input.digest];
    if(!artifact||c.activeDigest!==input.digest||s.revoked.includes(input.digest))fail('DUI12_READBACK_DENIED');
    if(renderedDigestOf(artifact)!==input.renderedDigest)fail('DUI12_RENDERED_DIGEST_MISMATCH');
    return frozen({outcome:'RENDERED_DIGEST_CONFIRMED',principal:p,digest:input.digest,renderedDigest:input.renderedDigest,revision:c.revision});
  }
  function rollback(input){
    checkOpen();exact(input,['principal','expectedActiveRevision','confirmation'],'DUI12_ROLLBACK_DENIED');
    const p=principal(input.principal);
    if(input.confirmation!=='ROLLBACK_PERSONAL_WIDGET')fail('DUI12_CONFIRMATION_DENIED');
    const s=load(),c=current(s,p);
    if(input.expectedActiveRevision!==c.revision)fail('DUI12_STALE_ROLLBACK');
    if(!c.lkgDigest||c.lkgDigest===c.activeDigest||!s.artifacts[c.lkgDigest]||s.revoked.includes(c.lkgDigest))fail('DUI12_NO_QUALIFIED_LKG');
    if(s.artifacts[c.lkgDigest].compatibility!==c.compatibility)fail('DUI12_LKG_INCOMPATIBLE');
    const next={...c,revision:c.revision+1,activeDigest:c.lkgDigest,lkgDigest:c.activeDigest&&s.artifacts[c.activeDigest]&&!s.revoked.includes(c.activeDigest)?c.activeDigest:null,
      history:[...c.history,{kind:'ROLLBACK',revision:c.revision+1,digest:c.lkgDigest,atMs:now()}]};
    s.principals[key(p)]=next;save(s);
    return frozen({schemaVersion:'pansphaira.dynamic-ui/rollback-receipt/v1',outcome:'ROLLED_BACK_TO_LKG',scope:'PERSONAL',
      principal:p,digest:next.activeDigest,revision:next.revision,businessEffectsUndone:false,sharedPublicationProduced:false});
  }
  function revokeArtifact(input){
    checkOpen();exact(input,['digest'],'DUI12_REVOKE_DENIED');
    if(typeof input.digest!=='string'||!/^[a-f0-9]{64}$/.test(input.digest))fail('DUI12_REVOKE_DENIED');
    const s=load();if(!s.artifacts[input.digest])fail('DUI12_REVOKE_DENIED');
    if(!s.revoked.includes(input.digest)){s.revoked.push(input.digest);save(s);}
    return frozen({outcome:'ARTIFACT_REVOKED',digest:input.digest,activeDigestsPreservedForRepair:true});
  }
  function repairArea(pInput){
    checkOpen();const p=principal(pInput),s=load(),c=current(s,p);
    // Independent of widget rendering/execution: repair and logout stay usable.
    return frozen({principal:p,status:c.activeDigest&&s.revoked.includes(c.activeDigest)?'REVOKED':c.activeDigest?'ACTIVE':'EMPTY',
      activeDigest:c.activeDigest,lkgDigest:c.lkgDigest,revision:c.revision,repairAvailable:true,logoutAvailable:true,widgetExecution:false});
  }
  return Object.freeze({registerCheckedArtifact,createPreview,renderPreview,deliverMessage,activate,readback,confirmRendered,rollback,revokeArtifact,repairArea,
    close(){closed=true;previews.clear();}});
}
export function pan590ScratchStorePath(prefix='pan590-'){
  return join(mkdtempSync(join(process.env.TMPDIR||'/tmp',prefix)),'activation.json');
}
