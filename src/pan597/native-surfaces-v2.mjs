// PAN597 owns Surface/Delivery only. PAN548 owns the referenced task projection;
// SAME native SQLite connection/transaction, no task engine/model/audio grants.
import {createHash,randomBytes,timingSafeEqual}from'node:crypto';
import {createNativeBrowserPairHandshakeV1}from'./native-browser-pairing-v1.mjs';
import {isNativeWorkspaceContextSelectionV1,nativeWorkspaceContextSurfaceCredentialsV2}from'../pan548/native-context-selection.mjs';
import {nativeWorkspaceUiTaskOwnerConnectionV2,uiTaskClosedV2,uiTaskDigestV2}from'../pan548/native-ui-task-projection-v2.mjs';
import {isNativeSurfaceProjectionReaderV2}from'../pan546/native-surface-projection-v2.mjs';
import {canonicalJson}from'../../dist/packages/contracts/src/canonical-json.js';
const owned=new WeakMap(),hash=v=>createHash('sha256').update(v).digest('hex');
const noEffects={businessEffectProduced:false,personalViewPersistenceProduced:false,executionAuthorityGranted:false,modelAcceptance:false};
const integer=(v,min=0)=>{if(!Number.isSafeInteger(v)||v<min||v>Number.MAX_SAFE_INTEGER-128)throw Error('SURFACE_INTEGER_DENIED');return v;};
function sameSecret(a,b){return typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));}
function id(v,prefix){if(typeof v!=='string'||!new RegExp('^'+prefix+':[a-f0-9]{32}$').test(v))throw Error('SURFACE_ID_DENIED');return v;}
export function createNativeWorkspaceSurfacesV2(options){
 const {sessions,contextSelection,tasks,reader}=uiTaskClosedV2(options,['sessions','contextSelection','tasks','reader'],'SURFACE_OWNER_DENIED');
 if(!isNativeWorkspaceContextSelectionV1(contextSelection,sessions?.binding)||!isNativeSurfaceProjectionReaderV2(reader,sessions?.binding,contextSelection))throw Error('SURFACE_OWNER_DENIED');
 const surfaceCredentials=nativeWorkspaceContextSurfaceCredentialsV2(contextSelection,sessions.binding);
 const t=nativeWorkspaceUiTaskOwnerConnectionV2(tasks,sessions.binding),{db,transaction}=t;let closed=false;
 db.exec(`CREATE TABLE IF NOT EXISTS workspace_surfaces_v2(
  surface_id TEXT PRIMARY KEY, proof_digest TEXT NOT NULL, principal_digest TEXT NOT NULL,
  session_id TEXT NOT NULL, tab_id TEXT NOT NULL, connection_epoch INTEGER NOT NULL,
  boot_epoch INTEGER NOT NULL, local_generation INTEGER NOT NULL, pinned INTEGER NOT NULL CHECK(pinned IN(0,1)),dirty INTEGER NOT NULL CHECK(dirty IN(0,1)),
  context_epoch INTEGER NOT NULL, revision_digest TEXT NOT NULL, route_json TEXT, revoked INTEGER NOT NULL DEFAULT 0 CHECK(revoked IN(0,1))
 ) STRICT;
 CREATE TABLE IF NOT EXISTS workspace_surface_outbox_v2(
  command_id TEXT PRIMARY KEY REFERENCES workspace_ui_tasks_v2(command_id),source_id TEXT NOT NULL,target_id TEXT NOT NULL,
  status TEXT NOT NULL,boot_epoch INTEGER NOT NULL,original_command TEXT NOT NULL,projection_json TEXT,read_token TEXT,commit_token TEXT,result_json TEXT
 ) STRICT;
 CREATE TABLE IF NOT EXISTS workspace_work_sessions_v1(id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, command_id TEXT UNIQUE REFERENCES workspace_ui_tasks_v2(command_id)) STRICT;
 CREATE TABLE IF NOT EXISTS workspace_surface_events_v2(seq INTEGER PRIMARY KEY AUTOINCREMENT,surface_id TEXT NOT NULL,command_id TEXT NOT NULL,phase TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS workspace_surface_admission_gates_v2(argument_digest TEXT PRIMARY KEY,principal_digest TEXT NOT NULL,command_id TEXT NOT NULL,expires_at_ms INTEGER NOT NULL) STRICT;
 `);
 // Binding-key gate rows: keyed by every security-relevant field EXCEPT the
 // volatile commandId/expiresAtMs, so mutating only those two cannot evade
 // the gate. Legacy rows (gate_key NULL) predate binding keys.
 transaction(()=>{if(!db.prepare('PRAGMA table_info(workspace_surface_admission_gates_v2)').all().some(c=>c.name==='gate_key'))db.exec('ALTER TABLE workspace_surface_admission_gates_v2 ADD COLUMN gate_key TEXT');});
 // Add self-label metadata to this SAME native surface table; never another registry.
 transaction(()=>{if(!db.prepare('PRAGMA table_info(workspace_surfaces_v2)').all().some(c=>c.name==='display_label_v1'))db.exec("ALTER TABLE workspace_surfaces_v2 ADD COLUMN display_label_v1 TEXT NOT NULL DEFAULT ''");});
 // Restart never silently redelivers an old epoch or clears unresolved markers.
 transaction(()=>{db.prepare("UPDATE workspace_surface_outbox_v2 SET status='OUTCOME_UNCONFIRMED' WHERE boot_epoch<>? AND status NOT IN('RENDERED','REVOKED','DENIED','EXPIRED')").run(t.bootEpoch);db.prepare("UPDATE workspace_ui_tasks_v2 SET state='OUTCOME_UNCONFIRMED',revision=revision+1 WHERE command_id IN(SELECT command_id FROM workspace_surface_outbox_v2 WHERE status='OUTCOME_UNCONFIRMED') AND state='ACCEPTED'").run();});
 function authorization(headers){if(closed)throw Error('SURFACE_OWNER_CLOSED');const a=t.principal(headers),binding=contextSelection.surfaceBindingV2(headers);if(binding.subjectId!==a.p.subjectId||binding.role!==a.p.role)throw Error('SURFACE_SCOPE_DENIED');return {...a,binding};}
 function surfaceRow(v){return db.prepare('SELECT * FROM workspace_surfaces_v2 WHERE surface_id=?').get(id(v,'surface'));}
 function publicSurface(r){return {surfaceId:r.surface_id,connectionEpoch:r.connection_epoch,localGeneration:r.local_generation,pinned:!!r.pinned,dirty:!!r.dirty,contextEpoch:r.context_epoch,revisionDigest:r.revision_digest,context:r.route_json?JSON.parse(r.route_json):null,available:r.boot_epoch===t.bootEpoch&&!r.revoked};}
 function surfaceActor(headers,a){const r=surfaceRow(headers['x-pan597-surface']);if(!r||r.principal_digest!==a.digest||r.session_id!==a.binding.sessionId||r.tab_id!==a.binding.tabId||typeof headers['x-pan597-proof']!=='string'||!/^[a-f0-9]{64}$/.test(headers['x-pan597-proof'])||!sameSecret(r.proof_digest,hash(headers['x-pan597-proof'])))throw Error('SURFACE_PROOF_DENIED');if(r.revoked||r.boot_epoch!==t.bootEpoch)throw Error('SURFACE_RECONNECT_REQUIRED');return {...a,row:r};}
 function actor(headers){return surfaceActor(headers,authorization(headers));}
 function livePeer(headers,r){if(!r||r.revoked||r.boot_epoch!==t.bootEpoch)throw Error('SURFACE_STALE_DENIED');const a=authorization(headers);if(r.principal_digest!==a.digest||r.session_id!==a.binding.sessionId)throw Error('SURFACE_SCOPE_DENIED');const peer=contextSelection.surfacePeerBindingV2(headers,r.tab_id);if(peer.contextEpoch!==r.context_epoch)throw Error('SURFACE_CONTEXT_STALE_DENIED');if(peer.currentV2){const v=peer.currentV2,projection=reader.read(headers,{routeId:v.routeId,objectId:v.objectId,expectedRevision:v.dataRevision},peer);if(projection.projectionDigest!==v.projectionDigest)throw Error('SURFACE_VIEW_REVISION_STALE');}return peer;}
 // All fields guard()/reader.read() would validate against live state, i.e.
 // every field whose mutation could otherwise bypass a digest-keyed gate
 // while still passing those checks. commandId and expiresAtMs are the only
 // fields excluded: they are checked for exact custody below instead.
 function admissionGateKey(c){return uiTaskDigestV2({schemaVersion:c.schemaVersion,sourceSurfaceId:c.sourceSurfaceId,sourceConnectionEpoch:c.sourceConnectionEpoch,sourceContextEpoch:c.sourceContextEpoch,sourceRevisionDigest:c.sourceRevisionDigest,targetSurfaceId:c.targetSurfaceId,targetConnectionEpoch:c.targetConnectionEpoch,targetContextEpoch:c.targetContextEpoch,targetRevisionDigest:c.targetRevisionDigest,targetLocalGeneration:c.targetLocalGeneration,routeId:c.routeId,objectId:c.objectId,expectedRevision:c.expectedRevision});}
 function admissionGate(headers,c,bytes){
  const gates=db.prepare('SELECT * FROM workspace_surface_admission_gates_v2 WHERE gate_key=?').all(admissionGateKey(c));
  if(!gates.length)return; // No resolve issued a candidate for this binding: pre-existing direct PAN597 entry, unchanged.
  const digest=t.principal(headers).digest;
  if(gates.some(g=>g.principal_digest!==digest))throw Error('SURFACE_ADMISSION_GATE_DENIED');
  // Resolve-issued bytes (and any command reusing their binding) may enter
  // only through PAN548 begin(): an ACCEPTED invocation row whose stored
  // candidate.argumentBytes is EXACTLY the incoming bytes. Resolve/admit
  // alone, a forged row, a different principal, or a mutated commandId /
  // expiresAtMs do not open the gate, because the mutated bytes never match
  // the stored candidate bytes.
  for(const gate of gates){
   try{
    const row=t.readRow('invocation:'+gate.command_id.slice('display:'.length));
    if(row&&row.state==='ACCEPTED'&&row.principal_digest===digest&&JSON.parse(row.original_command)?.candidate?.argumentBytes===bytes)return;
   }catch{ /* fall through to denial */ }
  }
  throw Error('SURFACE_ADMISSION_GATE_DENIED');
 }
 function event(surfaceId,commandId,phase){db.prepare('INSERT INTO workspace_surface_events_v2(surface_id,command_id,phase)VALUES(?,?,?)').run(surfaceId,commandId,phase);const head=db.prepare('SELECT coalesce(max(seq),0) n FROM workspace_surface_events_v2').get().n;db.prepare('DELETE FROM workspace_surface_events_v2 WHERE seq<=?').run(Math.max(0,head-128));}
 function delivery(idValue){return db.prepare('SELECT * FROM workspace_surface_outbox_v2 WHERE command_id=?').get(id(idValue,'display'));}
 function command(row){return JSON.parse(row.original_command);}
 function guard(headers,row,{committing=false}={}){
  const c=command(row),source=surfaceRow(row.source_id),target=surfaceRow(row.target_id),sourceBinding=livePeer(headers,source),targetBinding=livePeer(headers,target);if(uiTaskDigestV2(sourceBinding.revisions)!==c.sourceRevisionDigest||uiTaskDigestV2(targetBinding.revisions)!==(committing?target.revision_digest:c.targetRevisionDigest))throw Error('SURFACE_VIEW_REVISION_STALE');
  if(source.connection_epoch!==c.sourceConnectionEpoch||source.context_epoch!==c.sourceContextEpoch||target.connection_epoch!==c.targetConnectionEpoch||target.local_generation!==c.targetLocalGeneration||target.pinned||target.dirty||Date.now()>=c.expiresAtMs||row.boot_epoch!==t.bootEpoch)throw Error('SURFACE_COMMAND_STALE_DENIED');
  if(!committing&&target.context_epoch!==c.targetContextEpoch)throw Error('SURFACE_COMMAND_STALE_DENIED');
  return {c,source,target};
 }
 function result(headers,row){return {schemaVersion:'pansphaira.workspace-surface/delivery-readback/v2',commandId:row.command_id,status:row.status,originalCommand:command(row),requestDigest:t.readRow(row.command_id).request_digest,task:tasks.read(headers,row.command_id),render:row.result_json?JSON.parse(row.result_json):null,...noEffects};}
 const readback=(headers,row)=>result(headers,row);
 function missingDelivery(headers,commandId){const original=tasks.original(headers,commandId);transaction(()=>{t.principal(headers);db.prepare("UPDATE workspace_ui_tasks_v2 SET state='OUTCOME_UNCONFIRMED',revision=revision+1 WHERE command_id=? AND state='ACCEPTED'").run(commandId);});return {schemaVersion:'pansphaira.workspace-surface/delivery-readback/v2',commandId,status:'OUTCOME_UNCONFIRMED',originalCommand:original.command,requestDigest:original.requestDigest,task:tasks.read(headers,commandId),render:null,...noEffects};}
 const browserPairs=createNativeBrowserPairHandshakeV1({db,transaction,bootEpoch:t.bootEpoch,actor,livePeer,reader,binding:sessions.binding});
  // Session ID selects work, never a peer, login or authority. One local read per ID.
  function work(headers,value,expected,named=false){
   const op=value&&Object.getOwnPropertyDescriptor(value,'op')?.value,keys=op==='create'?['op','name']:op==='list'?['op']:['op','id'];
   const c=uiTaskClosedV2(value,['schemaVersion',...keys,...(named?['name','selection']:[])]);if(op!==expected)throw Error('SURFACE_WORK_OPERATION_DENIED');
   if(op==='create'&&(typeof c.name!=='string'||!c.name.trim()||c.name.length>48||/[\p{C}\p{Zl}\p{Zp}]/u.test(c.name)))throw Error('SURFACE_WORK_NAME_DENIED');
   return transaction(()=>{
    const a=actor(headers),list=()=>db.prepare('SELECT id,name FROM workspace_work_sessions_v1 WHERE owner=? ORDER BY rowid').all(a.digest);
    if(op==='list')return {sessions:list()};
    if(op==='create'){
     if(list().length>=32)throw Error('SURFACE_WORK_CAPACITY_DENIED');
     const key='work:'+randomBytes(16).toString('hex');db.prepare('INSERT INTO workspace_work_sessions_v1 VALUES(?,?,?,NULL)').run(key,a.digest,c.name.trim());return {id:key,sessions:list()};
    }
    const row=db.prepare('SELECT * FROM workspace_work_sessions_v1 WHERE id=? AND owner=?').get(id(c.id,'work'),a.digest);if(!row)throw Error('SURFACE_WORK_SCOPE_DENIED');
    if(named){
     if(c.name!==row.name||!['UNIQUE','EXPLICIT_ID'].includes(c.selection))throw Error('SURFACE_WORK_NAME_DENIED');
     if(c.selection==='UNIQUE'&&list().filter(s=>s.name===row.name).length!==1)throw Error('SURFACE_WORK_AMBIGUOUS');
    }
    let commandId=row.command_id;
    if(op==='run'){
     if(commandId||db.prepare('SELECT count(*) n FROM workspace_ui_tasks_v2').get().n>=128)throw Error('SURFACE_WORK_START_DENIED');
     const source={routeId:'pan.setup.monitor.v2',objectId:'pan.setup.monitor',expectedRevision:a.binding.revisions.hostRevision};
     const observed=reader.read(headers,source,a.binding);actor(headers);
     commandId='workread:'+randomBytes(16).toString('hex');const command={kind:'READ_SETUP_STATUS_ONCE',commandId,workSessionId:row.id,source};
     const result={dataRevision:observed.dataRevision,resultRevision:observed.resultRevision,stages:observed.data.stages.map(({label,status})=>({label,status}))};
     db.prepare("INSERT INTO workspace_ui_tasks_v2 VALUES(?,?,?,?,'COMPLETED',1,?)").run(commandId,uiTaskDigestV2(command),canonicalJson(command),a.digest,canonicalJson(result));
     db.prepare('UPDATE workspace_work_sessions_v1 SET command_id=? WHERE id=? AND owner=?').run(commandId,row.id,a.digest);
    }
    const original=commandId?tasks.original(headers,commandId):null;if(original&&original.command.workSessionId!==row.id)throw Error('SURFACE_WORK_BINDING_DENIED');
    return {id:row.id,name:row.name,task:original?.readback??null};
   });
  }
 const workInput=v=>v&&Object.getOwnPropertyDescriptor(v,'schemaVersion')?.value==='pansphaira.work-session/v1';
 const owner=Object.freeze({
  // Separate closed labels/v1 contract: self label is display metadata, never a route/proof/role.
  labelsV1(headers,value){
   const operation=value&&typeof value==='object'?Object.getOwnPropertyDescriptor(value,'operation')?.value:undefined;const c=uiTaskClosedV2(value,operation==='set'?['schemaVersion','operation','label']:['schemaVersion','operation'],'SURFACE_LABEL_SCHEMA_DENIED');
   if(c.schemaVersion!=='pansphaira.workspace-surface/labels-command/v1'||!['list','set'].includes(c.operation))throw Error('SURFACE_LABEL_SCHEMA_DENIED');
   if(c.operation==='set'&&(typeof c.label!=='string'||c.label.length>40||/[\u0000-\u001f\u007f-\u009f\u061c\u200e-\u200f\u2028-\u202e\u2066-\u2069]/.test(c.label)||c.label.length>0&&c.label.trim().length===0))throw Error('SURFACE_LABEL_DENIED');
   const a=actor(headers);
   // Self-label metadata must not depend on a concurrently changing business-view epoch.
   // actor() still fences native principal/session/tab/proof/revocation/current boot;
   // actual display guard()/livePeer() and every original command remain unchanged.
   if(c.operation==='set')transaction(()=>{const current=actor(headers);db.prepare('UPDATE workspace_surfaces_v2 SET display_label_v1=? WHERE surface_id=?').run(c.label,current.row.surface_id);});
   actor(headers);
   const rows=db.prepare('SELECT * FROM workspace_surfaces_v2 WHERE principal_digest=? AND session_id=? AND boot_epoch=? AND revoked=0 ORDER BY rowid').all(a.digest,a.binding.sessionId,t.bootEpoch);
   return {schemaVersion:'pansphaira.workspace-surface/labels-readback/v1',selfSurfaceId:a.row.surface_id,labels:rows.map(r=>({surfaceId:r.surface_id,connectionEpoch:r.connection_epoch,label:r.display_label_v1})),labelAuthorityGranted:false,...noEffects};
  },
  browserPairingV1(headers,value){return browserPairs.call(headers,value);},
  register(headers,value){
   const c=uiTaskClosedV2(value,['schemaVersion','previousSurfaceId','previousProof','localGeneration','pinned','dirty']);if(c.schemaVersion!=='pansphaira.workspace-surface/register/v2'||typeof c.pinned!=='boolean'||typeof c.dirty!=='boolean')throw Error('SURFACE_INPUT_DENIED');integer(c.localGeneration,1);const a=authorization(headers);let prior=null;
   if(c.previousSurfaceId!==null){prior=surfaceRow(c.previousSurfaceId);if(!prior||prior.principal_digest!==a.digest||prior.session_id!==a.binding.sessionId||typeof c.previousProof!=='string'||!sameSecret(prior.proof_digest,hash(c.previousProof)))throw Error('SURFACE_RECONNECT_DENIED');}
   else if(c.previousProof!==null)throw Error('SURFACE_INPUT_DENIED');
   const surfaceId=prior?.surface_id??'surface:'+randomBytes(16).toString('hex'),proof=randomBytes(32).toString('hex'),epoch=prior?integer(prior.connection_epoch,1)+1:1;
   transaction(()=>{authorization(headers);if(!prior&&db.prepare('SELECT count(*) n FROM workspace_surfaces_v2').get().n>=32)throw Error('SURFACE_CAPACITY_DENIED');db.prepare('INSERT INTO workspace_surfaces_v2(surface_id,proof_digest,principal_digest,session_id,tab_id,connection_epoch,boot_epoch,local_generation,pinned,dirty,context_epoch,revision_digest,route_json,revoked)VALUES(?,?,?,?,?,?,?,?,?,?,?,?,NULL,0) ON CONFLICT(surface_id)DO UPDATE SET proof_digest=excluded.proof_digest,tab_id=excluded.tab_id,connection_epoch=excluded.connection_epoch,boot_epoch=excluded.boot_epoch,local_generation=excluded.local_generation,pinned=excluded.pinned,dirty=excluded.dirty,context_epoch=excluded.context_epoch,revision_digest=excluded.revision_digest,route_json=NULL,revoked=0').run(surfaceId,hash(proof),a.digest,a.binding.sessionId,a.binding.tabId,epoch,t.bootEpoch,c.localGeneration,+c.pinned,+c.dirty,a.binding.contextEpoch,uiTaskDigestV2(a.binding.revisions));});
   return {schemaVersion:'pansphaira.workspace-surface/register-readback/v2',...publicSurface(surfaceRow(surfaceId)),surfaceProof:proof,binding:a.binding,...noEffects};
  },
  catalog(headers,value){uiTaskClosedV2(value,['schemaVersion']);if(value.schemaVersion!=='pansphaira.workspace-surface/catalog/v2')throw Error('SURFACE_INPUT_DENIED');const a=actor(headers);return {schemaVersion:'pansphaira.workspace-surface/catalog-readback/v2',binding:a.binding,routes:reader.catalog(headers,a.binding),...noEffects};},
  list(headers,value){if(workInput(value))return work(headers,value,'list');uiTaskClosedV2(value,['schemaVersion']);if(value.schemaVersion!=='pansphaira.workspace-surface/list/v2')throw Error('SURFACE_INPUT_DENIED');const a=actor(headers),rows=db.prepare('SELECT * FROM workspace_surfaces_v2 WHERE principal_digest=? AND session_id=?').all(a.digest,a.binding.sessionId);return {schemaVersion:'pansphaira.workspace-surface/list-readback/v2',surfaces:rows.map(publicSurface),...noEffects};},
  state(headers,value){if(workInput(value))return work(headers,value,'create');
   const c=uiTaskClosedV2(value,['schemaVersion','connectionEpoch','expectedGeneration','localGeneration','pinned','dirty']);if(c.schemaVersion!=='pansphaira.workspace-surface/state/v2'||typeof c.pinned!=='boolean'||typeof c.dirty!=='boolean')throw Error('SURFACE_INPUT_DENIED');integer(c.localGeneration,1);const a=actor(headers);if(c.connectionEpoch!==a.row.connection_epoch||c.expectedGeneration!==a.row.local_generation||c.localGeneration!==a.row.local_generation+1)throw Error('SURFACE_LOCAL_GENERATION_STALE');
   transaction(()=>{const fresh=actor(headers);if(fresh.row.local_generation!==c.expectedGeneration)throw Error('SURFACE_LOCAL_GENERATION_STALE');db.prepare('UPDATE workspace_surfaces_v2 SET local_generation=?,pinned=?,dirty=?,context_epoch=?,revision_digest=?,route_json=NULL WHERE surface_id=?').run(c.localGeneration,+c.pinned,+c.dirty,fresh.binding.contextEpoch,uiTaskDigestV2(fresh.binding.revisions),a.row.surface_id);});return {schemaVersion:'pansphaira.workspace-surface/state-readback/v2',...publicSurface(surfaceRow(a.row.surface_id)),...noEffects};
  },
  accept(headers,value){if(value&&Object.getOwnPropertyDescriptor(value,'schemaVersion')?.value==='pansphaira.work-session/named-run/v1')return work(headers,value,'run',true);if(workInput(value))return work(headers,value,'run');
   const keys=['schemaVersion','commandId','sourceSurfaceId','sourceConnectionEpoch','sourceContextEpoch','sourceRevisionDigest','targetSurfaceId','targetConnectionEpoch','targetContextEpoch','targetRevisionDigest','targetLocalGeneration','routeId','objectId','expectedRevision','expiresAtMs'];const c=uiTaskClosedV2(value,keys);if(c.schemaVersion!=='pansphaira.workspace-surface/display-command/v2')throw Error('SURFACE_INPUT_DENIED');id(c.commandId,'display');id(c.sourceSurfaceId,'surface');id(c.targetSurfaceId,'surface');for(const v of [c.sourceRevisionDigest,c.targetRevisionDigest])if(typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v))throw Error('SURFACE_REVISION_DIGEST_DENIED');for(const k of ['sourceConnectionEpoch','sourceContextEpoch','targetConnectionEpoch','targetContextEpoch','targetLocalGeneration','expectedRevision','expiresAtMs'])integer(c[k]);
   const a=actor(headers);if(c.sourceSurfaceId!==a.row.surface_id||c.sourceSurfaceId===c.targetSurfaceId)throw Error('SURFACE_TARGET_DENIED');const bytes=canonicalJson(c),digest=uiTaskDigestV2(c),prior=t.readRow(c.commandId);
   if(prior){if(prior.principal_digest!==a.digest||prior.request_digest!==digest||prior.original_command!==bytes)throw Error('SURFACE_COMMAND_ID_BYTES_CONFLICT');const row=delivery(c.commandId);return row?readback(headers,row):missingDelivery(headers,c.commandId);}
   admissionGate(headers,c,bytes);
   if(c.expiresAtMs<=Date.now()||c.expiresAtMs>Date.now()+60000)throw Error('SURFACE_COMMAND_DEADLINE_DENIED');const target=surfaceRow(c.targetSurfaceId);if(!target)throw Error('SURFACE_TARGET_UNKNOWN');const prototype={command_id:c.commandId,original_command:bytes,source_id:c.sourceSurfaceId,target_id:c.targetSurfaceId,boot_epoch:t.bootEpoch};guard(headers,prototype);reader.read(headers,{routeId:c.routeId,objectId:c.objectId,expectedRevision:c.expectedRevision},a.binding);
   transaction(()=>{actor(headers);admissionGate(headers,c,bytes);guard(headers,prototype);if(db.prepare('SELECT count(*) n FROM workspace_ui_tasks_v2').get().n>=128||db.prepare("SELECT count(*) n FROM workspace_surface_outbox_v2 WHERE target_id=? AND status IN('ACCEPTED','DELIVERED','DATA_LOADED')").get(c.targetSurfaceId).n>=8)throw Error('SURFACE_BACKPRESSURE_DENIED');db.prepare("INSERT INTO workspace_ui_tasks_v2 VALUES(?,?,?,?,'ACCEPTED',1,NULL)").run(c.commandId,digest,bytes,a.digest);t.contextJournal.accepted(headers,c.commandId);db.prepare("INSERT INTO workspace_surface_outbox_v2 VALUES(?,?,?,'ACCEPTED',?,?,NULL,NULL,NULL,NULL)").run(c.commandId,c.sourceSurfaceId,c.targetSurfaceId,t.bootEpoch,bytes);const proof=t.contextJournal.issueTargetProof(headers,c.commandId,'PAN597_DOCUMENT_ACCEPTED',{issuer:'PAN597_NATIVE_SURFACE_OWNER',surfaceId:c.targetSurfaceId,connectionEpoch:c.targetConnectionEpoch,localGeneration:c.targetLocalGeneration,objectId:c.objectId,dataRevision:c.expectedRevision,resultRevision:null,deliveryAccepted:true,clientReportedDomCommit:false,physicalPixelSightCertified:false});t.contextJournal.record(headers,c.commandId,'TARGET_ACCEPTED',proof.proofId);event(c.targetSurfaceId,c.commandId,'ACCEPTED');});return readback(headers,delivery(c.commandId));
  },
  events(headers,value){
   const c=uiTaskClosedV2(value,['schemaVersion','cursor']);if(c.schemaVersion!=='pansphaira.workspace-surface/events/v2')throw Error('SURFACE_INPUT_DENIED');integer(c.cursor);const a=actor(headers);livePeer(headers,a.row);const extent=db.prepare('SELECT coalesce(min(seq),0) low,coalesce(max(seq),0) head FROM workspace_surface_events_v2').get();if(c.cursor>extent.head)throw Error('SURFACE_CURSOR_FUTURE_DENIED');
   const resync=c.cursor>0&&extent.low>c.cursor+1,rows=db.prepare('SELECT * FROM workspace_surface_events_v2 WHERE surface_id=? AND seq>? ORDER BY seq LIMIT 16').all(a.row.surface_id,resync?0:c.cursor);const pending=db.prepare("SELECT * FROM workspace_surface_outbox_v2 WHERE target_id=? AND status IN('ACCEPTED','DELIVERED','DATA_LOADED') ORDER BY rowid LIMIT 8").all(a.row.surface_id);
   transaction(()=>{actor(headers);for(const row of pending){try{if(row.commit_token)throw Error('SURFACE_DOM_OUTCOME_UNCONFIRMED');guard(headers,row);}catch(error){if(!['SURFACE_DOM_OUTCOME_UNCONFIRMED','SURFACE_COMMAND_STALE_DENIED','SURFACE_CONTEXT_STALE_DENIED','SURFACE_VIEW_REVISION_STALE','SURFACE_STALE_DENIED','CONTEXT_SURFACE_PEER_DENIED','CONTEXT_LEASE_EXPIRED','CONTEXT_REVISION_STALE','CONTEXT_NATIVE_VIEW_DENIED'].includes(error.message))throw error;db.prepare("UPDATE workspace_surface_outbox_v2 SET status='OUTCOME_UNCONFIRMED' WHERE command_id=? AND status<>'RENDERED'").run(row.command_id);db.prepare("UPDATE workspace_ui_tasks_v2 SET state='OUTCOME_UNCONFIRMED',revision=revision+1 WHERE command_id=? AND state='ACCEPTED'").run(row.command_id);continue;}if(row.status==='ACCEPTED'){db.prepare("UPDATE workspace_surface_outbox_v2 SET status='DELIVERED' WHERE command_id=? AND status='ACCEPTED'").run(row.command_id);event(a.row.surface_id,row.command_id,'DELIVERED');}}});
   return {schemaVersion:'pansphaira.workspace-surface/events-readback/v2',outcome:resync?'SNAPSHOT_RESYNC':'EVENT_BATCH',cursor:rows.at(-1)?.seq??extent.head,events:rows.map(r=>({sequence:r.seq,commandId:r.command_id,phase:r.phase})),pending:pending.map(r=>delivery(r.command_id)).filter(r=>['DELIVERED','DATA_LOADED'].includes(r.status)).map(r=>readback(headers,r)),budget:{maxEvents:16,maxPending:8,retainedEvents:128},...noEffects};
  },
  load(headers,value){
   const c=uiTaskClosedV2(value,['schemaVersion','commandId']);if(c.schemaVersion!=='pansphaira.workspace-surface/load/v2')throw Error('SURFACE_INPUT_DENIED');const a=actor(headers),row=delivery(c.commandId);if(!row||row.target_id!==a.row.surface_id||!['DELIVERED','DATA_LOADED'].includes(row.status))throw Error('SURFACE_DELIVERY_DENIED');const g=guard(headers,row),projection=reader.read(headers,{routeId:g.c.routeId,objectId:g.c.objectId,expectedRevision:g.c.expectedRevision},a.binding);guard(headers,row);
   const readToken=row.read_token??randomBytes(32).toString('hex');transaction(()=>{actor(headers);guard(headers,row);if(row.projection_json&&row.projection_json!==canonicalJson(projection))throw Error('SURFACE_PROJECTION_DRIFT');db.prepare("UPDATE workspace_surface_outbox_v2 SET status='DATA_LOADED',projection_json=?,read_token=? WHERE command_id=?").run(canonicalJson(projection),readToken,c.commandId);event(a.row.surface_id,c.commandId,'DATA_LOADED');});return {schemaVersion:'pansphaira.workspace-surface/load-readback/v2',commandId:c.commandId,readToken,projection,surface:publicSurface(surfaceRow(a.row.surface_id)),...noEffects};
  },
  beforeCommit(headers,value){
   const c=uiTaskClosedV2(value,['schemaVersion','commandId','readToken','projectionDigest','localGeneration']);if(c.schemaVersion!=='pansphaira.workspace-surface/before-dom/v2')throw Error('SURFACE_INPUT_DENIED');const a=actor(headers),row=delivery(c.commandId);if(!row||row.target_id!==a.row.surface_id||row.status!=='DATA_LOADED'||row.commit_token||row.read_token!==c.readToken||a.row.local_generation!==c.localGeneration)throw Error('SURFACE_DOM_COMMIT_DENIED');const g=guard(headers,row),projection=reader.read(headers,{routeId:g.c.routeId,objectId:g.c.objectId,expectedRevision:g.c.expectedRevision},a.binding);if(projection.projectionDigest!==c.projectionDigest||canonicalJson(projection)!==row.projection_json)throw Error('SURFACE_PROJECTION_DRIFT');guard(headers,row);
   let activated;const commitToken=randomBytes(32).toString('hex');
   transaction(()=>{actor(headers);guard(headers,row);const fresh=delivery(c.commandId);if(fresh.status!=='DATA_LOADED'||fresh.commit_token||t.readRow(c.commandId).state!=='ACCEPTED')throw Error('SURFACE_DOM_COMMIT_DENIED');const check=reader.read(headers,{routeId:g.c.routeId,objectId:g.c.objectId,expectedRevision:g.c.expectedRevision},a.binding);if(canonicalJson(check)!==row.projection_json)throw Error('SURFACE_PROJECTION_DRIFT');guard(headers,row);activated=contextSelection.activateSurfaceContextV2(headers,{schemaVersion:'pansphaira.workspace-surface/view-context/v2',routeId:projection.routeId,objectId:projection.objectId,dataRevision:projection.dataRevision,projectionDigest:projection.projectionDigest});db.prepare('UPDATE workspace_surfaces_v2 SET context_epoch=?,revision_digest=?,route_json=? WHERE surface_id=?').run(activated.contextEpoch,uiTaskDigestV2(activated.revisions),canonicalJson(activated.currentV2),a.row.surface_id);db.prepare('UPDATE workspace_surface_outbox_v2 SET commit_token=? WHERE command_id=? AND commit_token IS NULL').run(commitToken,c.commandId);});return {schemaVersion:'pansphaira.workspace-surface/dom-permit/v2',commandId:c.commandId,commitToken,projectionDigest:c.projectionDigest,surface:publicSurface(surfaceRow(a.row.surface_id)),context:activated,physicalPixelSightCertified:false,...noEffects};
  },
  acknowledge(headers,value){
   const c=uiTaskClosedV2(value,['schemaVersion','commandId','commitToken','projectionDigest','localGeneration','contextEpoch','domCommitted']);if(c.schemaVersion!=='pansphaira.workspace-surface/render-ack/v2'||c.domCommitted!==true)throw Error('SURFACE_RENDER_ACK_DENIED');const a=actor(headers),row=delivery(c.commandId);if(!row||row.target_id!==a.row.surface_id||row.commit_token!==c.commitToken)throw Error('SURFACE_RENDER_ACK_DENIED');if(row.status==='RENDERED'){const r=JSON.parse(row.result_json);if(c.projectionDigest!==r.projectionDigest||c.localGeneration!==r.localGeneration||c.contextEpoch!==r.contextEpoch)throw Error('SURFACE_RENDER_ACK_BYTES_CONFLICT');return readback(headers,row);}if(row.status!=='DATA_LOADED'||t.readRow(c.commandId).state!=='ACCEPTED')throw Error('SURFACE_RENDER_ACK_DENIED');const g=guard(headers,row,{committing:true}),projection=reader.read(headers,{routeId:g.c.routeId,objectId:g.c.objectId,expectedRevision:g.c.expectedRevision},a.binding);if(projection.projectionDigest!==c.projectionDigest||canonicalJson(projection)!==row.projection_json||a.row.local_generation!==c.localGeneration||a.row.context_epoch!==c.contextEpoch)throw Error('SURFACE_RENDER_ACK_DENIED');
   const render={schemaVersion:'pansphaira.workspace-surface/render-receipt/v2',surfaceId:a.row.surface_id,connectionEpoch:a.row.connection_epoch,localGeneration:a.row.local_generation,contextEpoch:a.row.context_epoch,routeId:projection.routeId,objectId:projection.objectId,dataRevision:projection.dataRevision,resultRevision:projection.resultRevision,projectionDigest:projection.projectionDigest,clientReportedDomCommit:true,nativeReadVerified:true,physicalPixelSightCertified:false};
   transaction(()=>{actor(headers);guard(headers,row,{committing:true});if(delivery(c.commandId).status!=='DATA_LOADED'||t.readRow(c.commandId).state!=='ACCEPTED')throw Error('SURFACE_RENDER_ACK_DENIED');db.prepare("UPDATE workspace_surface_outbox_v2 SET status='RENDERED',result_json=? WHERE command_id=?").run(canonicalJson(render),c.commandId);db.prepare("UPDATE workspace_ui_tasks_v2 SET state='COMPLETED',revision=revision+1,result_json=? WHERE command_id=? AND state='ACCEPTED'").run(canonicalJson(render),c.commandId);const proof=t.contextJournal.issueTargetProof(headers,c.commandId,'PAN597_DOCUMENT_RENDERED',{issuer:'PAN597_NATIVE_SURFACE_OWNER',...render});t.contextJournal.record(headers,c.commandId,'TARGET_RENDERED',proof.proofId);t.contextJournal.record(headers,c.commandId,'INTENT_COMPLETED',proof.proofId);event(a.row.surface_id,c.commandId,'RENDERED');});return readback(headers,delivery(c.commandId));
  },
  read(headers,value){if(workInput(value))return work(headers,value,'read');const c=uiTaskClosedV2(value,['schemaVersion','commandId']);if(c.schemaVersion!=='pansphaira.workspace-surface/read/v2')throw Error('SURFACE_INPUT_DENIED');actor(headers);tasks.read(headers,c.commandId);const row=delivery(c.commandId);if(!row)return missingDelivery(headers,c.commandId);return readback(headers,row);},
  revoke(headers,value){const c=uiTaskClosedV2(value,['schemaVersion']);if(c.schemaVersion!=='pansphaira.workspace-surface/revoke/v2')throw Error('SURFACE_INPUT_DENIED');const a=actor(headers);transaction(()=>{actor(headers);db.prepare('UPDATE workspace_surfaces_v2 SET revoked=1,local_generation=local_generation+1 WHERE surface_id=?').run(a.row.surface_id);db.prepare("UPDATE workspace_surface_outbox_v2 SET status='REVOKED' WHERE (target_id=? OR source_id=?) AND status<>'RENDERED'").run(a.row.surface_id,a.row.surface_id);db.prepare("UPDATE workspace_ui_tasks_v2 SET state='REVOKED',revision=revision+1 WHERE command_id IN(SELECT command_id FROM workspace_surface_outbox_v2 WHERE (target_id=? OR source_id=?) AND status='REVOKED') AND state<>'COMPLETED'").run(a.row.surface_id,a.row.surface_id);});return {schemaVersion:'pansphaira.workspace-surface/revoke-readback/v2',outcome:'REVOKED',...noEffects};},
  close(){if(closed)return;closed=true;browserPairs.close();owned.delete(owner); },
 });
 // Code-only same-owner snapshot/validation for PAN548 invocation admission.
 // This is not another surface registry or an HTTP capability/grant method.
 const invocation=Object.freeze({
  snapshot(headers){
   const a=actor(headers);livePeer(headers,a.row);
   if(a.row.pinned||a.row.dirty)throw Error('SURFACE_INVOCATION_SOURCE_FENCED');
   const targets=[];
   for(const r of db.prepare('SELECT * FROM workspace_surfaces_v2 WHERE principal_digest=? AND session_id=? AND surface_id<>?').all(a.digest,a.binding.sessionId,a.row.surface_id)){
    if(r.pinned||r.dirty||r.revoked||r.boot_epoch!==t.bootEpoch)continue;
    try{const binding=livePeer(headers,r);targets.push({surface:publicSurface(r),binding});}
    catch(error){if(!['SURFACE_STALE_DENIED','SURFACE_CONTEXT_STALE_DENIED','SURFACE_VIEW_REVISION_STALE','CONTEXT_SURFACE_PEER_DENIED','CONTEXT_LEASE_EXPIRED','CONTEXT_REVISION_STALE','CONTEXT_NATIVE_VIEW_DENIED'].includes(error.message))throw error;}
   }
   return {binding:a.binding,source:publicSurface(a.row),targets,catalog:reader.catalog(headers,a.binding)};
  },
  validateDisplay(headers,value){const a=actor(headers);if(value.sourceSurfaceId!==a.row.surface_id||value.sourceSurfaceId===value.targetSurfaceId)throw Error('SURFACE_TARGET_DENIED');guard(headers,{command_id:value.commandId,original_command:canonicalJson(value),source_id:value.sourceSurfaceId,target_id:value.targetSurfaceId,boot_epoch:t.bootEpoch});reader.read(headers,{routeId:value.routeId,objectId:value.objectId,expectedRevision:value.expectedRevision},a.binding);return true;},
  // Mark resolve-issued display bytes as admission-gated by their binding
  // (all fields except volatile commandId/expiresAtMs): surfaces.accept may
  // take any command reusing that binding only once PAN548 begin() holds
  // ACCEPTED invocation custody with byte-identical candidate bytes.
  gateDisplayCandidate(headers,argumentBytes){
   if(closed)throw Error('SURFACE_OWNER_CLOSED');
   if(typeof argumentBytes!=='string'||argumentBytes.length>131072)throw Error('SURFACE_GATE_INPUT_DENIED');
   const c=JSON.parse(argumentBytes);
   if(c?.schemaVersion!=='pansphaira.workspace-surface/display-command/v2'||canonicalJson(c)!==argumentBytes||typeof c.commandId!=='string'||!/^display:[a-f0-9]{32}$/.test(c.commandId)||!Number.isSafeInteger(c.expiresAtMs))throw Error('SURFACE_GATE_INPUT_DENIED');
   const a=actor(headers);
   db.prepare('DELETE FROM workspace_surface_admission_gates_v2 WHERE expires_at_ms<=?').run(Date.now());
   db.prepare(`INSERT INTO workspace_surface_admission_gates_v2(argument_digest,principal_digest,command_id,expires_at_ms,gate_key) VALUES(?,?,?,?,?) ON CONFLICT(argument_digest) DO UPDATE SET expires_at_ms=max(expires_at_ms,excluded.expires_at_ms),gate_key=excluded.gate_key`).run(uiTaskDigestV2(c),a.digest,c.commandId,c.expiresAtMs,admissionGateKey(c));
   return true;
  },
  readInvocationDisplayChild(headers,taskOwner,argumentBytes,argumentDigest){
   if(closed)throw Error('SURFACE_OWNER_CLOSED');
   if(taskOwner!==tasks||!db.isTransaction)throw Error('SURFACE_CHILD_BINDING_OWNER_DENIED');
   const principal=t.principal(headers),binding=surfaceCredentials(headers);
   if(binding.subjectId!==principal.p.subjectId||binding.role!==principal.p.role)throw Error('SURFACE_SCOPE_DENIED');
   const a=surfaceActor(headers,{...principal,binding}),c=JSON.parse(argumentBytes),denied='SURFACE_CHILD_BINDING_BYTES_DENIED';
   if(c?.schemaVersion!=='pansphaira.workspace-surface/display-command/v2'||canonicalJson(c)!==argumentBytes||uiTaskDigestV2(c)!==argumentDigest||c.sourceSurfaceId===c.targetSurfaceId)throw Error(denied);
   const source=a.row.surface_id===c.sourceSurfaceId&&a.row.connection_epoch===c.sourceConnectionEpoch;
   const target=a.row.surface_id===c.targetSurfaceId&&a.row.connection_epoch===c.targetConnectionEpoch;
   if(!source&&!target)throw Error('SURFACE_CHILD_BINDING_ROLE_DENIED');
   const d=delivery(c.commandId),child=t.readRow(c.commandId);
   if(!d||!child)throw Error('SURFACE_CHILD_BINDING_UNAVAILABLE');
   if(child.principal_digest!==a.digest||child.request_digest!==argumentDigest||child.original_command!==argumentBytes||
      d.original_command!==argumentBytes||d.source_id!==c.sourceSurfaceId||d.target_id!==c.targetSurfaceId||d.boot_epoch!==t.bootEpoch)throw Error(denied);

   let renderReceipt=null;
   if(d.status==='ACCEPTED'){
    if(child.state!=='ACCEPTED'||child.result_json!==null||d.result_json!==null||d.projection_json!==null||d.read_token!==null||d.commit_token!==null)throw Error(denied);
   }else if(d.status==='RENDERED'){
    const renderDenied='SURFACE_CHILD_BINDING_RENDER_DENIED';
    if(child.state!=='COMPLETED'||d.result_json===null||child.result_json!==d.result_json||d.projection_json===null||!d.read_token||!d.commit_token)throw Error(renderDenied);
    const projection=JSON.parse(d.projection_json),{projectionDigest,...unsigned}=projection;
    // The receipt binds this command's activation, not the target's live view.
    if(projection.schemaVersion!=='pansphaira.workspace-surface/projection/v2'||projection.kind!=='DOCUMENT'||
       projection.routeId!==c.routeId||projection.objectId!==c.objectId||projection.dataRevision!==c.expectedRevision||
       projectionDigest!==uiTaskDigestV2(unsigned)||projection.resultRevision!==uiTaskDigestV2(projection.data))throw Error(renderDenied);
    renderReceipt={schemaVersion:'pansphaira.workspace-surface/render-receipt/v2',surfaceId:c.targetSurfaceId,connectionEpoch:c.targetConnectionEpoch,
     localGeneration:c.targetLocalGeneration,contextEpoch:integer(c.targetContextEpoch+1,1),routeId:c.routeId,objectId:c.objectId,
     dataRevision:c.expectedRevision,resultRevision:projection.resultRevision,projectionDigest,clientReportedDomCommit:true,nativeReadVerified:true,physicalPixelSightCertified:false};
    if(d.result_json!==canonicalJson(renderReceipt))throw Error(renderDenied);
   }else throw Error('SURFACE_CHILD_BINDING_UNAVAILABLE');
   return {childCommandId:child.command_id,childRequestDigest:child.request_digest,deliveryStatus:d.status,command:c,renderReceipt};
  },
 });
 owned.set(owner,{binding:sessions.binding,contextSelection,invocation,displayConnection:Object.freeze({db,transaction,bootEpoch:t.bootEpoch,pairs:browserPairs})});return owner;
}
export function nativeWorkspaceSurfaceDisplayConnectionV1(owner,binding){const entry=owned.get(owner);if(!entry||!isNativeWorkspaceSurfacesV2(owner,binding,entry.contextSelection))throw Error('DISPLAY_OWNER_DENIED');return entry.displayConnection;}
export function nativeWorkspaceSurfaceInvocationConnectionV1(owner,binding,contextSelection){if(!isNativeWorkspaceSurfacesV2(owner,binding,contextSelection))throw Error('SURFACE_INVOCATION_OWNER_DENIED');return owned.get(owner).invocation;}
export const isNativeWorkspaceSurfacesV2=(owner,binding,context)=>owned.has(owner)&&canonicalJson(owned.get(owner).binding)===canonicalJson(binding)&&owned.get(owner).contextSelection===context;
