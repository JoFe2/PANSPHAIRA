import {createOwnedSyntheticBusinessOperation} from '../pan442/bound-task-handle.mjs';
import {createContactAdministrationSource,createNativeWorkspaceAdministrationApprovalSourceV1} from '../pan550/native-approval-source.mjs';
import {workedExampleV1} from '../../dist/packages/contracts/src/workspace-knowledge-v1.js';
import {createNativeAnalysisReadAdapterV1} from '../pan549/native-analysis-read.mjs';
import {mkdirSync,lstatSync,realpathSync,readFileSync} from 'node:fs';
import {isAbsolute,resolve,join} from 'node:path';
import {readProtectedOwnerSecretFileV1,createOptionalHttpsProductIngressV1,mountProtectedWorkspaceBootstrapV1,protectedGuidedOwnerContextV1} from '../pan527/origin-session-adapter.mjs';
import {attachOwnerScopedRouteV1,attachSyntheticModelReferenceV1} from '../pan565/native-model-connection.mjs';
import {enableWorkspaceBrowserV1} from '../pan541/workspace-browser.mjs';
import {createLocalInvoiceViewSourceV1} from '../pan546/native-data-catalog.mjs';
import {createUnconfiguredNativeErvReadAdapterV1} from '../pan541/native-erv-read-adapter.mjs';
import {createAgentConfigurationDraftStoreV1} from '../pan563/draft-store.mjs';
import {createGuidedNativeOwnerV1} from '../pan528/native-journey-controller.mjs';
import {createGuidedHelperBrokerV1} from '../pan528/guided-helper-broker.mjs';
import {mountProtectedGuidedDocumentV1} from '../pan527/origin-session-adapter.mjs';
import {bindRuntimeTemplateV1} from '../pan529/runtime-template-contract.mjs';
import {pan441EmployeeProfileV1} from '../../dist/packages/contracts/src/pan441-employee-profile.js';
import {validateRuntimeIdentityV1} from '../pan526/runtime-contract.mjs';
function exact(value,keys,optional=[]){if(!value||Object.getPrototypeOf(value)!==Object.prototype)throw new Error('BROWSER_BOOTSTRAP_OWNER_DENIED');const ds=Object.getOwnPropertyDescriptors(value);if(keys.some(k=>!Object.hasOwn(ds,k))||Reflect.ownKeys(ds).some(k=>typeof k!=='string'||![...keys,...optional].includes(k))||Object.values(ds).some(d=>!d.enumerable||!('value'in d)))throw new Error('BROWSER_BOOTSTRAP_OWNER_DENIED');}
function root(path){if(typeof path!=='string'||!isAbsolute(path)||resolve(path)!==path)throw new Error('BROWSER_BOOTSTRAP_ROOT_DENIED');const stat=lstatSync(path);if(!stat.isDirectory()||stat.isSymbolicLink()||realpathSync(path)!==path||stat.uid!==process.getuid()||(stat.mode&0o777)!==0o700)throw new Error('BROWSER_BOOTSTRAP_ROOT_DENIED');return path;}
function ownedDirectory(path){try{mkdirSync(path,{mode:0o700});}catch(error){if(error.code!=='EEXIST')throw error;}return root(path);}
// Operator-owned input, never inferred from the presence of a SQLite file or from a browser claim.
// The regular launcher has one fixed demo subject. A stock attachment never opts it into invoices.
function localInvoice(instanceRoot,identity,subjectId){
 const config=join(instanceRoot,'workspace-erv-owner-v1.json');
 const stat=lstatSync(config,{throwIfNoEntry:false});
 const {tenantId,instanceId,generation}=identity;
 if(!stat)return {nativeReader:createUnconfiguredNativeErvReadAdapterV1(tenantId)};
 if(!stat.isFile()||stat.size>4096)throw Error('BROWSER_BOOTSTRAP_ERV_OWNER_DENIED');
 const map=JSON.parse(readProtectedOwnerSecretFileV1(config).toString('utf8'));
 exact(map,['schemaVersion','tenantId','instanceId','generation','subjectId','bindingDigest']);
 if(map.schemaVersion!=='pansphaira.workspace-erv/local-synthetic-read/v1'||map.tenantId!==tenantId||
    map.instanceId!==instanceId||map.generation!==generation||subjectId!=='owner:local-demo'||
    map.subjectId!==subjectId||!identity.effectiveRights.includes('demo.status.read')||
    typeof map.bindingDigest!=='string'||!/^[a-f0-9]{64}$/.test(map.bindingDigest))throw Error('BROWSER_BOOTSTRAP_ERV_OWNER_DENIED');
 return {...createLocalInvoiceViewSourceV1({tenantId,root:root(join(instanceRoot,'pan472-owned-v1'))},map.bindingDigest),invoiceNavigation:true};
}
function localStock(instanceRoot,identity,sessions){
 const config=join(instanceRoot,'workspace-stock-owner-v1.json');
 const stat=lstatSync(config,{throwIfNoEntry:false});if(!stat)return {};
 if(!stat.isFile()||stat.size>4096)throw Error('BROWSER_BOOTSTRAP_STOCK_OWNER_DENIED');
 const map=JSON.parse(readProtectedOwnerSecretFileV1(config).toString('utf8'));
 exact(map,['schemaVersion','tenantId','instanceId','generation','bindingDigest']);
 if(map.schemaVersion!=='pansphaira.workspace-stock/local-common-trade-read/v1'||map.tenantId!==identity.tenantId||map.instanceId!==identity.instanceId||map.generation!==identity.generation||typeof map.bindingDigest!=='string'||!/^[a-f0-9]{64}$/.test(map.bindingDigest))throw Error('BROWSER_BOOTSTRAP_STOCK_OWNER_DENIED');
 const source=root(join(instanceRoot,'pan472-owned-v1'));
 return {analysisReader:createNativeAnalysisReadAdapterV1({optIn:true,root:source,sessions,expectedBindingDigest:map.bindingDigest}),analysisLocalViewOnly:true};
}
// Only an operator-owned, instance-bound source file can attach this local seam.
function localOffer(instanceRoot,identity,sessions,productRoot,subjectId){
 const config=join(instanceRoot,'workspace-offer-owner-v1.json'),st=lstatSync(config,{throwIfNoEntry:false});if(!st)return {};
 if(!st.isFile()||st.size>4096)throw Error('LOCAL_OFFER_OWNER_DENIED');
 function sourcePolicy(){const m=JSON.parse(readProtectedOwnerSecretFileV1(config).toString('utf8'));exact(m,['schemaVersion','tenantId','instanceId','generation'],['revokedSourceRefs']);
 if(m.schemaVersion!=='pansphaira.workspace-offer/local-synthetic-v1'||identity.tenantId!=='panskys-zoo-demo'||subjectId!=='owner:local-demo'||!identity.effectiveRights.includes('demo.governed.effect')||m.tenantId!==identity.tenantId||m.instanceId!==identity.instanceId||m.generation!==identity.generation)throw Error('LOCAL_OFFER_OWNER_DENIED');
 const refs=Object.hasOwn(m,'revokedSourceRefs')?m.revokedSourceRefs:[];if(!Array.isArray(refs)||refs.length>2||refs.some(ref=>!['SYN-REQUEST-01/v1#line-1','SYN-CATALOG-01/v1#SYN-CLIP'].includes(ref)))throw Error('LOCAL_OFFER_OWNER_DENIED');return refs;}
 sourcePolicy();const checkSources=refs=>{const revoked=sourcePolicy();if(refs.some(ref=>revoked.includes(ref)))throw Error('ADMIN_APPROVAL_SOURCE_STALE');};
 const root=ownedDirectory(join(ownedDirectory(join(productRoot,'local-offer')),'pan453-owned-v2'));
 const deny=()=>{throw Error('ADMIN_ORDER_NOT_ATTACHED');};
 const runtime=createOwnedSyntheticBusinessOperation({root,now:Date.now,explicitOwnerApproval:true,localOfferDraft:true,provider:{readAuthoritativeSnapshot:deny,mutate:deny,readback:deny,reconcile:deny}});
 return {administrationApproval:createNativeWorkspaceAdministrationApprovalSourceV1({sessions,runtime,productRoot,offerOnly:true,checkSources})};
}
function localKnowledge(instanceRoot,identity){
 const config=join(instanceRoot,'workspace-knowledge-owner-v1.json'),stat=lstatSync(config,{throwIfNoEntry:false});
 if(!stat)return {schemaVersion:'pansphaira.workspace-knowledge/owner/v1',selectors:[]};
 if(!stat.isFile()||stat.size>4096)throw Error('BROWSER_BOOTSTRAP_KNOWLEDGE_OWNER_DENIED');
 const map=JSON.parse(readProtectedOwnerSecretFileV1(config).toString('utf8'));
 exact(map,['schemaVersion','tenantId','instanceId','generation','editionId','readScope']);
 if(map.schemaVersion!=='pansphaira.workspace-knowledge/local-curated-read/v1'||map.tenantId!==identity.tenantId||map.instanceId!==identity.instanceId||map.generation!==identity.generation||map.editionId!==workedExampleV1.edition||map.readScope!==workedExampleV1.selector)throw Error('BROWSER_BOOTSTRAP_KNOWLEDGE_OWNER_DENIED');
 return {schemaVersion:'pansphaira.workspace-knowledge/owner/v1',selectors:[workedExampleV1.selector]};
}
// One native composition of existing installer/runtime identity, optional527
// ingress,541 shell,550 admin and563 leading draft. No new auth/credential store.
export function createProtectedBrowserBootstrapV1(options){
 exact(options,['optIn','origin','tls','identity','root','subjectId','proofTtlMs','sessionTtlMs'],['nativeReader','modelReference','syntheticContactRule','modelRouteDigest','viewTaskOwner']);
 if(Object.hasOwn(options,'modelReference')&&Object.hasOwn(options,'modelRouteDigest'))throw Error('BROWSER_BOOTSTRAP_MODEL_ROUTE_DENIED');
 if(options.optIn!==true)throw new Error('BROWSER_BOOTSTRAP_OWNER_DENIED');
 const instanceRoot=root(options.root),identity=validateRuntimeIdentityV1(options.identity),tenantId=identity.tenantId;
 if(identity.componentId!=='pansphaira-local-demo'||identity.authorityProfile!=='SAFE_GUIDED')throw new Error('BROWSER_BOOTSTRAP_OWNER_DENIED');
 const stateRoot=ownedDirectory(join(instanceRoot,'protected-session')),productRoot=ownedDirectory(join(instanceRoot,'existing-product'));
 let gateway,store,workspace,bootstrap,referenceOwner,referenceDocument;
 try{
  gateway=createOptionalHttpsProductIngressV1({optIn:true,origin:options.origin,tls:options.tls,tenants:[{identity,stateRoot,productRoot}]});
  const sessions=gateway.sessionAdapter(tenantId),owner=protectedGuidedOwnerContextV1(gateway,{optIn:true,tenantId,origin:options.origin,identityDigest:sessions.binding.identityDigest});
  const stock=localStock(instanceRoot,identity,sessions);
  const draftRoot=ownedDirectory(join(productRoot,'configuration-drafts'));
  store=createAgentConfigurationDraftStoreV1({root:draftRoot,profile:pan441EmployeeProfileV1(),template:bindRuntimeTemplateV1(owner.identity)});
  referenceOwner=createGuidedNativeOwnerV1({optIn:true,identity:owner.identity,parentRoot:productRoot,probeMode:'NORMAL'});
  const application=referenceOwner.owner.configurationApplication(store);
  const referenceAssets=Object.fromEntries(['html','script','style'].map((key,index)=>[key,readFileSync(new URL(['../pan528/screen.html','../pan528/app.js','../pan528/style.css'][index],import.meta.url),'utf8')]));
  referenceDocument=mountProtectedGuidedDocumentV1(gateway,{optIn:true,tenantId,origin:options.origin,identityDigest:sessions.binding.identityDigest,...referenceAssets,journey:createGuidedHelperBrokerV1({optIn:true,identity:owner.identity,nativeClient:referenceOwner.client})});
  const administration=localOffer(instanceRoot,identity,sessions,productRoot,options.subjectId);
  if(Object.hasOwn(options,'syntheticContactRule')){if(tenantId!=='panskys-zoo-demo'||options.subjectId!=='owner:local-demo'||!identity.effectiveRights.includes('demo.governed.effect'))throw Error('CONTACT_OWNER_REQUIRED');administration.administrationApproval=createContactAdministrationSource({sessions,productRoot,port:options.syntheticContactRule,existing:administration.administrationApproval??null});}
  const source=options.nativeReader!=null?{nativeReader:options.nativeReader}:localInvoice(instanceRoot,identity,options.subjectId);
  // Only an embedding owner can supply this reader. The CLI and route file stay selection-only.
  const task=Object.hasOwn(options,'viewTaskOwner');
  if(task&&(!source.moduleViews||typeof options.viewTaskOwner!=='function'||!Object.hasOwn(options,'modelRouteDigest')))throw Error('BROWSER_BOOTSTRAP_MODEL_ROUTE_DENIED');
  const invoiceTask=task?{invoiceTask:{root:instanceRoot,subjectId:options.subjectId,digest:options.modelRouteDigest,readOwner:options.viewTaskOwner}}:{};
  workspace=enableWorkspaceBrowserV1({...stock,...administration,optIn:true,gateway,tenantId,origin:options.origin,...source,...invoiceTask,contextSelection:true,knowledgeExplorer:localKnowledge(instanceRoot,identity),surfaces:true,administration:true,configurationDrafts:store,configurationApplication:application,modelConnections:[]});
  if(Object.hasOwn(options,'modelReference'))attachSyntheticModelReferenceV1(workspace.modelConnectionOwnerV1(),options.modelReference);
  if(!task&&Object.hasOwn(options,'modelRouteDigest'))attachOwnerScopedRouteV1(workspace.modelConnectionOwnerV1(),instanceRoot,options.subjectId,options.modelRouteDigest);
  bootstrap=mountProtectedWorkspaceBootstrapV1(gateway,{optIn:true,tenantId,origin:options.origin,identityDigest:sessions.binding.identityDigest,subjectId:options.subjectId,proofTtlMs:options.proofTtlMs,sessionTtlMs:options.sessionTtlMs,html:readFileSync(new URL('../../packages/browser-workspace/src/workspace-bootstrap-v1.html',import.meta.url),'utf8'),style:readFileSync(new URL('../../packages/browser-workspace/src/workspace-bootstrap-v1.css',import.meta.url),'utf8'),script:readFileSync(new URL('../../dist/browser-workspace/workspace-bootstrap.js',import.meta.url),'utf8')});
  let closed=false;
  return Object.freeze({gateway,sessions,store,root:instanceRoot,stateRoot,productRoot,identity,browserPath:'/t/'+tenantId+'/bootstrap',workspacePath:'/t/'+tenantId+'/workspace',read(){if(closed)throw new Error('BROWSER_BOOTSTRAP_CLOSED');return bootstrap.read();},issueFirst(){if(closed)throw new Error('BROWSER_BOOTSTRAP_CLOSED');return bootstrap.issueFirst();},issueResume(){if(closed)throw new Error('BROWSER_BOOTSTRAP_CLOSED');return bootstrap.issueResume();},async listen(){if(closed)throw new Error('BROWSER_BOOTSTRAP_CLOSED');const url=new URL(options.origin);await new Promise((resolve,reject)=>{gateway.server.once('error',reject);gateway.server.listen(Number(url.port||443),'127.0.0.1',resolve);});},async close(){if(closed)return;closed=true;bootstrap.close();workspace.close();referenceDocument.close();await referenceOwner.owner.suspend();store.close();gateway.server.closeAllConnections();if(gateway.server.listening)await new Promise(resolve=>gateway.server.close(resolve));}});
 }catch(error){bootstrap?.close();workspace?.close();referenceDocument?.close();referenceOwner?.owner.close();store?.close();gateway?.server.closeAllConnections();throw error;}
}
