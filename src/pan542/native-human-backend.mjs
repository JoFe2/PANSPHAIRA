// Bounded LOCAL_SYNTHETIC ERV human-decision attachment to the existing leading
// SQLite target. Privileged constructors are code-owner APIs, never HTTP routes.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {acquireLocalJournalOwner,readLocalJournalTaskIdentity,recordLocalJournalTaskIdentity,readLocalJournalControl} from '../../demo/runtime/local-journal-owner.mjs';
import {canonicalJson,digest,readMarker,openNative,transaction,guardsMatch,fail} from '../pan473/scope-profile.mjs';
import {readPan515TradeState} from '../pan515/trade-state.mjs';
import {readPan516ProcurementProjectionSnapshot} from '../procurement-434/bestellung-lifecycle.mjs';
import {evaluatePan516ProcurementLiabilitySnapshot} from '../procurement-434/bestellung-liability.mjs';
import {isProtectedSessionAdapterV1} from '../pan527/origin-session-adapter.mjs';

const invoiceIds=['AP-PAN516-MATCHED-01','AP-PAN516-PARTIAL-01'];
const roles=[{subjectId:'synthetic:erv-reviewer',nativeRole:'REVIEWER'},
  {subjectId:'synthetic:erv-approver',nativeRole:'APPROVER'},
  {subjectId:'synthetic:erv-reader',nativeRole:'READER'}];
const sourcePaths=['src/pan542/native-human-backend.mjs','src/pan527/origin-session-adapter.mjs',
  'src/pan472/draft-profile.mjs','src/pan473/scope-profile.mjs','src/pan515/trade-state.mjs',
  'src/procurement-434/bestellung-lifecycle.mjs','src/procurement-434/bestellung-liability.mjs',
  'dist/packages/contracts/src/incoming-invoice-erv.js','contracts/trade/pan516-invoice-cases-v1.json',
  'demo/runtime/local-journal-owner.mjs','src/pan542/source-compatibility-catalog-v1.json'];
const sourcePathsV2=[...sourcePaths,'src/pan542/source-compatibility-catalog-v2.json'];
const sourcePathsV3=[...sourcePathsV2,'src/pan542/source-compatibility-catalog-v3.json'];
const sourcePathsV4=[...sourcePathsV3,'src/pan542/source-compatibility-catalog-v4.json'];
const sourcePathsV5=[...sourcePathsV4,'src/pan542/source-compatibility-catalog-v5.json'];
const guards=['pan542_binding','pan542_events'].flatMap(table=>['UPDATE','DELETE'].map(action=>({
  name:`${table}_${action.toLowerCase()}_immutable`,
  sql:`CREATE TRIGGER ${table}_${action.toLowerCase()}_immutable BEFORE ${action} ON ${table} BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_HISTORY_IMMUTABLE_DENIED'); END`})));
function closed(value,keys,code){
  if(!value||typeof value!=='object'||Object.getPrototypeOf(value)!==Object.prototype)fail(code);
  const ds=Object.getOwnPropertyDescriptors(value);
  if(Reflect.ownKeys(ds).length!==keys.length||Reflect.ownKeys(ds).some(k=>typeof k!=='string'||!keys.includes(k))
    ||Object.values(ds).some(d=>!d.enumerable||!('value' in d)))fail(code);
}
function frozen(value){if(value&&typeof value==='object'){for(const v of Object.values(value))frozen(v);Object.freeze(value);}return value;}
const voicePttV6={path:'src/pan548/native-voice-ptt.mjs',sha256:'0701599d0569cb27a0c144ce80e3591fe01751cc6d5b80f091dec880e1069a91'};
const sourcePathsV6=[...sourcePathsV5,voicePttV6.path,'src/pan542/source-compatibility-catalog-v6.json'];
function sourceIdentity(){return sourcePathsV6.map(path=>({path,sha256:createHash('sha256').update(readFileSync(new URL('../../'+path,import.meta.url))).digest('hex')}));}
function sessionScope(binding){
  return {origin:binding.origin,audience:binding.audience,tenantId:binding.tenantId,instanceId:binding.instanceId,generation:binding.generation,identityDigest:binding.identityDigest};
}
function local(root,write,work){
  const lease=acquireLocalJournalOwner(join(root,'pan453-owned-v2'));let db;
  try{
    const trade=readPan515TradeState({root});db=openNative(root,'target',!write);
    if(write)return transaction(db,()=>work(db,trade.binding));
    db.exec('BEGIN');return work(db,trade.binding);
  }finally{db?.close();lease.release();}
}
function leading(db,tradeBinding,invoiceId){
  if(!invoiceIds.includes(invoiceId))fail('ERV_HUMAN_INVOICE_BINDING_DENIED');
  const state=readPan516ProcurementProjectionSnapshot({db,tradeBinding});
  const liability=evaluatePan516ProcurementLiabilitySnapshot({state,invoiceId,expectedConfirmationRevision:state.confirmations.at(-1)?.revision});
  return {nativeRevision:state.revision,nativeBindingDigest:digest(state.binding),basisDigest:liability.basisDigest,
    invoiceSource:liability.source.invoiceSource,confirmationDigest:liability.source.confirmationDigest,
    decisionOutcome:liability.decision.outcome,nativeStatus:liability.status};
}

// Source compatibility is a separate v1 owner operation, not an extension of
// decision/session rights or a rewrite of the original configuration. The
// closed code-owned catalog is deliberately updated separately from integrity
// refresh; callers cannot provide hashes, policies, grants or transition data.
const sourceCatalogPath='src/pan542/source-compatibility-catalog-v1.json';
const transitionId='PAN542_ORIGIN_SESSION_SURFACE_CORRECTIONS_V1';
const originalPrimary={commit:'177c267e67b000e0f16bebd406d77993dda7f8bf',tree:'1e0cce88ed57ed86b5d4938edb6eff8d54287295',releaseId:417452014};
const releasedBasePrimary={commit:'0505b9618561af464b77ff55af62a011b9b2f345',tree:'b831b408e29ae16a02ba33ecd893e2b2801875bd',releaseId:418681528};
const originalSourceDigest='8fe44dd665e0e9943b3393ef950c2b47a5315835feb600fec5f8133e4e2a3ffc';
const releasedBaseSourceDigest='c1a6cc586e73672a560847181177acc9280ec89b6bbb390b7378f6dcf2ccc44e';
const compatibilityTable='pan542_source_compatibility_v1';
const compatibilityDDL='CREATE TABLE pan542_source_compatibility_v1(id INTEGER PRIMARY KEY CHECK(id=1),record TEXT NOT NULL) STRICT';
const compatibilityGuards=[...['UPDATE','DELETE'].map(action=>({
  name:`${compatibilityTable}_${action.toLowerCase()}_immutable`,
  sql:`CREATE TRIGGER ${compatibilityTable}_${action.toLowerCase()}_immutable BEFORE ${action} ON ${compatibilityTable} BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_SOURCE_HISTORY_IMMUTABLE_DENIED'); END`})),{
  name:`${compatibilityTable}_insert_immutable`,
  sql:`CREATE TRIGGER ${compatibilityTable}_insert_immutable BEFORE INSERT ON ${compatibilityTable} WHEN EXISTS(SELECT 1 FROM ${compatibilityTable}) BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_SOURCE_HISTORY_IMMUTABLE_DENIED'); END`}];
function sourceCatalog(current){
  const bytes=readFileSync(new URL('../../'+sourceCatalogPath,import.meta.url));let catalog;
  try{catalog=JSON.parse(bytes);}catch{fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');}
  closed(catalog,['schemaVersion','transitionId','originalPrimary','releasedBasePrimary','originalSourceIdentity','releasedBaseSourceIdentity','targetFiles'],'ERV_HUMAN_SOURCE_CATALOG_DENIED');
  if(catalog.schemaVersion!=='pansphaira.erv-human/source-compatibility-catalog/v1'||catalog.transitionId!==transitionId
    ||canonicalJson(catalog.originalPrimary)!==canonicalJson(originalPrimary)||canonicalJson(catalog.releasedBasePrimary)!==canonicalJson(releasedBasePrimary)
    ||digest(catalog.originalSourceIdentity)!==originalSourceDigest||digest(catalog.releasedBaseSourceIdentity)!==releasedBaseSourceDigest
    ||!Array.isArray(catalog.targetFiles)||catalog.targetFiles.length!==sourcePaths.length-1)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  for(const [index,row]of catalog.targetFiles.entries()){
    closed(row,['path','sha256'],'ERV_HUMAN_SOURCE_CATALOG_DENIED');
    if(row.path!==sourcePaths[index]||typeof row.sha256!=='string'||!/^[a-f0-9]{64}$/.test(row.sha256))fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
    // Only this implementation and the already released adapter differ from
    // the original ten-file closure. No arbitrary dependency drift is admitted.
    if(row.path!=='src/pan542/native-human-backend.mjs'&&row.sha256!==catalog.releasedBaseSourceIdentity[index].sha256)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  }
  const catalogSHA256=createHash('sha256').update(bytes).digest('hex');
  if(canonicalJson(current)!==canonicalJson([...catalog.targetFiles,{path:sourceCatalogPath,sha256:catalogSHA256}]))fail('ERV_HUMAN_SOURCE_TARGET_DENIED');
  return {catalog,catalogSHA256};
}
function transitionCore(record,current){
  const {catalog,catalogSHA256}=sourceCatalog(current);
  if(canonicalJson(record.sourceIdentity)!==canonicalJson(catalog.originalSourceIdentity))fail('ERV_HUMAN_SOURCE_ORIGINAL_DENIED');
  return {schemaVersion:'pansphaira.erv-human/source-compatibility/v1',transitionId,
    originalPrimary,releasedBasePrimary,originalBindingDigest:record.bindingDigest,
    originalSourceIdentity:record.sourceIdentity,effectiveSourceIdentity:current,sourceCatalogSHA256:catalogSHA256,
    sessionBindingDigest:digest(record.sessionBinding),tradeBindingDigest:record.tradeBindingDigest,
    roleMappingDigest:digest({version:record.roleMappingVersion,roles:record.roles,invoiceIds:record.invoiceIds}),
    originalBindingAndHistoryUnchanged:true,sessionAndNativeRolesUnchanged:true,
    bookingAuthorityGranted:false,paymentOrderAuthorized:false,productiveDispatchAuthorized:false,executionAuthorityGranted:false};
}
function compatibilityState(db){
  const objects=db.prepare("SELECT type,name,sql FROM sqlite_master WHERE name=? OR name LIKE ? ORDER BY name").all(compatibilityTable,compatibilityTable+'_%');
  if(!objects.length)return false;
  const table=objects.find(o=>o.type==='table'&&o.name===compatibilityTable);
  if(!table||table.sql!==compatibilityDDL||objects.length!==compatibilityGuards.length+1||!guardsMatch(db,compatibilityGuards))fail('ERV_HUMAN_SOURCE_HISTORY_GUARDS_DENIED');
  return true;
}
function sourceCompatibility(db,record,current){
  if(!compatibilityState(db))fail('ERV_HUMAN_CONFIGURATION_BINDING_DENIED');
  const rows=db.prepare('SELECT id,record FROM pan542_source_compatibility_v1 ORDER BY id LIMIT 2').all();
  if(rows.length!==1||rows[0].id!==1)fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  let receipt;try{receipt=JSON.parse(rows[0].record);}catch{fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');}
  const core=transitionCore(record,current),expected={...core,transitionDigest:digest(core)};
  if(canonicalJson(receipt)!==canonicalJson(expected))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  return frozen(receipt);
}

// Explicit v2 source-owner successor. V1 catalog/receipt/guards remain historical
// facts. This is metadata in the existing native target, never another rights
// registry, HTTP route, source override, business migration or execution grant.
const sourceCatalogPathV2='src/pan542/source-compatibility-catalog-v2.json';
const transitionIdV2='PAN542_NATIVE_REVOKE_CLASSIFICATION_CORRECTION_V2';
const predecessorPrimaryV2={commit:'3a54908b377b749e0df229fc6212492acfa9ea15',tree:'44d113fd044590f055d273364d800ce4506ded9d',releaseId:420127236};
const predecessorSourceDigestV2='75ac3462868ba56fb2a4894159f81a524782624f6b1aa83ac52250fe73d3171c';
const predecessorCatalogSHA256V2='fc4eb5c75f5ba1612570b54f009d42131df3773301fd452de2e19dd395ea3cd7';
const revokeAdapterSHA256V2='b2118a7cea483fcd61f416e273c41d651739640f375aec38823c0fc89053c777';
const compatibilityTableV2='pan542_source_compatibility_v2';
const compatibilityDDLV2='CREATE TABLE pan542_source_compatibility_v2(id INTEGER PRIMARY KEY CHECK(id=1),record TEXT NOT NULL) STRICT';
const compatibilityGuardsV2=[...['UPDATE','DELETE'].map(action=>({
  name:`${compatibilityTableV2}_${action.toLowerCase()}_immutable`,
  sql:`CREATE TRIGGER ${compatibilityTableV2}_${action.toLowerCase()}_immutable BEFORE ${action} ON ${compatibilityTableV2} BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_SOURCE_HISTORY_IMMUTABLE_DENIED'); END`})),{
  name:`${compatibilityTableV2}_insert_immutable`,
  sql:`CREATE TRIGGER ${compatibilityTableV2}_insert_immutable BEFORE INSERT ON ${compatibilityTableV2} WHEN EXISTS(SELECT 1 FROM ${compatibilityTableV2}) BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_SOURCE_HISTORY_IMMUTABLE_DENIED'); END`}];
function sourceCatalogV2(current){
  const bytes=readFileSync(new URL('../../'+sourceCatalogPathV2,import.meta.url));let catalog;
  try{catalog=JSON.parse(bytes);}catch{fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');}
  closed(catalog,['schemaVersion','transitionId','predecessorTransitionId','predecessorPrimary','predecessorSourceCatalogSHA256','predecessorSourceIdentity','targetFiles'],'ERV_HUMAN_SOURCE_CATALOG_DENIED');
  if(catalog.schemaVersion!=='pansphaira.erv-human/source-compatibility-catalog/v2'||catalog.transitionId!==transitionIdV2
    ||catalog.predecessorTransitionId!==transitionId||canonicalJson(catalog.predecessorPrimary)!==canonicalJson(predecessorPrimaryV2)
    ||catalog.predecessorSourceCatalogSHA256!==predecessorCatalogSHA256V2||digest(catalog.predecessorSourceIdentity)!==predecessorSourceDigestV2
    ||!Array.isArray(catalog.targetFiles)||catalog.targetFiles.length!==sourcePaths.length)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  const predecessor=sourceCatalog(catalog.predecessorSourceIdentity);
  if(predecessor.catalogSHA256!==predecessorCatalogSHA256V2)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  for(const[index,row]of catalog.targetFiles.entries()){
    closed(row,['path','sha256'],'ERV_HUMAN_SOURCE_CATALOG_DENIED');
    if(row.path!==sourcePaths[index]||typeof row.sha256!=='string'||!/^[a-f0-9]{64}$/.test(row.sha256))fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
    if(row.path==='src/pan527/origin-session-adapter.mjs'){
      if(row.sha256!==revokeAdapterSHA256V2)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
    }else if(row.path!=='src/pan542/native-human-backend.mjs'&&row.sha256!==catalog.predecessorSourceIdentity[index].sha256)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  }
  const catalogSHA256=createHash('sha256').update(bytes).digest('hex');
  if(canonicalJson(current)!==canonicalJson([...catalog.targetFiles,{path:sourceCatalogPathV2,sha256:catalogSHA256}]))fail('ERV_HUMAN_SOURCE_TARGET_DENIED');
  return {catalog,catalogSHA256};
}
function compatibilityStateV2(db){
  const objects=db.prepare("SELECT type,name,sql FROM sqlite_master WHERE name=? OR name LIKE ? ORDER BY name").all(compatibilityTableV2,compatibilityTableV2+'_%');
  if(!objects.length)return false;
  const table=objects.find(o=>o.type==='table'&&o.name===compatibilityTableV2);
  if(!table||table.sql!==compatibilityDDLV2||objects.length!==compatibilityGuardsV2.length+1||!guardsMatch(db,compatibilityGuardsV2))fail('ERV_HUMAN_SOURCE_HISTORY_GUARDS_DENIED');
  return true;
}
function transitionCoreV2(db,record,current){
  const {catalog,catalogSHA256}=sourceCatalogV2(current);let predecessorTransitionDigest=null;
  if(canonicalJson(record.sourceIdentity)===canonicalJson(catalog.predecessorSourceIdentity)){
    if(compatibilityState(db))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  }else{
    // A genuine original177c binding needs its immutable, independently valid
    // V1 receipt. Never synthesize/adopt that predecessor or rewrite its basis.
    predecessorTransitionDigest=sourceCompatibility(db,record,catalog.predecessorSourceIdentity).transitionDigest;
  }
  return {schemaVersion:'pansphaira.erv-human/source-compatibility/v2',transitionId:transitionIdV2,
    predecessorPrimary:predecessorPrimaryV2,predecessorTransitionId:transitionId,predecessorTransitionDigest,
    originalBindingDigest:record.bindingDigest,originalSourceIdentity:record.sourceIdentity,
    predecessorSourceIdentity:catalog.predecessorSourceIdentity,effectiveSourceIdentity:current,
    sourceCatalogSHA256:catalogSHA256,predecessorSourceCatalogSHA256:predecessorCatalogSHA256V2,
    sessionBindingDigest:digest(record.sessionBinding),tradeBindingDigest:record.tradeBindingDigest,
    roleMappingDigest:digest({version:record.roleMappingVersion,roles:record.roles,invoiceIds:record.invoiceIds}),
    originalBindingAndHistoryUnchanged:true,predecessorReceiptUnchanged:true,sessionAndNativeRolesUnchanged:true,
    bookingAuthorityGranted:false,paymentOrderAuthorized:false,productiveDispatchAuthorized:false,executionAuthorityGranted:false};
}
function sourceCompatibilityV2(db,record,current){
  if(!compatibilityStateV2(db))fail('ERV_HUMAN_CONFIGURATION_BINDING_DENIED');
  const rows=db.prepare('SELECT id,record FROM pan542_source_compatibility_v2 ORDER BY id LIMIT 2').all();
  if(rows.length!==1||rows[0].id!==1)fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  let receipt;try{receipt=JSON.parse(rows[0].record);}catch{fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');}
  const core=transitionCoreV2(db,record,current),expected={...core,transitionDigest:digest(core)};
  if(canonicalJson(receipt)!==canonicalJson(expected))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  return frozen(receipt);
}
export function transitionNativeErvHumanSourceCompatibilityV2(options){
  closed(options,['root','owner','sessions'],'ERV_HUMAN_SOURCE_OWNER_OPTIONS_DENIED');
  if(options.owner!=='LOCAL_SYNTHETIC_OWNER')fail('ERV_HUMAN_SOURCE_LOCAL_OWNER_REQUIRED_DENIED');
  const {root,sessions}=options;
  if(!isProtectedSessionAdapterV1(sessions,sessions?.binding?.tenantId))fail('ERV_HUMAN_PROTECTED_SESSION_OWNER_REQUIRED_DENIED');
  return sourceTransitionLocal(root,(db,tradeBinding,releaseNamespaceFence)=>{
    const record=configuredBinding(db,tradeBinding),current=sourceIdentity();
    if(canonicalJson(record.sessionBinding)!==canonicalJson(sessionScope(sessions.binding)))fail('ERV_HUMAN_SESSION_BINDING_DENIED');
    for(const invoiceId of invoiceIds)history(db,record,invoiceId,root);
    if(canonicalJson(record.sourceIdentity)===canonicalJson(current)){
      sourceCatalogV2(current);
      if(compatibilityStateV2(db))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
      return frozen({schemaVersion:'pansphaira.erv-human/source-compatibility-noop/v2',outcome:'ALREADY_SOURCE_BOUND',originalBindingDigest:record.bindingDigest,executionAuthorityGranted:false});
    }
    const core=transitionCoreV2(db,record,current);
    if(compatibilityStateV2(db))return sourceCompatibilityV2(db,record,current);
    // Same fenced admission / SQLite writer-lock / crash-rollback boundary as V1.
    releaseNamespaceFence();db.exec(compatibilityDDLV2);for(const guard of compatibilityGuardsV2)db.exec(guard.sql);
    db.prepare('INSERT INTO pan542_source_compatibility_v2 VALUES(1,?)').run(canonicalJson({...core,transitionDigest:digest(core)}));
    return sourceCompatibilityV2(db,record,current);
  });
}

// Explicit v3 source-owner successor for the reviewed adapter route-glue delta.
// V1/V2 catalogs, receipts and guards remain historical facts bound to their own
// complete released source closures; nothing is re-hashed in place, auto-adopted
// or refreshed. Only the reviewed backend successor and the reviewed adapter may
// differ from the genuine released V2 predecessor closure; the new code-owned v3
// catalog is itself source-bound.
const sourceCatalogPathV3='src/pan542/source-compatibility-catalog-v3.json';
const transitionIdV3='PAN542_ROUTE_GLUE_ADAPTER_COMPATIBILITY_V3';
const predecessorPrimaryV3={commit:'79df9fda08411514426b2931c6f30b0aa3dc40a1',tree:'9bb0e5548be0158fba58a14a02afb180e467143a',releaseId:438045921};
// Mechanical bind slot: canonical digest of the v3 catalog's exact predecessor
// identity below. The invalid marker keeps every v3 operation fail-closed until
// the code owner binds the actual computed digest; no caller can supply it.
const predecessorSourceDigestV3='13febee7bf71922f38587a2a104d054be7e6cbecbb5ed12312f5260c3a3eada0';
const predecessorCatalogSHA256V3='455c3a941bd2b4eef351dc31403501b1e39692d9f62a4f5fcc8b0f4cd9268fb9';
const routeGlueAdapterSHA256V3='730aac6dccda3024b51d3261437d5aeeb107d0cd78cee7428f2f87e1df4584d5';
const compatibilityTableV3='pan542_source_compatibility_v3';
const compatibilityDDLV3='CREATE TABLE pan542_source_compatibility_v3(id INTEGER PRIMARY KEY CHECK(id=1),record TEXT NOT NULL) STRICT';
const compatibilityGuardsV3=[...['UPDATE','DELETE'].map(action=>({
  name:`${compatibilityTableV3}_${action.toLowerCase()}_immutable`,
  sql:`CREATE TRIGGER ${compatibilityTableV3}_${action.toLowerCase()}_immutable BEFORE ${action} ON ${compatibilityTableV3} BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_SOURCE_HISTORY_IMMUTABLE_DENIED'); END`})),{
  name:`${compatibilityTableV3}_insert_immutable`,
  sql:`CREATE TRIGGER ${compatibilityTableV3}_insert_immutable BEFORE INSERT ON ${compatibilityTableV3} WHEN EXISTS(SELECT 1 FROM ${compatibilityTableV3}) BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_SOURCE_HISTORY_IMMUTABLE_DENIED'); END`}];
function sourceCatalogV3(current){
  const bytes=readFileSync(new URL('../../'+sourceCatalogPathV3,import.meta.url));let catalog;
  try{catalog=JSON.parse(bytes);}catch{fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');}
  closed(catalog,['schemaVersion','transitionId','predecessorTransitionId','predecessorPrimary','predecessorSourceCatalogSHA256','predecessorSourceIdentity','targetFiles'],'ERV_HUMAN_SOURCE_CATALOG_DENIED');
  if(catalog.schemaVersion!=='pansphaira.erv-human/source-compatibility-catalog/v3'||catalog.transitionId!==transitionIdV3
    ||catalog.predecessorTransitionId!==transitionIdV2||canonicalJson(catalog.predecessorPrimary)!==canonicalJson(predecessorPrimaryV3)
    ||catalog.predecessorSourceCatalogSHA256!==predecessorCatalogSHA256V3||digest(catalog.predecessorSourceIdentity)!==predecessorSourceDigestV3
    ||!Array.isArray(catalog.targetFiles)||catalog.targetFiles.length!==sourcePathsV2.length)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  // The declared predecessor must be the genuine complete released V2 closure,
  // revalidated structurally through the unchanged V2 catalog loader and the
  // actual immutable v2 catalog bytes, not through a caller-supplied table.
  const predecessorRelease=sourceCatalogV2(catalog.predecessorSourceIdentity);
  if(predecessorRelease.catalogSHA256!==predecessorCatalogSHA256V3)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  for(const[index,row]of catalog.targetFiles.entries()){
    closed(row,['path','sha256'],'ERV_HUMAN_SOURCE_CATALOG_DENIED');
    if(row.path!==sourcePathsV2[index]||typeof row.sha256!=='string')fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
    if(row.path==='src/pan527/origin-session-adapter.mjs'){
      if(row.sha256!==routeGlueAdapterSHA256V3)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
    }else if(row.path!=='src/pan542/native-human-backend.mjs'){
      if(!/^[a-f0-9]{64}$/.test(row.sha256)||row.sha256!==catalog.predecessorSourceIdentity[index].sha256)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
    }else if(row.sha256!==predecessorSourceDigestV3&&!/^[a-f0-9]{64}$/.test(row.sha256))fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
    // The backend row alone may carry the mechanical bind marker; every other
    // row must already be an exact hex pin. The final closure check below then
    // rejects any drift between the bound pins and the actual measured bytes.
  }
  const catalogSHA256=createHash('sha256').update(bytes).digest('hex');
  if(canonicalJson(current)!==canonicalJson([...catalog.targetFiles,{path:sourceCatalogPathV3,sha256:catalogSHA256}]))fail('ERV_HUMAN_SOURCE_TARGET_DENIED');
  return {catalog,catalogSHA256};
}
function compatibilityStateV3(db){
  const objects=db.prepare("SELECT type,name,sql FROM sqlite_master WHERE name=? OR name LIKE ? ORDER BY name").all(compatibilityTableV3,compatibilityTableV3+'_%');
  if(!objects.length)return false;
  const table=objects.find(o=>o.type==='table'&&o.name===compatibilityTableV3);
  if(!table||table.sql!==compatibilityDDLV3||objects.length!==compatibilityGuardsV3.length+1||!guardsMatch(db,compatibilityGuardsV3))fail('ERV_HUMAN_SOURCE_HISTORY_GUARDS_DENIED');
  return true;
}
function transitionCoreV3(db,record,current){
  const {catalog,catalogSHA256}=sourceCatalogV3(current);let predecessorTransitionDigest=null;
  if(canonicalJson(record.sourceIdentity)===canonicalJson(catalog.predecessorSourceIdentity)){
    if(compatibilityStateV2(db))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  }else{
    // A genuine V2-predecessor-era binding needs its immutable, independently
    // valid V2 receipt. Never synthesize/adopt that predecessor or rewrite its
    // basis; the V2 chain check keeps validating the V1 receipt itself.
    predecessorTransitionDigest=sourceCompatibilityV2(db,record,catalog.predecessorSourceIdentity).transitionDigest;
  }
  return {schemaVersion:'pansphaira.erv-human/source-compatibility/v3',transitionId:transitionIdV3,
    predecessorPrimary:predecessorPrimaryV3,predecessorTransitionId:transitionIdV2,predecessorTransitionDigest,
    originalBindingDigest:record.bindingDigest,originalSourceIdentity:record.sourceIdentity,
    predecessorSourceIdentity:catalog.predecessorSourceIdentity,effectiveSourceIdentity:current,
    sourceCatalogSHA256:catalogSHA256,predecessorSourceCatalogSHA256:predecessorCatalogSHA256V3,
    sessionBindingDigest:digest(record.sessionBinding),tradeBindingDigest:record.tradeBindingDigest,
    roleMappingDigest:digest({version:record.roleMappingVersion,roles:record.roles,invoiceIds:record.invoiceIds}),
    originalBindingAndHistoryUnchanged:true,predecessorReceiptUnchanged:true,sessionAndNativeRolesUnchanged:true,
    bookingAuthorityGranted:false,paymentOrderAuthorized:false,productiveDispatchAuthorized:false,executionAuthorityGranted:false};
}
function sourceCompatibilityV3(db,record,current){
  if(!compatibilityStateV3(db))fail('ERV_HUMAN_CONFIGURATION_BINDING_DENIED');
  const rows=db.prepare('SELECT id,record FROM pan542_source_compatibility_v3 ORDER BY id LIMIT 2').all();
  if(rows.length!==1||rows[0].id!==1)fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  let receipt;try{receipt=JSON.parse(rows[0].record);}catch{fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');}
  const core=transitionCoreV3(db,record,current),expected={...core,transitionDigest:digest(core)};
  if(canonicalJson(receipt)!==canonicalJson(expected))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  return frozen(receipt);
}
export function transitionNativeErvHumanSourceCompatibilityV3(options){
  closed(options,['root','owner','sessions'],'ERV_HUMAN_SOURCE_OWNER_OPTIONS_DENIED');
  if(options.owner!=='LOCAL_SYNTHETIC_OWNER')fail('ERV_HUMAN_SOURCE_LOCAL_OWNER_REQUIRED_DENIED');
  const {root,sessions}=options;
  if(!isProtectedSessionAdapterV1(sessions,sessions?.binding?.tenantId))fail('ERV_HUMAN_PROTECTED_SESSION_OWNER_REQUIRED_DENIED');
  return sourceTransitionLocal(root,(db,tradeBinding,releaseNamespaceFence)=>{
    const record=configuredBinding(db,tradeBinding),current=sourceIdentity();
    if(canonicalJson(record.sessionBinding)!==canonicalJson(sessionScope(sessions.binding)))fail('ERV_HUMAN_SESSION_BINDING_DENIED');
    for(const invoiceId of invoiceIds)history(db,record,invoiceId,root);
    if(canonicalJson(record.sourceIdentity)===canonicalJson(current)){
      sourceCatalogV3(current);
      if(compatibilityStateV3(db))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
      return frozen({schemaVersion:'pansphaira.erv-human/source-compatibility-noop/v3',outcome:'ALREADY_SOURCE_BOUND',originalBindingDigest:record.bindingDigest,executionAuthorityGranted:false});
    }
    const core=transitionCoreV3(db,record,current);
    if(compatibilityStateV3(db))return sourceCompatibilityV3(db,record,current);
    // Same fenced admission / SQLite writer-lock / crash-rollback boundary as V1/V2.
    releaseNamespaceFence();db.exec(compatibilityDDLV3);for(const guard of compatibilityGuardsV3)db.exec(guard.sql);
    db.prepare('INSERT INTO pan542_source_compatibility_v3 VALUES(1,?)').run(canonicalJson({...core,transitionDigest:digest(core)}));
    return sourceCompatibilityV3(db,record,current);
  });
}

// Closed Git-only V3 → reviewed restricted-display source metadata successor.
const sourceCatalogPathV4='src/pan542/source-compatibility-catalog-v4.json';
const transitionIdV4='PAN542_RESTRICTED_DISPLAY_ADAPTER_COMPATIBILITY_V4';
const predecessorPrimaryV4={provenance:'GIT_ONLY_NOT_RELEASE',commit:'ba3447175ae767eb25d2592780fc0dbdc67345cd',tree:'3eb89615acb24857ab42208328016984fb40f7c3'};
const predecessorSourceDigestV4='cb80f3123f047dda6cdc069db1c20918d5fa7cdc05f3c32e9398457a53720a21';
const predecessorCatalogSHA256V4='399c3cc4f1dacd26781679a3704b2c4c5a757d3f5d13dd202a6117291a55bc8c';
const displayAdapterSHA256V4='7ac3d4cff8336f29a8050e7b957bddc45dbe9a1665fb1e67d5b3fcd2ebc66a6d';
const compatibilityTableV4='pan542_source_compatibility_v4';
const compatibilityDDLV4='CREATE TABLE pan542_source_compatibility_v4(id INTEGER PRIMARY KEY CHECK(id=1),record TEXT NOT NULL) STRICT';
const compatibilityGuardsV4=[...['UPDATE','DELETE'].map(action=>({
  name:`${compatibilityTableV4}_${action.toLowerCase()}_immutable`,
  sql:`CREATE TRIGGER ${compatibilityTableV4}_${action.toLowerCase()}_immutable BEFORE ${action} ON ${compatibilityTableV4} BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_SOURCE_HISTORY_IMMUTABLE_DENIED'); END`})),{
  name:`${compatibilityTableV4}_insert_immutable`,
  sql:`CREATE TRIGGER ${compatibilityTableV4}_insert_immutable BEFORE INSERT ON ${compatibilityTableV4} WHEN EXISTS(SELECT 1 FROM ${compatibilityTableV4}) BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_SOURCE_HISTORY_IMMUTABLE_DENIED'); END`}];
function sourceCatalogV4(current){
  const bytes=readFileSync(new URL('../../'+sourceCatalogPathV4,import.meta.url));let catalog;
  try{catalog=JSON.parse(bytes);}catch{fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');}
  closed(catalog,['schemaVersion','transitionId','predecessorTransitionId','predecessorPrimary','predecessorSourceCatalogSHA256','predecessorSourceIdentity','targetFiles'],'ERV_HUMAN_SOURCE_CATALOG_DENIED');
  if(catalog.schemaVersion!=='pansphaira.erv-human/source-compatibility-catalog/v4'||catalog.transitionId!==transitionIdV4
    ||catalog.predecessorTransitionId!==transitionIdV3||canonicalJson(catalog.predecessorPrimary)!==canonicalJson(predecessorPrimaryV4)
    ||catalog.predecessorSourceCatalogSHA256!==predecessorCatalogSHA256V4||digest(catalog.predecessorSourceIdentity)!==predecessorSourceDigestV4
    ||!Array.isArray(catalog.targetFiles)||catalog.targetFiles.length!==sourcePathsV3.length)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  const predecessorRelease=sourceCatalogV3(catalog.predecessorSourceIdentity);
  if(predecessorRelease.catalogSHA256!==predecessorCatalogSHA256V4)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  for(const[index,row]of catalog.targetFiles.entries()){
    closed(row,['path','sha256'],'ERV_HUMAN_SOURCE_CATALOG_DENIED');
    if(row.path!==sourcePathsV3[index]||typeof row.sha256!=='string'||!/^[a-f0-9]{64}$/.test(row.sha256))fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
    if(row.path==='src/pan527/origin-session-adapter.mjs'){
      if(row.sha256!==displayAdapterSHA256V4)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
    }else if(row.path!=='src/pan542/native-human-backend.mjs'){
      if(!/^[a-f0-9]{64}$/.test(row.sha256)||row.sha256!==catalog.predecessorSourceIdentity[index].sha256)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
    }
  }
  const catalogSHA256=createHash('sha256').update(bytes).digest('hex');
  if(canonicalJson(current)!==canonicalJson([...catalog.targetFiles,{path:sourceCatalogPathV4,sha256:catalogSHA256}]))fail('ERV_HUMAN_SOURCE_TARGET_DENIED');
  return {catalog,catalogSHA256};
}
function compatibilityStateV4(db){
  const objects=db.prepare("SELECT type,name,sql FROM sqlite_master WHERE name=? OR name LIKE ? ORDER BY name").all(compatibilityTableV4,compatibilityTableV4+'_%');
  if(!objects.length)return false;
  const table=objects.find(o=>o.type==='table'&&o.name===compatibilityTableV4);
  if(!table||table.sql!==compatibilityDDLV4||objects.length!==compatibilityGuardsV4.length+1||!guardsMatch(db,compatibilityGuardsV4))fail('ERV_HUMAN_SOURCE_HISTORY_GUARDS_DENIED');
  return true;
}
function transitionCoreV4(db,record,current){
  const {catalog,catalogSHA256}=sourceCatalogV4(current);let predecessorTransitionDigest=null;
  if(canonicalJson(record.sourceIdentity)===canonicalJson(catalog.predecessorSourceIdentity)){
    if(compatibilityStateV3(db))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  }else{
    predecessorTransitionDigest=sourceCompatibilityV3(db,record,catalog.predecessorSourceIdentity).transitionDigest;
  }
  return {schemaVersion:'pansphaira.erv-human/source-compatibility/v4',transitionId:transitionIdV4,
    predecessorPrimary:predecessorPrimaryV4,predecessorTransitionId:transitionIdV3,predecessorTransitionDigest,
    originalBindingDigest:record.bindingDigest,originalSourceIdentity:record.sourceIdentity,
    predecessorSourceIdentity:catalog.predecessorSourceIdentity,effectiveSourceIdentity:current,
    sourceCatalogSHA256:catalogSHA256,predecessorSourceCatalogSHA256:predecessorCatalogSHA256V4,
    sessionBindingDigest:digest(record.sessionBinding),tradeBindingDigest:record.tradeBindingDigest,
    roleMappingDigest:digest({version:record.roleMappingVersion,roles:record.roles,invoiceIds:record.invoiceIds}),
    originalBindingAndHistoryUnchanged:true,predecessorReceiptUnchanged:true,sessionAndNativeRolesUnchanged:true,
    bookingAuthorityGranted:false,paymentOrderAuthorized:false,productiveDispatchAuthorized:false,executionAuthorityGranted:false};
}
function sourceCompatibilityV4(db,record,current){
  if(!compatibilityStateV4(db))fail('ERV_HUMAN_CONFIGURATION_BINDING_DENIED');
  const rows=db.prepare('SELECT id,record FROM pan542_source_compatibility_v4 ORDER BY id LIMIT 2').all();
  if(rows.length!==1||rows[0].id!==1)fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  let receipt;try{receipt=JSON.parse(rows[0].record);}catch{fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');}
  const core=transitionCoreV4(db,record,current),expected={...core,transitionDigest:digest(core)};
  if(canonicalJson(receipt)!==canonicalJson(expected))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  return frozen(receipt);
}
export function transitionNativeErvHumanSourceCompatibilityV4(options){
  closed(options,['root','owner','sessions'],'ERV_HUMAN_SOURCE_OWNER_OPTIONS_DENIED');
  if(options.owner!=='LOCAL_SYNTHETIC_OWNER')fail('ERV_HUMAN_SOURCE_LOCAL_OWNER_REQUIRED_DENIED');
  const {root,sessions}=options;
  if(!isProtectedSessionAdapterV1(sessions,sessions?.binding?.tenantId))fail('ERV_HUMAN_PROTECTED_SESSION_OWNER_REQUIRED_DENIED');
  return sourceTransitionLocal(root,(db,tradeBinding,releaseNamespaceFence)=>{
    const record=configuredBinding(db,tradeBinding),current=sourceIdentity();
    sourceCatalogV4(current);
    if(canonicalJson(record.sessionBinding)!==canonicalJson(sessionScope(sessions.binding)))fail('ERV_HUMAN_SESSION_BINDING_DENIED');
    for(const invoiceId of invoiceIds)history(db,record,invoiceId,root);
    if(canonicalJson(record.sourceIdentity)===canonicalJson(current)){
      if(compatibilityStateV4(db))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
      return frozen({schemaVersion:'pansphaira.erv-human/source-compatibility-noop/v4',outcome:'ALREADY_SOURCE_BOUND',originalBindingDigest:record.bindingDigest,executionAuthorityGranted:false});
    }
    const core=transitionCoreV4(db,record,current);
    if(compatibilityStateV4(db))return sourceCompatibilityV4(db,record,current);
    releaseNamespaceFence();db.exec(compatibilityDDLV4);for(const guard of compatibilityGuardsV4)db.exec(guard.sql);
    db.prepare('INSERT INTO pan542_source_compatibility_v4 VALUES(1,?)').run(canonicalJson({...core,transitionDigest:digest(core)}));
    return sourceCompatibilityV4(db,record,current);
  });
}

// Closed Git-only V4 → reviewed H02 receiver witness source metadata successor.
const sourceCatalogPathV5='src/pan542/source-compatibility-catalog-v5.json';
const transitionIdV5='PAN542_H02_RECEIVER_WITNESS_COMPATIBILITY_V5';
const predecessorPrimaryV5={provenance:'GIT_ONLY_NOT_RELEASE',commit:'8e8f152decfeb0e865df2efc4e2041409bc42fbe',tree:'2a4068a4c83f595991845695b0d9c492315c0a4c'};
const predecessorSourceDigestV5='4a5a0cfc19d44301be9cefaf5dc1f9f3b5cb46af679d72b97904af5865879dd5';
const predecessorCatalogSHA256V5='0b96925c4824090777a55e11e492f38e37579f7b913a7674d591c2dc0750c9dc';
const witnessAdapterSHA256V5='0f2f27e6a1467813051e6f67a963be333fc1b0ba9a0d7b5afb7d2584738ca62f';
const compatibilityTableV5='pan542_source_compatibility_v5';
const compatibilityDDLV5='CREATE TABLE pan542_source_compatibility_v5(id INTEGER PRIMARY KEY CHECK(id=1),record TEXT NOT NULL) STRICT';
const compatibilityGuardsV5=[...['UPDATE','DELETE'].map(action=>({
  name:`${compatibilityTableV5}_${action.toLowerCase()}_immutable`,
  sql:`CREATE TRIGGER ${compatibilityTableV5}_${action.toLowerCase()}_immutable BEFORE ${action} ON ${compatibilityTableV5} BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_SOURCE_HISTORY_IMMUTABLE_DENIED'); END`})),{
  name:`${compatibilityTableV5}_insert_immutable`,
  sql:`CREATE TRIGGER ${compatibilityTableV5}_insert_immutable BEFORE INSERT ON ${compatibilityTableV5} WHEN EXISTS(SELECT 1 FROM ${compatibilityTableV5}) BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_SOURCE_HISTORY_IMMUTABLE_DENIED'); END`}];
function sourceCatalogV5(current){
  const bytes=readFileSync(new URL('../../'+sourceCatalogPathV5,import.meta.url));let catalog;
  try{catalog=JSON.parse(bytes);}catch{fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');}
  closed(catalog,['schemaVersion','transitionId','predecessorTransitionId','predecessorPrimary','predecessorSourceCatalogSHA256','predecessorSourceIdentity','targetFiles'],'ERV_HUMAN_SOURCE_CATALOG_DENIED');
  if(catalog.schemaVersion!=='pansphaira.erv-human/source-compatibility-catalog/v5'||catalog.transitionId!==transitionIdV5
    ||catalog.predecessorTransitionId!==transitionIdV4||canonicalJson(catalog.predecessorPrimary)!==canonicalJson(predecessorPrimaryV5)
    ||catalog.predecessorSourceCatalogSHA256!==predecessorCatalogSHA256V5||digest(catalog.predecessorSourceIdentity)!==predecessorSourceDigestV5
    ||!Array.isArray(catalog.targetFiles)||catalog.targetFiles.length!==sourcePathsV4.length)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  const predecessorRelease=sourceCatalogV4(catalog.predecessorSourceIdentity);
  if(predecessorRelease.catalogSHA256!==predecessorCatalogSHA256V5)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  // Regenerate the one canonical wire representation from the verified V4
  // closure. Only the backend's self pin comes from the declaration; it must
  // match the independently measured backend bytes in the final target check.
  const predecessorSourceIdentity=[...predecessorRelease.catalog.targetFiles,{path:sourceCatalogPathV4,sha256:predecessorCatalogSHA256V5}];
  const backendPin=catalog.targetFiles[0]?.sha256;
  if(typeof backendPin!=='string'||!/^[a-f0-9]{64}$/.test(backendPin))fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  const targetFiles=predecessorSourceIdentity.map(({path,sha256})=>({path,sha256:
    path==='src/pan527/origin-session-adapter.mjs'?witnessAdapterSHA256V5:
    path==='src/pan542/native-human-backend.mjs'?backendPin:sha256}));
  const expected={schemaVersion:'pansphaira.erv-human/source-compatibility-catalog/v5',transitionId:transitionIdV5,
    predecessorTransitionId:transitionIdV4,predecessorPrimary:predecessorPrimaryV5,predecessorSourceCatalogSHA256:predecessorCatalogSHA256V5,
    predecessorSourceIdentity,targetFiles};
  if(!bytes.equals(Buffer.from(JSON.stringify(expected,null,2)+'\n')))fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  const catalogSHA256=createHash('sha256').update(bytes).digest('hex');
  if(canonicalJson(current)!==canonicalJson([...catalog.targetFiles,{path:sourceCatalogPathV5,sha256:catalogSHA256}]))fail('ERV_HUMAN_SOURCE_TARGET_DENIED');
  return {catalog,catalogSHA256};
}
function compatibilityStateV5(db){
  const objects=db.prepare("SELECT type,name,sql FROM sqlite_master WHERE name=? OR name LIKE ? ORDER BY name").all(compatibilityTableV5,compatibilityTableV5+'_%');
  if(!objects.length)return false;
  const table=objects.find(o=>o.type==='table'&&o.name===compatibilityTableV5);
  if(!table||table.sql!==compatibilityDDLV5||objects.length!==compatibilityGuardsV5.length+1||!guardsMatch(db,compatibilityGuardsV5))fail('ERV_HUMAN_SOURCE_HISTORY_GUARDS_DENIED');
  return true;
}
function transitionCoreV5(db,record,current){
  const {catalog,catalogSHA256}=sourceCatalogV5(current);let predecessorTransitionDigest=null;
  if(canonicalJson(record.sourceIdentity)===canonicalJson(catalog.predecessorSourceIdentity)){
    if(compatibilityStateV4(db))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  }else{
    predecessorTransitionDigest=sourceCompatibilityV4(db,record,catalog.predecessorSourceIdentity).transitionDigest;
  }
  return {schemaVersion:'pansphaira.erv-human/source-compatibility/v5',transitionId:transitionIdV5,
    predecessorPrimary:predecessorPrimaryV5,predecessorTransitionId:transitionIdV4,predecessorTransitionDigest,
    originalBindingDigest:record.bindingDigest,originalSourceIdentity:record.sourceIdentity,
    predecessorSourceIdentity:catalog.predecessorSourceIdentity,effectiveSourceIdentity:current,
    sourceCatalogSHA256:catalogSHA256,predecessorSourceCatalogSHA256:predecessorCatalogSHA256V5,
    sessionBindingDigest:digest(record.sessionBinding),tradeBindingDigest:record.tradeBindingDigest,
    roleMappingDigest:digest({version:record.roleMappingVersion,roles:record.roles,invoiceIds:record.invoiceIds}),
    originalBindingAndHistoryUnchanged:true,predecessorReceiptUnchanged:true,sessionAndNativeRolesUnchanged:true,
    bookingAuthorityGranted:false,paymentOrderAuthorized:false,productiveDispatchAuthorized:false,executionAuthorityGranted:false};
}
function sourceCompatibilityV5(db,record,current){
  if(!compatibilityStateV5(db))fail('ERV_HUMAN_CONFIGURATION_BINDING_DENIED');
  const rows=db.prepare('SELECT id,record FROM pan542_source_compatibility_v5 ORDER BY id LIMIT 2').all();
  if(rows.length!==1||rows[0].id!==1)fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  let receipt;try{receipt=JSON.parse(rows[0].record);}catch{fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');}
  const core=transitionCoreV5(db,record,current),expected={...core,transitionDigest:digest(core)};
  if(canonicalJson(receipt)!==canonicalJson(expected))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  return frozen(receipt);
}
export function transitionNativeErvHumanSourceCompatibilityV5(options){
  closed(options,['root','owner','sessions'],'ERV_HUMAN_SOURCE_OWNER_OPTIONS_DENIED');
  if(options.owner!=='LOCAL_SYNTHETIC_OWNER')fail('ERV_HUMAN_SOURCE_LOCAL_OWNER_REQUIRED_DENIED');
  const {root,sessions}=options;
  if(!isProtectedSessionAdapterV1(sessions,sessions?.binding?.tenantId))fail('ERV_HUMAN_PROTECTED_SESSION_OWNER_REQUIRED_DENIED');
  return sourceTransitionLocal(root,(db,tradeBinding,releaseNamespaceFence)=>{
    const record=configuredBinding(db,tradeBinding),current=sourceIdentity();
    sourceCatalogV5(current);
    if(canonicalJson(record.sessionBinding)!==canonicalJson(sessionScope(sessions.binding)))fail('ERV_HUMAN_SESSION_BINDING_DENIED');
    for(const invoiceId of invoiceIds)history(db,record,invoiceId,root);
    if(canonicalJson(record.sourceIdentity)===canonicalJson(current)){
      if(compatibilityStateV5(db))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
      return frozen({schemaVersion:'pansphaira.erv-human/source-compatibility-noop/v5',outcome:'ALREADY_SOURCE_BOUND',originalBindingDigest:record.bindingDigest,executionAuthorityGranted:false});
    }
    const core=transitionCoreV5(db,record,current);
    if(compatibilityStateV5(db))return sourceCompatibilityV5(db,record,current);
    releaseNamespaceFence();db.exec(compatibilityDDLV5);for(const guard of compatibilityGuardsV5)db.exec(guard.sql);
    db.prepare('INSERT INTO pan542_source_compatibility_v5 VALUES(1,?)').run(canonicalJson({...core,transitionDigest:digest(core)}));
    return sourceCompatibilityV5(db,record,current);
  });
}

// Closed Git-only V5 → reviewed local-voice source metadata successor.
const sourceCatalogPathV6='src/pan542/source-compatibility-catalog-v6.json';
const transitionIdV6='PAN542_LOCAL_VOICE_ADAPTER_COMPATIBILITY_V6';
const predecessorPrimaryV6={provenance:'GIT_ONLY_NOT_RELEASE',commit:'33d1ff8afbbfa91565e1cb237c072277f343a55e',tree:'4476163deda562277737743b018cd8f9b4c098ea'};
const predecessorSourceDigestV6='c0af1896eca55ac8ab73212d1a16354f0becac5197f50a69a306c67af0dad206';
const predecessorCatalogSHA256V6='52e94361a215b194bcf329e87e20164bb08beb9df22af385b3afe3661245e29e';
const voiceAdapterSHA256V6='fbb99068775d9aec52e4ebf7cc13e8978ff48a69d69ee4598de1e116a394d6b7';
const compatibilityTableV6='pan542_source_compatibility_v6';
const compatibilityDDLV6='CREATE TABLE pan542_source_compatibility_v6(id INTEGER PRIMARY KEY CHECK(id=1),record TEXT NOT NULL) STRICT';
const compatibilityGuardsV6=[...['UPDATE','DELETE'].map(action=>({
  name:`${compatibilityTableV6}_${action.toLowerCase()}_immutable`,
  sql:`CREATE TRIGGER ${compatibilityTableV6}_${action.toLowerCase()}_immutable BEFORE ${action} ON ${compatibilityTableV6} BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_SOURCE_HISTORY_IMMUTABLE_DENIED'); END`})),{
  name:`${compatibilityTableV6}_insert_immutable`,
  sql:`CREATE TRIGGER ${compatibilityTableV6}_insert_immutable BEFORE INSERT ON ${compatibilityTableV6} WHEN EXISTS(SELECT 1 FROM ${compatibilityTableV6}) BEGIN SELECT RAISE(ABORT,'ERV_HUMAN_SOURCE_HISTORY_IMMUTABLE_DENIED'); END`}];
function sourceCatalogV6(current){
  const bytes=readFileSync(new URL('../../'+sourceCatalogPathV6,import.meta.url));let catalog;
  try{catalog=JSON.parse(bytes);}catch{fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');}
  closed(catalog,['schemaVersion','transitionId','predecessorTransitionId','predecessorPrimary','predecessorSourceCatalogSHA256','predecessorSourceIdentity','targetFiles'],'ERV_HUMAN_SOURCE_CATALOG_DENIED');
  if(catalog.schemaVersion!=='pansphaira.erv-human/source-compatibility-catalog/v6'||catalog.transitionId!==transitionIdV6
    ||catalog.predecessorTransitionId!==transitionIdV5||canonicalJson(catalog.predecessorPrimary)!==canonicalJson(predecessorPrimaryV6)
    ||catalog.predecessorSourceCatalogSHA256!==predecessorCatalogSHA256V6||digest(catalog.predecessorSourceIdentity)!==predecessorSourceDigestV6
    ||!Array.isArray(catalog.targetFiles)||catalog.targetFiles.length!==sourcePathsV6.length-1)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  const predecessorRelease=sourceCatalogV5(catalog.predecessorSourceIdentity);
  if(predecessorRelease.catalogSHA256!==predecessorCatalogSHA256V6)fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  // Regenerate the one canonical wire representation from the verified V5
  // closure. Only the backend's self pin comes from the declaration; it must
  // match the independently measured backend bytes in the final target check.
  const predecessorSourceIdentity=[...predecessorRelease.catalog.targetFiles,{path:sourceCatalogPathV5,sha256:predecessorCatalogSHA256V6}];
  const backendPin=catalog.targetFiles[0]?.sha256;
  if(typeof backendPin!=='string'||!/^[a-f0-9]{64}$/.test(backendPin))fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  const targetFiles=predecessorSourceIdentity.map(({path,sha256})=>({path,sha256:
    path==='src/pan527/origin-session-adapter.mjs'?voiceAdapterSHA256V6:
    path==='src/pan542/native-human-backend.mjs'?backendPin:sha256}));
  targetFiles.push(voicePttV6);
  const expected={schemaVersion:'pansphaira.erv-human/source-compatibility-catalog/v6',transitionId:transitionIdV6,
    predecessorTransitionId:transitionIdV5,predecessorPrimary:predecessorPrimaryV6,predecessorSourceCatalogSHA256:predecessorCatalogSHA256V6,
    predecessorSourceIdentity,targetFiles};
  if(!bytes.equals(Buffer.from(JSON.stringify(expected,null,2)+'\n')))fail('ERV_HUMAN_SOURCE_CATALOG_DENIED');
  const catalogSHA256=createHash('sha256').update(bytes).digest('hex');
  if(canonicalJson(current)!==canonicalJson([...catalog.targetFiles,{path:sourceCatalogPathV6,sha256:catalogSHA256}]))fail('ERV_HUMAN_SOURCE_TARGET_DENIED');
  return {catalog,catalogSHA256};
}
function compatibilityStateV6(db){
  const objects=db.prepare("SELECT type,name,sql FROM sqlite_master WHERE name=? OR name LIKE ? ORDER BY name").all(compatibilityTableV6,compatibilityTableV6+'_%');
  if(!objects.length)return false;
  const table=objects.find(o=>o.type==='table'&&o.name===compatibilityTableV6);
  if(!table||table.sql!==compatibilityDDLV6||objects.length!==compatibilityGuardsV6.length+1||!guardsMatch(db,compatibilityGuardsV6))fail('ERV_HUMAN_SOURCE_HISTORY_GUARDS_DENIED');
  return true;
}
function transitionCoreV6(db,record,current){
  const {catalog,catalogSHA256}=sourceCatalogV6(current);let predecessorTransitionDigest=null;
  if(canonicalJson(record.sourceIdentity)===canonicalJson(catalog.predecessorSourceIdentity)){
    if(compatibilityStateV5(db))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  }else{
    predecessorTransitionDigest=sourceCompatibilityV5(db,record,catalog.predecessorSourceIdentity).transitionDigest;
  }
  return {schemaVersion:'pansphaira.erv-human/source-compatibility/v6',transitionId:transitionIdV6,
    predecessorPrimary:predecessorPrimaryV6,predecessorTransitionId:transitionIdV5,predecessorTransitionDigest,
    originalBindingDigest:record.bindingDigest,originalSourceIdentity:record.sourceIdentity,
    predecessorSourceIdentity:catalog.predecessorSourceIdentity,effectiveSourceIdentity:current,
    sourceCatalogSHA256:catalogSHA256,predecessorSourceCatalogSHA256:predecessorCatalogSHA256V6,
    sessionBindingDigest:digest(record.sessionBinding),tradeBindingDigest:record.tradeBindingDigest,
    roleMappingDigest:digest({version:record.roleMappingVersion,roles:record.roles,invoiceIds:record.invoiceIds}),
    originalBindingAndHistoryUnchanged:true,predecessorReceiptUnchanged:true,sessionAndNativeRolesUnchanged:true,
    bookingAuthorityGranted:false,paymentOrderAuthorized:false,productiveDispatchAuthorized:false,executionAuthorityGranted:false};
}
function sourceCompatibilityV6(db,record,current){
  if(!compatibilityStateV6(db))fail('ERV_HUMAN_CONFIGURATION_BINDING_DENIED');
  const rows=db.prepare('SELECT id,record FROM pan542_source_compatibility_v6 ORDER BY id LIMIT 2').all();
  if(rows.length!==1||rows[0].id!==1)fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  let receipt;try{receipt=JSON.parse(rows[0].record);}catch{fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');}
  const core=transitionCoreV6(db,record,current),expected={...core,transitionDigest:digest(core)};
  if(canonicalJson(receipt)!==canonicalJson(expected))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
  return frozen(receipt);
}
export function transitionNativeErvHumanSourceCompatibilityV6(options){
  closed(options,['root','owner','sessions'],'ERV_HUMAN_SOURCE_OWNER_OPTIONS_DENIED');
  if(options.owner!=='LOCAL_SYNTHETIC_OWNER')fail('ERV_HUMAN_SOURCE_LOCAL_OWNER_REQUIRED_DENIED');
  const {root,sessions}=options;
  if(!isProtectedSessionAdapterV1(sessions,sessions?.binding?.tenantId))fail('ERV_HUMAN_PROTECTED_SESSION_OWNER_REQUIRED_DENIED');
  return sourceTransitionLocal(root,(db,tradeBinding,releaseNamespaceFence)=>{
    const record=configuredBinding(db,tradeBinding),current=sourceIdentity();
    sourceCatalogV6(current);
    if(canonicalJson(record.sessionBinding)!==canonicalJson(sessionScope(sessions.binding)))fail('ERV_HUMAN_SESSION_BINDING_DENIED');
    for(const invoiceId of invoiceIds)history(db,record,invoiceId,root);
    if(canonicalJson(record.sourceIdentity)===canonicalJson(current)){
      if(compatibilityStateV6(db))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
      return frozen({schemaVersion:'pansphaira.erv-human/source-compatibility-noop/v6',outcome:'ALREADY_SOURCE_BOUND',originalBindingDigest:record.bindingDigest,executionAuthorityGranted:false});
    }
    const core=transitionCoreV6(db,record,current);
    if(compatibilityStateV6(db))return sourceCompatibilityV6(db,record,current);
    releaseNamespaceFence();db.exec(compatibilityDDLV6);for(const guard of compatibilityGuardsV6)db.exec(guard.sql);
    db.prepare('INSERT INTO pan542_source_compatibility_v6 VALUES(1,?)').run(canonicalJson({...core,transitionDigest:digest(core)}));
    return sourceCompatibilityV6(db,record,current);
  });
}

function configuredBinding(db,tradeBinding){
  if(!guardsMatch(db,guards))fail('ERV_HUMAN_HISTORY_GUARDS_DENIED');
  const row=db.prepare('SELECT record FROM pan542_binding WHERE id=1').get();if(!row)fail('ERV_HUMAN_CONFIGURATION_REQUIRED_DENIED');
  const record=JSON.parse(row.record),{bindingDigest,...core}=record;
  if(bindingDigest!==digest(core)||core.schemaVersion!=='pansphaira.erv-human/native-configuration/v1'
    ||core.scenarioId!=='PAN542_COMMON_TRADE_NATIVE_ERV_V1'||core.scope!=='LOCAL_SYNTHETIC_BACKEND_ONLY'||core.executionAuthorityGranted!==false
    ||core.tradeBindingDigest!==digest(tradeBinding)||core.roleMappingVersion!==1||canonicalJson(core.roles)!==canonicalJson(roles)
    ||canonicalJson(core.invoiceIds)!==canonicalJson(invoiceIds))fail('ERV_HUMAN_CONFIGURATION_BINDING_DENIED');
  return record;
}
function binding(db,tradeBinding){
  const record=configuredBinding(db,tradeBinding),current=sourceIdentity();
  sourceCatalogV6(current);
  if(canonicalJson(record.sourceIdentity)!==canonicalJson(current))sourceCompatibilityV6(db,record,current);
  // V1 decision readbacks retain the ORIGINAL configuration/source/event basis.
  // Effective source provenance is returned by the separate versioned owner API.
  return record;
}
function sourceTransitionLocal(root,work){
  const lease=acquireLocalJournalOwner(join(root,'pan453-owned-v2'));let db,held=true;
  try{
    const trade=readPan515TradeState({root});db=openNative(root,'target',false);
    return transaction(db,()=>work(db,trade.binding,()=>{lease.release();held=false;}));
  }finally{db?.close();if(held)lease.release();}
}
export function transitionNativeErvHumanSourceCompatibilityV1(options){
  closed(options,['root','owner','sessions'],'ERV_HUMAN_SOURCE_OWNER_OPTIONS_DENIED');
  if(options.owner!=='LOCAL_SYNTHETIC_OWNER')fail('ERV_HUMAN_SOURCE_LOCAL_OWNER_REQUIRED_DENIED');
  const {root,sessions}=options;
  if(!isProtectedSessionAdapterV1(sessions,sessions?.binding?.tenantId))fail('ERV_HUMAN_PROTECTED_SESSION_OWNER_REQUIRED_DENIED');
  return sourceTransitionLocal(root,(db,tradeBinding,releaseNamespaceFence)=>{
    const record=configuredBinding(db,tradeBinding),current=sourceIdentity();
    if(canonicalJson(record.sessionBinding)!==canonicalJson(sessionScope(sessions.binding)))fail('ERV_HUMAN_SESSION_BINDING_DENIED');
    // Validate existing task-attached immutable event chains, but create no task,
    // decision, nonce, grant, role mapping, budget entry or dispatch ourselves.
    for(const invoiceId of invoiceIds)history(db,record,invoiceId,root);
    if(canonicalJson(record.sourceIdentity)===canonicalJson(current)){
      sourceCatalog(current);
      if(compatibilityState(db))fail('ERV_HUMAN_SOURCE_HISTORY_CONFLICT_DENIED');
      return frozen({schemaVersion:'pansphaira.erv-human/source-compatibility-noop/v1',outcome:'ALREADY_SOURCE_BOUND',originalBindingDigest:record.bindingDigest,executionAuthorityGranted:false});
    }
    const core=transitionCore(record,current);
    if(compatibilityState(db))return sourceCompatibility(db,record,current);
    // The native namespace fence was acquired and all history/admission was
    // checked while holding the SQLite writer transaction. Only source metadata
    // remains: release the namespace lease before DDL, keeping SQLite's writer
    // lock throughout. A crash here rolls back metadata without orphaning a
    // business-operation lease. This does NOT recover or remove an existing
    // fence; death earlier during fenced admission stays fail-closed as before.
    releaseNamespaceFence();
    db.exec(compatibilityDDL);for(const guard of compatibilityGuards)db.exec(guard.sql);
    db.prepare('INSERT INTO pan542_source_compatibility_v1 VALUES(1,?)').run(canonicalJson({...core,transitionDigest:digest(core)}));
    return sourceCompatibility(db,record,current);
  });
}
function mapped(record,principal){
  if(principal.tenantId!==record.sessionBinding.tenantId||principal.instanceId!==record.sessionBinding.instanceId
    ||principal.generation!==record.sessionBinding.generation)fail('ERV_HUMAN_PRINCIPAL_BINDING_DENIED');
  const role=record.roles.find(r=>r.subjectId===principal.subjectId);if(!role)fail('ERV_HUMAN_NATIVE_ROLE_REQUIRED_DENIED');
  return role.nativeRole;
}
function history(db,record,invoiceId,root){
  const taskIdentities=readLocalJournalTaskIdentity(join(root,'pan453-owned-v2')).identities;
  const rows=db.prepare('SELECT ordinal,effect_key,command,event FROM pan542_events ORDER BY ordinal LIMIT 129').all();
  if(rows.length>128)fail('ERV_HUMAN_HISTORY_BOUND_DENIED');let ordinal=0;const events=[];let previous=null;
  for(const row of rows){
    const c=JSON.parse(row.command),e=JSON.parse(row.event),{eventDigest,...core}=e;
    if(row.ordinal!==++ordinal||row.effect_key!==c.effectId||e.ordinal!==ordinal||e.bindingDigest!==record.bindingDigest
      ||e.previousEventDigest!==previous||e.commandDigest!==digest(c)||eventDigest!==digest(core)
      ||!e.taskBinding||canonicalJson(taskIdentities[e.taskBinding.taskIdentityDigest]??null)!==canonicalJson(e.taskBinding))fail('ERV_HUMAN_NATIVE_HISTORY_UNKNOWN_DENIED');
    previous=eventDigest;if(e.invoiceId===invoiceId)events.push(e);
  }
  return {events,ordinal,previous};
}
function projection(db,record,tradeBinding,principal,invoiceId,root){
  const nativeRole=mapped(record,principal),fact=leading(db,tradeBinding,invoiceId),journal=history(db,record,invoiceId,root),last=journal.events.at(-1);
  const state=!last?'REVIEW_REQUIRED':last.basisDigest===fact.basisDigest&&last.nativeRevision===fact.nativeRevision?last.state:'STALE_NATIVE_BASIS_REVIEW_REQUIRED';
  const core={schemaVersion:'pansphaira.erv-human/readback/v1',scenarioId:'PAN542_COMMON_TRADE_NATIVE_ERV_V1',
    invoiceId,...fact,bindingDigest:record.bindingDigest,sourceIdentity:record.sourceIdentity,sessionBinding:record.sessionBinding,
    roleMappingVersion:record.roleMappingVersion,nativeRole,subjectId:principal.subjectId,
    proposalRevision:journal.events.length,state,lastEventDigest:last?.eventDigest??null,
    leadingStore:'PAN472_TARGET_SQLITE',persisted:true,bookingAuthorityGranted:false,paymentOrderAuthorized:false,
    productiveDispatchAuthorized:false,executionAuthorityGranted:false};
  const {nativeRole:_role,subjectId:_subject,...proposal}=core;
  return frozen({...core,proposalDigest:digest(proposal)});
}
export function initializeNativeErvHumanBackendV1(options){
  closed(options,['root','owner','sessionBinding'],'ERV_HUMAN_INITIALIZER_DENIED');
  if(options.owner!=='LOCAL_SYNTHETIC_OWNER')fail('ERV_HUMAN_LOCAL_OWNER_REQUIRED_DENIED');
  const scope=sessionScope(options.sessionBinding);
  if(typeof scope.tenantId!=='string'||!/^tenant-[a-z0-9-]{1,48}$/.test(scope.tenantId)||typeof scope.instanceId!=='string'
    ||!Number.isSafeInteger(scope.generation)||scope.generation<1||typeof scope.identityDigest!=='string'||! /^[a-f0-9]{64}$/.test(scope.identityDigest))fail('ERV_HUMAN_SESSION_BINDING_DENIED');
  return local(options.root,true,(db,tradeBinding)=>{
    const current=sourceIdentity();sourceCatalogV6(current);
    leading(db,tradeBinding,invoiceIds[0]);
    if(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('pan542_binding','pan542_events')").all().length)fail('ERV_HUMAN_EXISTING_STORE_ADOPTION_DENIED');
    const core={schemaVersion:'pansphaira.erv-human/native-configuration/v1',scenarioId:'PAN542_COMMON_TRADE_NATIVE_ERV_V1',
      sessionBinding:scope,roleMappingVersion:1,roles,invoiceIds,sourceIdentity:current,tradeBindingDigest:digest(tradeBinding),
      scope:'LOCAL_SYNTHETIC_BACKEND_ONLY',executionAuthorityGranted:false};
    const record={...core,bindingDigest:digest(core)};
    db.exec('CREATE TABLE pan542_binding(id INTEGER PRIMARY KEY CHECK(id=1),record TEXT NOT NULL) STRICT; CREATE TABLE pan542_events(ordinal INTEGER PRIMARY KEY,effect_key TEXT UNIQUE NOT NULL,command TEXT NOT NULL,event TEXT NOT NULL) STRICT;');
    db.prepare('INSERT INTO pan542_binding VALUES(1,?)').run(canonicalJson(record));for(const guard of guards)db.exec(guard.sql);
    return frozen(record);
  });
}
export function createNativeErvHumanBackendV1(options){
  closed(options,['root','sessions'],'ERV_HUMAN_BACKEND_OPTIONS_DENIED');const {root,sessions}=options;
  if(!isProtectedSessionAdapterV1(sessions,sessions?.binding?.tenantId))fail('ERV_HUMAN_PROTECTED_SESSION_OWNER_REQUIRED_DENIED');
  local(root,false,(db,tradeBinding)=>{if(canonicalJson(binding(db,tradeBinding).sessionBinding)!==canonicalJson(sessionScope(sessions.binding)))fail('ERV_HUMAN_SESSION_BINDING_DENIED');});
  return Object.freeze({
    read(headers,request){
      closed(request,['invoiceId'],'ERV_HUMAN_READ_REQUEST_DENIED');const principal=sessions.authenticate(headers);
      return local(root,false,(db,tradeBinding)=>projection(db,binding(db,tradeBinding),tradeBinding,principal,request.invoiceId,root));
    },
    notificationSource(headers,request){
      closed(request,['invoiceId'],'ERV_HUMAN_NOTIFICATION_REQUEST_DENIED');const principal=sessions.authenticate(headers);
      return local(root,false,(db,tradeBinding)=>{
        const record=binding(db,tradeBinding),readback=projection(db,record,tradeBinding,principal,request.invoiceId,root);
        const journal=history(db,record,request.invoiceId,root);
        return frozen({schemaVersion:'pansphaira.erv-human/notification-source/v1',readback,lastEvent:journal.events.at(-1)??null});
      });
    },
    reconcile(headers,request){
      closed(request,['invoiceId','effectId'],'ERV_HUMAN_RECONCILIATION_REQUEST_DENIED');
      if(typeof request.effectId!=='string'||!/^synthetic:[a-z0-9-]{3,64}$/.test(request.effectId))fail('ERV_HUMAN_RECONCILIATION_REQUEST_DENIED');
      const principal=sessions.authenticate(headers);
      return local(root,false,(db,tradeBinding)=>{
        const record=binding(db,tradeBinding),readback=projection(db,record,tradeBinding,principal,request.invoiceId,root);
        const row=db.prepare('SELECT command,event FROM pan542_events WHERE effect_key=?').get(request.effectId);
        const event=row?JSON.parse(row.event):null;
        const confirmed=event&&event.invoiceId===request.invoiceId&&event.nativeRevision===readback.nativeRevision&&event.basisDigest===readback.basisDigest;
        return frozen({schemaVersion:'pansphaira.erv-human/reconciliation/v1',outcome:confirmed?'RECONCILED_LOCAL_DECISION_NO_NEW_EFFECT':'OUTCOME_UNKNOWN',
          receipt:confirmed?event:null,readback,newDecisionEffect:false,executionAuthorityGranted:false});
      });
    },
    decide(headers,command,verifyAtCommit){
      // An optional code-owner restriction, never a JSON authority/grant.
      if(verifyAtCommit!==undefined&&typeof verifyAtCommit!=='function')fail('ERV_HUMAN_COMMIT_GUARD_DENIED');
      closed(command,['schemaVersion','invoiceId','effectId','transportId','expectedNativeRevision','expectedProposalRevision','proposalDigest','action'],'ERV_HUMAN_COMMAND_SHAPE_DENIED');
      if(command.schemaVersion!=='pansphaira.erv-human/decision/v1'||!['effectId','transportId'].every(k=>typeof command[k]==='string'&&/^synthetic:[a-z0-9-]{3,64}$/.test(command[k])))fail('ERV_HUMAN_COMMAND_SHAPE_DENIED');
      const principal=sessions.authorizeMutation(headers);
      return local(root,true,(db,tradeBinding)=>{
        const record=binding(db,tradeBinding),before=projection(db,record,tradeBinding,principal,command.invoiceId,root);
        if(!['REVIEW','QUERY','APPROVE_LOCAL_EVIDENCE_ONLY'].includes(command.action))fail('ERV_HUMAN_UNSUPPORTED_ACTION_DENIED');
        if(before.nativeRole!==(command.action==='APPROVE_LOCAL_EVIDENCE_ONLY'?'APPROVER':'REVIEWER'))fail('ERV_HUMAN_NATIVE_ROLE_DENIED');
        if(db.prepare('SELECT ordinal FROM pan542_events WHERE effect_key=?').get(command.effectId))fail('ERV_HUMAN_ALREADY_DECIDED_RECONCILE_REQUIRED');
        if(command.expectedNativeRevision!==before.nativeRevision||command.expectedProposalRevision!==before.proposalRevision||command.proposalDigest!==before.proposalDigest)fail('ERV_HUMAN_PROPOSAL_REVISION_DENIED');
        if(command.action==='REVIEW'&&!['REVIEW_REQUIRED','STALE_NATIVE_BASIS_REVIEW_REQUIRED','QUERY_PENDING_LOCAL_EVIDENCE_ONLY'].includes(before.state)
          ||command.action==='QUERY'&&!['REVIEW_REQUIRED','REVIEWED_LOCAL_EVIDENCE_ONLY','STALE_NATIVE_BASIS_REVIEW_REQUIRED'].includes(before.state))fail('ERV_HUMAN_TRANSITION_DENIED');
        const h=history(db,record,command.invoiceId,root);if(h.ordinal>=128)fail('ERV_HUMAN_HISTORY_BOUND_DENIED');
        if(command.action==='APPROVE_LOCAL_EVIDENCE_ONLY'){
          if(before.state!=='REVIEWED_LOCAL_EVIDENCE_ONLY'||h.events.at(-1)?.subjectId===principal.subjectId)fail('ERV_HUMAN_SEPARATE_REVIEW_REQUIRED_DENIED');
          if(before.decisionOutcome!=='MATCHED'||before.nativeStatus!=='RELEASED_LOCAL_SYNTHETIC')fail('ERV_HUMAN_NATIVE_UNRESOLVED_APPROVAL_DENIED');
        }
        const marker=readMarker(root);
        const operationKey='admin-ai:poc:erv-human:pan542:'+command.effectId;
        for(const path of [join(root,'pan453-owned-v2'),join(root,'pan473-controller','pan453-owned-v2')])
          for(const fence of Object.values(readLocalJournalControl(path).fences))
            if(fence.kind==='STOP'&&fence.sourceIdentity===marker.sourceIdentity&&fence.targetIdentity===marker.targetIdentity
              ||fence.kind==='REVOKE'&&fence.operationKey===operationKey)fail('ERV_HUMAN_STOP_OR_REVOKE_DENIED');
        // Reuse the existing bounded durable task fence before the only native
        // decision effect. No Order executor or productive handle is issued.
        const taskIdentityDigest=digest({schemaVersion:'pansphaira.erv-human/task-identity/v1',bindingDigest:record.bindingDigest,
          tenantId:principal.tenantId,subjectId:principal.subjectId,invoiceId:command.invoiceId,proposalDigest:before.proposalDigest,action:command.action});
        const journalRoot=join(root,'pan453-owned-v2');
        if(readLocalJournalTaskIdentity(journalRoot).identities[taskIdentityDigest])fail('ERV_HUMAN_TASK_FENCED_RECONCILE_REQUIRED');
        // BEGIN IMMEDIATE can wait for another REAL SQLite writer. The initial
        // check is not current consent/session authority after that wait.
        const atCommitPrincipal=sessions.authorizeMutation(headers);
        if(canonicalJson(atCommitPrincipal)!==canonicalJson(principal))fail('ERV_HUMAN_PRINCIPAL_BINDING_DENIED');
        verifyAtCommit?.(before);
        const taskBinding=recordLocalJournalTaskIdentity(journalRoot,{taskIdentityDigest,
          operationKey:'admin-ai:poc:erv-human:pan542:'+command.effectId,handleDigest:digest({taskIdentityDigest,effectId:command.effectId}),boundAtMs:Date.now()});
        const core={schemaVersion:'pansphaira.erv-human/event/v1',ordinal:h.ordinal+1,bindingDigest:record.bindingDigest,taskBinding,
          invoiceId:command.invoiceId,commandDigest:digest(command),previousEventDigest:h.previous,
          subjectId:principal.subjectId,nativeRole:before.nativeRole,roleMappingVersion:record.roleMappingVersion,
          nativeRevision:before.nativeRevision,basisDigest:before.basisDigest,proposalRevision:before.proposalRevision+1,
          state:command.action==='QUERY'?'QUERY_PENDING_LOCAL_EVIDENCE_ONLY':command.action==='APPROVE_LOCAL_EVIDENCE_ONLY'?'APPROVED_LOCAL_EVIDENCE_ONLY':'REVIEWED_LOCAL_EVIDENCE_ONLY',bookingAuthorityGranted:false,executionAuthorityGranted:false};
        const event={...core,eventDigest:digest(core)};
        db.prepare('INSERT INTO pan542_events VALUES(?,?,?,?)').run(core.ordinal,command.effectId,canonicalJson(command),canonicalJson(event));
        return projection(db,record,tradeBinding,principal,command.invoiceId,root);
      });
    },
  });
}
