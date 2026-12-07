// Public versioned synthetic sources. One local draft only; no ERP transport or arbitrary input.
import {canonicalJson,sha256} from '../../demo/runtime/enforcement-gate.mjs';
import {readFileSync,openSync,writeFileSync,fsyncSync,closeSync,constants} from 'node:fs';
import {join} from 'node:path';
export const offerPurpose='CREATE_LOCAL_SYNTHETIC_OFFER_LINE';
const request=Object.freeze({ref:'SYN-REQUEST-01/v1#line-1',item:'SYN-CLIP',quantity:3});
const catalog=Object.freeze({ref:'SYN-CATALOG-01/v1#SYN-CLIP',article:'SYN-CLIP',unitPriceMinor:125,currency:'EUR'});
const digest=x=>sha256(canonicalJson(x));
export function offerAction(replayKey){if(!/^admin-ai:poc:offer:[a-f0-9]{40}$/.test(replayKey)||request.item!==catalog.article)throw Error('OFFER_ACTION_DENIED');return {actionType:'PROVIDER_MUTATION',actor:'agent:admin-ai-poc',scope:{provider:'local-offer-draft',entity:'OfferDraftLine',operation:'CREATE_IF_ABSENT',tenant:'panskys-zoo-demo',actor:'agent:admin-ai-poc'},replayKey,payload:{method:'LOCAL_CREATE',path:'SYN-OFFER-01/1',body:{draft:'SYN-OFFER-01',position:1,article:catalog.article,quantity:request.quantity,unitPriceMinor:catalog.unitPriceMinor,currency:catalog.currency,request:{ref:request.ref,digest:digest(request)},catalog:{ref:catalog.ref,digest:digest(catalog)}}}};}
// Only resolve the two published, versioned records; no current-version lookup.
export function originalOfferSource(kind,line){
 const source=kind==='request'?request:kind==='catalog'?catalog:null,bound=line?.[kind];
 if(!source||!bound||bound.ref!==source.ref||bound.digest!==digest(source))return null;
 if(kind==='request'?(source.item!==line.article||source.quantity!==line.quantity):(source.article!==line.article||source.unitPriceMinor!==line.unitPriceMinor||source.currency!==line.currency))return null;
 return source;
}
export function offerOnly(a){return a?.scope?.provider==='local-offer-draft';}
export function checkOffer(a){if(canonicalJson(a)!==canonicalJson(offerAction(a.replayKey)))throw Error('OFFER_ACTION_DENIED');}
export function checkLine(a,line){checkOffer(a);if(canonicalJson(line)!==canonicalJson({id:'SYN-OFFER-01/1',line:a.payload.body}))throw Error('OFFER_LINE_READBACK_DENIED');}
export function offerSnapshot(a,matches){checkOffer(a);if(!Array.isArray(matches)||matches.length>1)throw Error('OFFER_SNAPSHOT_DENIED');for(const line of matches)checkLine(a,line);const core={schemaVersion:'pansphaira.local-offer/snapshot/v1',requester:'requester:local-demo',purpose:offerPurpose,matches,version:digest({scope:a.scope,target:a.payload.path,arguments:a.payload.body,matches})};return {...core,snapshotDigest:digest(core)};}
export function offerDiff(a,s,policy){return {schemaVersion:'pansphaira.local-offer/diff/v1',target:a.payload.path,priorState:{matchCount:s.matches.length,snapshotVersion:s.version,snapshotDigest:s.snapshotDigest},before:s.matches[0]?.line??null,after:a.payload.body,purpose:offerPurpose,policy};}
export function localOfferProvider(root){const file=join(root,'offer-draft-line-v1.json');function read(a){checkOffer(a);try{const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW);try{const line=JSON.parse(readFileSync(fd,'utf8'));checkLine(a,line);return line;}finally{closeSync(fd);}}catch(e){if(e.code==='ENOENT')return null;throw e;}}
 return {read,readAuthoritativeSnapshot(a){const line=read(a);return offerSnapshot(a,line?[line]:[]);},mutate(a){checkOffer(a);const fd=openSync(file,'wx',0o600);try{writeFileSync(fd,canonicalJson({id:a.payload.path,line:a.payload.body})+'\n');fsyncSync(fd);}finally{closeSync(fd);}const dir=openSync(root,'r');try{fsyncSync(dir);}finally{closeSync(dir);}return {id:a.payload.path};},readback(a){return read(a);},reconcile(a){const line=read(a);return line?{providerResult:{id:line.id},readback:line}:null;}};
}
