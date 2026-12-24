import {text,taskHistoryRegionV1} from './api-v1.js';
import {canonicalJson} from '../../contracts/src/canonical-json.js';
import type {createWorkspaceContextSelectionV1} from './context-selection-v1.js';
import {contextProjectionRecordV1,verifyNativeContextSnapshotV1,verifyNativeContextPreparedV1,verifyNativeContextCheckpointPhaseV1,verifyNativeRulesContextV1} from '../../contracts/src/workspace-context-projection-v1.js';
// A received signal can only invalidate. It carries no identity, sequence or authority.
export function createRecorderFence(bus:BroadcastChannel,neutral:()=>void){
 let ticket=0;const begin=()=>++ticket;
 const receive=(event:MessageEvent)=>{if(event.data===null){begin();neutral();}};
 bus.addEventListener('message',receive);
 return {begin,current:(n:number)=>n===ticket,render:(n:number,draw:()=>void)=>{if(n===ticket)draw();},detach:()=>bus.removeEventListener('message',receive)};
}
export function bindRecorderControls(signal:AbortSignal,live:()=>boolean,read:(history:boolean)=>Promise<void>,readerFrame:()=>void,stopped:()=>void){
 const sequences=document.createElement('select');
 const load=text('button','LIVE laden') as HTMLButtonElement,seek=text('button','Historie lesen') as HTMLButtonElement;
 const play=text('button','Historie abspielen') as HTMLButtonElement,halt=text('button','Wiedergabe stoppen') as HTMLButtonElement,playStatus=text('span','');playStatus.setAttribute('role','status');playStatus.setAttribute('aria-label','Wiedergabestatus');
 play.type=halt.type=load.type=seek.type='button';const seqLabel=text('label','Aufgezeichnete Ownersequenz');seqLabel.append(sequences);
 const paceLabel=text('label','Abspieltempo (nur Historie)'),pace=document.createElement('select');for(const [value,label] of [['0.5','Halbes Tempo'],['1','Normal'],['2','Doppeltes Tempo']] as const){const option=text('option',label) as HTMLOptionElement;option.value=value;pace.append(option);}pace.value='1';paceLabel.append(pace);
 let playback:symbol|null=null,timer:ReturnType<typeof setTimeout>|undefined;
 function cancelPlayback(){playback=null;clearTimeout(timer);playStatus.textContent='';}
 play.addEventListener('click',()=>{
  const id=Symbol();playback=id;playStatus.textContent='Wiedergabe läuft';
  async function next(){
   if(playback!==id||!live())return;
   await read(true);
   if(playback!==id||!live())return;
   if(sequences.selectedIndex+1>=sequences.length){cancelPlayback();playStatus.textContent='Ende der Wiedergabe';readerFrame();return;}
   timer=setTimeout(()=>{if(playback===id){sequences.selectedIndex++;void next();}},pace.value==='0.5'?1500:pace.value==='2'?375:750);
  }
  void next();
 },{signal:signal});
 halt.addEventListener('click',()=>{cancelPlayback();stopped();playStatus.textContent='Wiedergabe gestoppt';readerFrame();},{signal});
 load.addEventListener('click',()=>{cancelPlayback();void read(false);},{signal:signal});seek.addEventListener('click',()=>{cancelPlayback();void read(true);},{signal:signal});
 signal.addEventListener('abort',cancelPlayback,{once:true});return {load,seek,seqLabel,paceLabel,sequences,play,halt,playStatus,cancelPlayback,playing:()=>playback!==null};
}
// Contribution to the existing workspace/canvas/context owner, no second shell.
export function createWorkspaceContextProjectionV1(o:{base:string;container:HTMLElement;context:ReturnType<typeof createWorkspaceContextSelectionV1>;signal:AbortSignal;rulesVertical?:boolean}){
 const root=document.createElement('section');root.className='workspace-context-projection';root.dataset.state='READY';root.setAttribute('aria-labelledby','context.projection.heading');const heading=text('h2','Operativer Kontext — lokaler Vertrag');heading.id='context.projection.heading';
 const explanation=text('p','Fixierter Snapshot aus bestehendem Taskowner, getrennte Zielbelege und drei geprüfte Phasen. Kein Modellprovider, Rohtext-/Audioexport, Fachwrite oder Sendrecht.'),summary=text('p','No-send aktiv. Noch kein fixierter Request.'),status=text('p','Aktuellen nativen Fachkontext öffnen.');status.setAttribute('role','status');status.setAttribute('aria-label','Checkpoint-Status');status.setAttribute('aria-live','polite');
 const actions=document.createElement('div');actions.className='context-projection-actions';const button=(label:string)=>{const b=text('button',label)as HTMLButtonElement;b.type='button';actions.append(b);return b;};
 const prepare=button('Main-Vertragssnapshot fixieren'),rules=o.rulesVertical===true?button('Beide Kurzaktionen im lokalen Kontext fixieren'):null,include=button('Fixierte Requestbytes lokal prüfen'),check=button('Resultat unabhängig prüfen'),small=button('Minimierte Spezialistenprojektion lesen'),read=button('Abschluss und Delta unabhängig lesen'),proof=button('Zielbeleg unabhängig auflösen'),stop=button('Lokalen Checkpoint anhalten'),revoke=button('Kontextprojektion entziehen'),session=button('Neue lokale Vertragsession');
 const location=document.createElement('select');location.id='context.projection.location';for(const key of ['WAREHOUSE_A','WAREHOUSE_B']){const option=text('option',key)as HTMLOptionElement;option.value=key;location.append(option);}const label=text('label','Lokaler Standortconstraint, keine ERP-Änderung');label.setAttribute('for',location.id);const correct=button('Standortconstraint korrigieren');root.append(heading,explanation,summary,label,location,actions);
 const recovery=document.createElement('div');read.before(recovery);recovery.append(read,status);
 status.id='context.projection.status';read.setAttribute('aria-describedby',status.id);o.container.append(root);
 let generation=0,busy=false,closed=false,prepared:Record<string,unknown>|null=null,lastSnapshot:Record<string,unknown>|null=null,phase='READY',requestPhase='READY',cursor=0,previous:string|null=null,privacyRevoked=false,peerInvalidated=false;let retentionTimer:ReturnType<typeof setTimeout>|null=null;
 const live=()=>!closed&&!o.signal.aborted&&root.isConnected;
 const recorder=taskHistoryRegionV1(), mode=text('p','Noch nicht geladen'), rows=document.createElement('ul');
 mode.setAttribute('aria-live','polite');
 const {load,seek,seqLabel,paceLabel,sequences,play,halt,playStatus,cancelPlayback,playing}=bindRecorderControls(o.signal,live,readRecorder,readerFrame,()=>{fence.begin();if(pendingHistory)mode.textContent=`HISTORIE · Sequenz ${pendingHistory}: Lesen gestoppt`;pendingHistory=0;loading=false;});
 recorder.append(mode,load,seqLabel,seek,paceLabel,play,halt,playStatus,rows);const stepView=document.createElement('details');recorder.append(stepView);root.append(recorder);
 let scope='',loading=false,pendingHistory=0;
 const channelName='pan.workspace.native-privacy-revoke-confirmed/v1:'+o.base,bus=new BroadcastChannel(channelName);
 const fence=createRecorderFence(bus,()=>{
  const pending=pendingHistory,selected=sequences.value;
  // The peer notice can invalidate local bytes, not certify a native decision.
  // Keep history navigation separate: each explicit read checks its own scope.
  if(live()&&!privacyRevoked){
   generation++;busy=false;peerInvalidated=true;clearCached();
   say('PEER_CONTEXT_INVALIDATED','Kontext in einem anderen Fenster geändert. Lokaler Checkpoint verworfen. Für einen neuen Checkpoint eine neue lokale Vertragsession öffnen.');
  }else resetReader();
  // Retain at most the numeric navigation target, never its old kind, digest or scope.
  if(selected&&!pending){const option=text('option','#'+selected) as HTMLOptionElement;option.value=selected;sequences.append(option);readerFrame();}
  mode.textContent=(pending?`HISTORIE · Sequenz ${pending}: `:'')+'Quelle nicht mehr gültig. LIVE erneut laden.';
 });
 function closeReader(){fence.detach();bus.close();}
 const audience='SPECIALIST_PREVIEW';
 function readerFrame(){load.disabled=privacyRevoked||!o.context.current();seek.disabled=load.disabled||loading||!sequences.value;play.disabled=seek.disabled||!scope||playing();halt.disabled=!playing();sequences.disabled=seek.disabled||playing();}
 function clearSteps(){stepView.hidden=true;stepView.open=false;stepView.replaceChildren();}
 clearSteps();
 function resetReader(){cancelPlayback();fence.begin();pendingHistory=0;loading=false;scope='';sequences.replaceChildren();rows.replaceChildren();clearSteps();mode.textContent='Noch nicht geladen';readerFrame();}
 const digestBytes=async(bytes:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
 const readerScope=(s:Record<string,unknown>)=>canonicalJson([s.source,s.principalDigest,s.privacyEpoch,s.providerEpoch]);
 async function readRecorder(history:boolean){
  if(load.disabled||history&&seek.disabled)return;
  const n=fence.begin(),ownerSeq=Number(sequences.value),expected=sequences.selectedOptions[0]?.dataset.digest;
  pendingHistory=history?ownerSeq:0;loading=true;rows.replaceChildren();clearSteps();mode.textContent=history?`HISTORIE · Sequenz ${ownerSeq} wird geladen …`:'LIVE wird geladen …';if(!history){sequences.replaceChildren();scope='';}readerFrame();
  try{
   const transport=(op:string,payload:unknown)=>o.context.contextProjectionTransportV1(op,payload,()=>live()&&fence.current(n));
   const v=history?contextProjectionRecordV1(await transport('read',{schemaVersion:'pansphaira.workspace-context-projection/history-request/v1',audience,ownerSeq})):await verifyNativeContextSnapshotV1(await transport('snapshot',{schemaVersion:'pansphaira.workspace-context-projection/snapshot-request/v1',audience}),audience);
   const s=contextProjectionRecordV1(JSON.parse(String(v.snapshotBytes)));
   let previewLine='';const compatible=s.projectorVersion==='PAN548_NATIVE_CONTEXT_V1';
   if(history){
    const bytes=canonicalJson(s),digest=await digestBytes(bytes);
    if(bytes!==v.snapshotBytes||digest!==v.snapshotDigest||s.schemaVersion!=='pansphaira.workspace-context-projection/history-read/v1'||s.mode!=='HISTORY'||s.audience!==audience||s.ownerSeq!==ownerSeq||readerScope(s)!==scope||s.readerEffects!=='NONE'||s.executionAuthorityGranted!==false||s.targetRedispatched!==false||s.model!=='NOT_RUN'||!Array.isArray(s.steps)||!expected)throw Error('HISTORY_UNAVAILABLE');
    if(s.availability==='UNAVAILABLE'&&s.streamHead===null&&s.steps.length===0&&Array.isArray(s.taskStates)&&s.taskStates.length===0&&s.gap!==null){
     const gap=contextProjectionRecordV1(s.gap);
     if(gap.reason==='EVENT_GAP'&&gap.requestedSeq===ownerSeq){
      if(live()&&fence.current(n)){resetReader();mode.textContent=`HISTORIE · Sequenz ${ownerSeq}: Die Aufzeichnung ist unvollständig. Welche Ereignisse fehlen und warum, ist unbekannt. LIVE erneut laden.`;}return;
     }
    }
    if(s.availability!=='AVAILABLE'||s.gap!==null||contextProjectionRecordV1(s.steps.at(-1)).eventDigest!==expected)throw Error('HISTORY_UNAVAILABLE');
    const step=contextProjectionRecordV1(s.steps.at(-1));
    if(compatible&&typeof step.taskId==='string'&&step.taskId.startsWith('invocation:')){
     previewLine='Kartengröße der Vorschau: nicht aufgezeichnet';
     if(step.kind==='INTENT_COMPLETED'&&step.resultDigest&&fence.current(n)&&live()){
      const detail=contextProjectionRecordV1(await transport('read',{schemaVersion:'pansphaira.workspace-context-projection/preview-sizes-request/v1',ownerSeq,eventDigest:expected}));
      if(detail.schemaVersion!=='pansphaira.workspace-context-projection/preview-sizes/v1'||detail.eventDigest!==expected)throw Error('HISTORY_UNAVAILABLE');
      if(detail.sizes!==null){const sizes=contextProjectionRecordV1(detail.sizes);if(![sizes.before,sizes.after].every(x=>['compact','regular','large'].includes(String(x))))throw Error('HISTORY_UNAVAILABLE');previewLine=`Kartengröße der Vorschau: ${sizes.before} → ${sizes.after}`;}
     }
    }
   }
   if(!live())return;fence.render(n,()=>{
   if(!history){scope=readerScope(s);for(const raw of s.events as unknown[]){const e=contextProjectionRecordV1(raw);if(e.kind==='PRIVACY_REDACTED')continue;const option=text('option',`#${e.seq} · ${e.kind}`) as HTMLOptionElement;option.value=String(e.seq);option.dataset.digest=String(e.eventDigest);sequences.append(option);}}
   let summaryRows=(history?s.taskStates:s.tasks) as unknown[];
   if(history){
    const steps=(s.steps as unknown[]).map(contextProjectionRecordV1),selected=steps.at(-1)!;
    const list=document.createElement('ol');
    for(const e of steps)if(e.taskId===selected.taskId&&e.privacyEpoch===s.privacyEpoch&&e.kind!=='PRIVACY_REDACTED')list.append(text('li',`#${e.seq} · ${e.kind} · ${e.state}`));
    stepView.append(text('summary','Aufgezeichnete Schritte'),list);stepView.hidden=false;
    // Display events carry no verified object-view anchor in this audience.
    stepView.open=!compatible||String(selected.taskId).startsWith('display:');
    if(!compatible){mode.textContent=`HISTORIE · Sequenz ${ownerSeq}`;return;}
    if(stepView.open)summaryRows=[selected];
    const inspect=text('button','Beleg für diesen Schritt lesen') as HTMLButtonElement,proofReport=text('p','');inspect.type='button';proofReport.setAttribute('aria-live','polite');stepView.append(inspect,proofReport);
    inspect.addEventListener('click',async()=>{
     if(!fence.current(n)||!live())return;inspect.disabled=true;
     try{const d=contextProjectionRecordV1(await transport('read',{schemaVersion:'pansphaira.workspace-context-projection/step-proof-request/v1',ownerSeq,eventDigest:expected}));
      if(d.schemaVersion!=='pansphaira.workspace-context-projection/step-proof/v1'||d.eventDigest!==expected)throw Error('DETAIL_UNAVAILABLE');const proof=contextProjectionRecordV1(d.proof);
      const kinds:Record<string,string>={PAN597_DOCUMENT_RENDERED:'Darstellungsquittung des Zielbrowsers',PAN597_DOCUMENT_ACCEPTED:'Annahme durch die Zielfläche',PAN546_PREVIEW_VALIDATED:'Validierung der Vorschau'};
      if(proof.present===true&&typeof proof.proofRef==='string'&&/^context-proof:[a-f0-9]{64}$/.test(proof.proofRef)&&Object.hasOwn(kinds,String(proof.issuerKind))){const label=kinds[String(proof.issuerKind)]!,ref=proof.proofRef;if(live())fence.render(n,()=>proofReport.replaceChildren(text('span',label),document.createTextNode(' · '),text('code',ref)));}
      else if(proof.present===false&&proof.reason==='NO_PROOF_ATTACHED_TO_SELECTED_STEP'){if(live())fence.render(n,()=>{proofReport.textContent='Kein Zielbeleg an diesem Schritt aufgezeichnet.';});}
      else if(proof.present===false&&proof.reason==='REFERENCED_PROOF_UNAVAILABLE'){if(live())fence.render(n,()=>{proofReport.textContent='Dieser Schritt verweist auf einen Zielbeleg. Das Original ist beim Lesen nicht verfügbar.';});}
      else throw Error('DETAIL_UNAVAILABLE');
     }catch{if(live())fence.render(n,()=>{proofReport.textContent='Schrittbeleg nicht verfügbar.';});}
    },{once:true});
    if(document.body.dataset.ks321PairedPreview==='true' && selected.kind==='INTENT_COMPLETED'){
     const button=text('button','KS-Empfängersitzung für diesen Beleg prüfen') as HTMLButtonElement, report=text('p','');button.type='button';report.setAttribute('role','status');stepView.append(button,report);
     let shown: {invitationId:string,eventId:string}|null=null;
     button.onclick=async()=>{if(!live()||!fence.current(n))return;button.disabled=true;const eventId=`pan697:${ownerSeq}:${expected}`;
      try{if(!shown){const d=contextProjectionRecordV1(await transport('ks-invitation',{eventId}));if(!live()||!fence.current(n))return;if(d.eventId!==eventId||typeof d.invitationId!=='string')throw Error();shown={eventId,invitationId:d.invitationId};report.textContent=`Beleg ${eventId} · Empfängereinladung ${shown.invitationId}`;button.textContent='Genau diesen Beleg für diese KS-Sitzung bestätigen';button.disabled=false;}
      else{const d=contextProjectionRecordV1(await transport('ks-confirm',shown));if(!live()||!fence.current(n))return;if(d.status!=='CONFIRMED'||d.eventId!==eventId)throw Error();report.textContent='Ausgewählten Beleg bestätigt.';}}
      catch{if(live()&&fence.current(n))report.textContent='Keine bestätigte Übergabe. Beleg und Empfängereinladung neu prüfen.';}};
    }
    const control=text('button','Aktuellen Pausenstand lesen') as HTMLButtonElement,controlReport=text('p','');control.type='button';controlReport.setAttribute('aria-live','polite');stepView.append(control,controlReport);
    control.addEventListener('click',async()=>{
     if(!fence.current(n)||!live())return;control.disabled=true;controlReport.textContent='';
     try{const d=contextProjectionRecordV1(await transport('read',{schemaVersion:'pansphaira.workspace-context-projection/current-control-request/v1',ownerSeq,eventDigest:expected})),c=contextProjectionRecordV1(d.control);
      const messages:Record<string,string>={RUNNING:'Neue Aktionen sind nicht angehalten. Die Historie pausiert den Livebetrieb nicht.',PAUSE_REQUESTED:'Eine Pause wurde angefordert, ist aber noch nicht bestätigt.',PAUSING:'Der Übergang zur Pause läuft; die Pause ist noch nicht bestätigt.',PAUSED:'Neue Aktionen sind angehalten. Bereits versandte Aktionen können noch abschließen.'};
      if(d.schemaVersion!=='pansphaira.workspace-context-projection/current-control/v1'||d.eventDigest!==expected||c.schemaVersion!=='pansphaira.workspace-invocation/control/v1'||!Object.hasOwn(messages,String(c.state)))throw Error('CONTROL_UNAVAILABLE');
      if(live())fence.render(n,()=>{controlReport.textContent=c.ownerBound===true?'Beim Lesen: '+messages[String(c.state)]:'Beim Lesen: Aktueller Pausenstand nicht verfügbar.';});
     }catch{if(live())fence.render(n,()=>{controlReport.textContent='Aktueller Pausenstand nicht verfügbar.';});}finally{if(live())fence.render(n,()=>{control.disabled=false;});}
    });
    const relation=text('button','Bezug dieses Schritts lesen') as HTMLButtonElement,report=text('p','');relation.type='button';report.setAttribute('aria-live','polite');stepView.append(relation,report);
    relation.addEventListener('click',async()=>{
     if(!fence.current(n)||!live())return;relation.disabled=true;
     try{const detail=contextProjectionRecordV1(await transport('read',{schemaVersion:'pansphaira.workspace-context-projection/causal-summary-request/v1',ownerSeq,eventDigest:expected}));
      if(detail.schemaVersion!=='pansphaira.workspace-context-projection/causal-summary/v1'||detail.eventDigest!==expected||!['RECORDED_CANDIDATE_SET','UNKNOWN'].includes(String(detail.relation)))throw Error('HISTORY_UNAVAILABLE');
      if(live())fence.render(n,()=>{report.textContent=(detail.relation==='RECORDED_CANDIDATE_SET'?'Bezug zu einer aufgezeichneten Kandidatengruppe.':'Bezug zu einer Kandidatengruppe: unbekannt.')+' Abhängigkeit oder parallele Ausführung ist nicht belegt.';});
     }catch{if(live())fence.render(n,()=>{resetReader();mode.textContent=`HISTORIE · Sequenz ${ownerSeq}: Zustand nicht rekonstruierbar. LIVE erneut laden.`;});}
    },{once:true});
   }
   // The minimized events bind a display command and acknowledgement, not its route.
   const display=new Map<string,string>();
   for(const raw of (history?s.steps:s.events) as unknown[]){const e=contextProjectionRecordV1(raw);
    if(typeof e.taskId!=='string'||!e.taskId.startsWith('display:')||e.privacyEpoch!==s.privacyEpoch)continue;
    if(e.kind==='TARGET_ACCEPTED')display.set(e.taskId,'Ziel hat angenommen');
    if(e.kind==='TARGET_RENDERED')display.set(e.taskId,'Darstellung bestätigt (DOM-Rückmeldung)');
   }
   for(const raw of summaryRows){const task=contextProjectionRecordV1(raw),ack=display.get(String(task.taskId));rows.append(text('li',`${task.taskId} · ${task.state}`+(ack?` · Anzeige: ${ack}`:'')));}
   if(previewLine)rows.append(text('li',previewLine));
   if(!rows.childElementCount)rows.append(text('li','Keine aufgezeichneten Tasks.'));
   mode.textContent=history?`HISTORIE · Sequenz ${ownerSeq}`:'LIVE';});
  }catch{if(fence.current(n)&&live()){resetReader();mode.textContent=history?`HISTORIE · Sequenz ${ownerSeq}: Zustand nicht rekonstruierbar. LIVE erneut laden.`:'Nicht verfügbar. LIVE erneut laden.';}}
  finally{if(fence.current(n)&&live()){pendingHistory=0;loading=false;readerFrame();}}
 }
 // A timeline selection navigates history; it is not an edit to a dirty preview.
 sequences.addEventListener('input',event=>event.stopPropagation(),{signal:o.signal});
 function say(state:string,message:string){if(!live())return;phase=state;root.dataset.state=state;status.textContent=message;frame();}
 function frame(){
  if(!live())return;
  const current=o.context.current(),blocked=busy||privacyRevoked||peerInvalidated;
  prepare.disabled=blocked||!current||prepared!==null&&requestPhase!=='RESULT_CHECKED';
  if(rules)rules.disabled=prepare.disabled;
  include.disabled=blocked||!prepared||requestPhase!=='PREPARED';
  check.disabled=blocked||!prepared||requestPhase!=='INCLUDED_IN_PROMPT';
  small.disabled=blocked||!current;read.disabled=blocked;proof.disabled=blocked||!lastSnapshot;
  correct.disabled=blocked||!current?.primaryObject;location.disabled=correct.disabled;
  stop.disabled=false;revoke.disabled=privacyRevoked;session.disabled=busy||!current;
 }
 function summarize(v:Record<string,unknown>){if(!live())return;const snapshot=typeof v.snapshotBytes==='string'?contextProjectionRecordV1(JSON.parse(v.snapshotBytes)):v,head=contextProjectionRecordV1(snapshot.streamHead),tasks=Array.isArray(snapshot.tasks)?snapshot.tasks.map(contextProjectionRecordV1):[];summary.textContent='Snapshot '+String(v.snapshotDigest??'')+' · Stream '+String(head.seq)+' · '+tasks.length+' Tasks · '+tasks.filter(t=>['OUTCOME_UNCONFIRMED','PRIVACY_REDACTED'].includes(String(t.state))).length+' UNKNOWN/entzogen · No-send aktiv · kein Modelllauf.';root.dataset.snapshotDigest=String(v.snapshotDigest??'');root.dataset.streamHead=String(head.seq);}
 const verification=()=>{const c=o.context.current();if(!c)throw Error('CONTEXT_UI_NATIVE_CONTEXT_REQUIRED');return {schemaVersion:'pansphaira.workspace-context/verify/v1',tabId:c.binding.tabId,contextHandle:c.contextHandle};};
 function awaitingReply(){return requestPhase==='REQUEST_UNCONFIRMED'||requestPhase==='RESULT_UNCONFIRMED';}
 async function act(fn:(n:number)=>Promise<void>){
  if(!live()||busy)return;
  const n=++generation,focused=document.activeElement;busy=true;frame();
  try{await fn(n);}
  catch{if(live()&&n===generation)say('OUTCOME_UNCONFIRMED',awaitingReply()?'Antwort unbestätigt. Unabhängig lesen, nicht erneut senden.':'Checkpoint nicht vollständig bestätigt. Fixierte Bytes nicht verändern, keinen automatischen Retry oder Modellstart; gezielt unabhängig lesen oder entziehen.');}
  finally{
   if(live()&&generation===n){
    busy=false;frame();
    if(generation===n&&document.activeElement===document.body&&focused instanceof HTMLButtonElement&&root.contains(focused)){
     const next=!focused.disabled?focused:awaitingReply()?read:requestPhase==='PREPARED'?include:requestPhase==='INCLUDED_IN_PROMPT'?check:prepare;
     if(!next.disabled){
      next.focus();
      if(next===read&&document.activeElement===read)recovery.scrollIntoView({block:'center',behavior:'instant'});
     }
    }
   }
  }
 }
 const matches=(n:number)=>live()&&generation===n&&!privacyRevoked&&!peerInvalidated;
 const project=(n:number,operation:string,payload:unknown)=>o.context.contextProjectionTransportV1(operation,payload,()=>matches(n));
 function adoptPrepared(v:Record<string,unknown>){if(!Number.isSafeInteger(v.expiresAtMs)||Number(v.expiresAtMs)<=Date.now())throw Error('CONTEXT_UI_RETENTION_DENIED');prepared=v;if(retentionTimer!==null)clearTimeout(retentionTimer);retentionTimer=setTimeout(()=>{if(live()&&prepared===v){generation++;busy=false;clearCached();say('RETENTION_EXPIRED','Native Lease/Retention abgelaufen. Lokale Snapshot-/Promptbytes gelöscht; kein Retry oder Modelllauf.');}},Number(v.expiresAtMs)-Date.now());requestPhase='PREPARED';root.dataset.checkpointPhase=requestPhase;lastSnapshot=contextProjectionRecordV1(JSON.parse(String(v.snapshotBytes)));summarize(v);}
 rules?.addEventListener('click',()=>{void act(async n=>{
  const r=contextProjectionRecordV1(await project(n,'reconcile',{schemaVersion:'pansphaira.workspace-context-projection/reconcile/v1'}));if(!matches(n))return;if(r.targetRedispatched!==false||r.model!=='NOT_RUN')throw Error('RULES_UI_RECONCILE_DENIED');
  const current=await verifyNativeContextSnapshotV1(await project(n,'snapshot',{schemaVersion:'pansphaira.workspace-context-projection/snapshot-request/v1',audience:'MAIN_CONTRACT'}),'MAIN_CONTRACT');if(!matches(n))return;const snapshot=contextProjectionRecordV1(JSON.parse(String(current.snapshotBytes))),tasks=(snapshot.tasks as unknown[]).map(contextProjectionRecordV1),selectedContext=o.context.current();if(!selectedContext)throw Error('RULES_UI_CURRENT_SOURCE_REQUIRED');const sameSource=(task:Record<string,unknown>)=>{if(!task.sourceBinding||!task.resourceRefs)return false;const binding=contextProjectionRecordV1(task.sourceBinding);return ['tenantId','sessionId','tabId'].every(k=>typeof contextProjectionRecordV1(selectedContext.binding)[k]==='string'&&binding[k]===contextProjectionRecordV1(selectedContext.binding)[k])&&contextProjectionRecordV1(contextProjectionRecordV1(task.resourceRefs).objectRef).objectId===selectedContext.primaryObject?.objectId;},eligible=(phase:string,kind:string)=>tasks.filter(t=>t.state==='COMPLETED'&&t.privacyRedacted===false&&t.legacyUnregisteredIntent===false&&t.resultPhase===phase&&t.independentTargetEffectVerified===true&&contextProjectionRecordV1(t.proof).issuerKind===kind&&Number(t.expiresAtMs)>Date.now()&&sameSource(t));
  const docs=eligible('DOCUMENT_RENDERED','PAN597_DOCUMENT_RENDERED').filter(t=>String(t.taskId).startsWith('display:')),previews=eligible('PREVIEW_VALIDATED','PAN546_PREVIEW_VALIDATED').filter(t=>String(t.taskId).startsWith('invocation:'));if(docs.length!==1||previews.length!==1){if(matches(n))say('RULES_TARGET_SELECTION_REQUIRED','Genau ein gerendertes Dokument und eine reversible native Kartenvorschau erforderlich. Bei mehreren Aufträgen keine Zielwahl oder Wirkung erfinden.');return;}
  const doc=docs[0],preview=previews[0];if(!doc||!preview)throw Error('RULES_UI_TARGET_SELECTION_DENIED');const ids=[String(doc.taskId),String(preview.taskId)],v=await verifyNativeRulesContextV1(await project(n,'rules',{schemaVersion:'pansphaira.workspace-rules-vertical/prepare/v1',documentTaskId:ids[0],previewTaskId:ids[1],context:verification(),boundary:previous===null?'TURN':'TOOL',previousRequestId:previous}),ids,{binding:contextProjectionRecordV1(selectedContext.binding),objectId:selectedContext.primaryObject?.objectId??null});
  for(const raw of v.targetTasks as unknown[]){if(!matches(n))return;const target=contextProjectionRecordV1(raw),proof=contextProjectionRecordV1(await project(n,'proof',{schemaVersion:'pansphaira.workspace-context-projection/resolve-proof/v1',taskId:target.taskId,proofRef:target.proofRef}));if(!matches(n))return;if(proof.independentOwnerRegisterVerified!==true||proof.executionAuthorityGranted!==false||proof.kind!==target.issuerKind||proof.argumentDigest!==target.argumentDigest||!sameSource({sourceBinding:target.issuerKind==='PAN597_DOCUMENT_RENDERED'?target.sourceBinding:contextProjectionRecordV1(proof.scope).binding,resourceRefs:proof.resourceRefs}))throw Error('RULES_UI_INDEPENDENT_TARGET_DENIED');}
  if(!matches(n))return;adoptPrepared(contextProjectionRecordV1(v.context));root.dataset.rulesProfile='MODEL_FREE_RULES_CONTEXT_VERTICAL';say('RULES_CONTRACT_PREPARED','Dokument auf der zweiten Fläche gerendert und Kartenvorschau unabhängig nativ bestätigt; beide im selben lokalen Kontextvertrag fixiert. Kein Profilsave, Versand oder echter Main-Modelllauf.');
 });},{signal:o.signal});

 prepare.addEventListener('click',()=>{void act(async n=>{const current=await verifyNativeContextSnapshotV1(await project(n,'snapshot',{schemaVersion:'pansphaira.workspace-context-projection/snapshot-request/v1',audience:'MAIN_CONTRACT'}),'MAIN_CONTRACT');
  if(!matches(n))return;
  const confirmed=contextProjectionRecordV1(JSON.parse(String(current.snapshotBytes))).confirmedCursor;if(!Number.isSafeInteger(confirmed)||Number(confirmed)<0)throw Error('CONTEXT_UI_CONFIRMED_CURSOR_DENIED');cursor=Number(confirmed);const v=await verifyNativeContextPreparedV1(await project(n,'prepare',{schemaVersion:'pansphaira.workspace-context-projection/prepare/v1',audience:'MAIN_CONTRACT',context:verification(),boundary:previous===null?'TURN':'TOOL',previousRequestId:previous,cursor}),'MAIN_CONTRACT');if(!matches(n))return;adoptPrepared(v);say('PREPARED','Snapshot, Payload und Promptbytes fixiert. Noch nicht im lokalen Receiver und kein geprüftes Resultat.');});},{signal:o.signal});
 type AcceptedPhase='INCLUDED_IN_PROMPT'|'RESULT_CHECKED';
 function expectReply(phase:'REQUEST_UNCONFIRMED'|'RESULT_UNCONFIRMED'){
  requestPhase=phase;root.dataset.checkpointPhase=phase;
 }
 function acceptPhase(raw:unknown,p:Record<string,unknown>,phase:AcceptedPhase){
  const v=verifyNativeContextCheckpointPhaseV1(raw,p,phase);
  if(v.schemaVersion!=='pansphaira.workspace-context-projection/checkpoint-readback/v1'||v.taskId!==p.taskId||v.audience!==p.audience||v.privacyEpoch!==p.privacyEpoch||v.providerEpoch!==p.providerEpoch||v.expiresAtMs!==p.expiresAtMs||Number(p.expiresAtMs)<=Date.now())throw Error('CONTEXT_UI_CHECKPOINT_DENIED');
  if(phase==='RESULT_CHECKED'){
   const result=contextProjectionRecordV1(v.result);
   if(result.requestId!==p.requestId||result.model!=='NOT_RUN'||!Number.isSafeInteger(result.cursor)||result.cursor!==contextProjectionRecordV1(p.streamHead).seq)throw Error('CONTEXT_UI_RESULT_DENIED');
   cursor=Number(result.cursor);previous=String(p.requestId);
  }
  requestPhase=phase;root.dataset.checkpointPhase=phase;
 }
 include.addEventListener('click',()=>{void act(async n=>{
  const p=prepared;if(!p||requestPhase!=='PREPARED')return;
  expectReply('REQUEST_UNCONFIRMED');
  const v=await project(n,'request',p.promptBytes);if(!matches(n)||prepared!==p)return;
  acceptPhase(v,p,'INCLUDED_IN_PROMPT');
  say('INCLUDED_IN_PROMPT','Tatsächliche fixierte Requestbytes im lokalen Vertragsreceiver angekommen. INCLUDED_IN_PROMPT ist hier Vertragsphase, kein Modellaufruf und kein Verständnisnachweis.');
 });},{signal:o.signal});
 check.addEventListener('click',()=>{void act(async n=>{
  const p=prepared;if(!p||requestPhase!=='INCLUDED_IN_PROMPT')return;
  const snapshot=contextProjectionRecordV1(JSON.parse(String(p.snapshotBytes))),tasks=(snapshot.tasks as unknown[]).map(contextProjectionRecordV1),decision=tasks.some(t=>['OUTCOME_UNCONFIRMED','PRIVACY_REDACTED'].includes(String(t.state)))?'HOLD_UNKNOWN':'CONTINUE_LOCAL_NO_SEND';
  expectReply('RESULT_UNCONFIRMED');
  const v=await project(n,'result',{schemaVersion:'pansphaira.workspace-context-projection/check-result/v1',requestId:p.requestId,audience:p.audience,snapshotDigest:p.snapshotDigest,requestDigest:p.promptDigest,result:{schemaVersion:'pansphaira.workspace-context/local-result/v1',decision,taskRefs:tasks.map(t=>t.taskId)}});if(!matches(n)||prepared!==p)return;
  acceptPhase(v,p,'RESULT_CHECKED');
  say('RESULT_CHECKED','Resultat gegen fixierten Snapshot, aktuelle Ressourcengrenzen und unabhängige native Zielregister geprüft. Nur lokaler Vertrag; keine echte Main-Modellberücksichtigung behauptet.');
 });},{signal:o.signal});
 small.addEventListener('click',()=>{void act(async n=>{const v=await verifyNativeContextSnapshotV1(await project(n,'snapshot',{schemaVersion:'pansphaira.workspace-context-projection/snapshot-request/v1',audience:'SPECIALIST_PREVIEW'}),'SPECIALIST_PREVIEW');if(!matches(n))return;lastSnapshot=contextProjectionRecordV1(JSON.parse(String(v.snapshotBytes)));summarize(v);say('SPECIALIST_MINIMIZED','Eigene minimierte Audience gelesen, keine vollständigen Mainressourcen. Bestehender fixierter Request unverändert.');});},{signal:o.signal});
 read.addEventListener('click',()=>{void act(async n=>{const r=contextProjectionRecordV1(await project(n,'reconcile',{schemaVersion:'pansphaira.workspace-context-projection/reconcile/v1'}));
  if(!matches(n))return;
  if(r.targetRedispatched!==false||r.model!=='NOT_RUN')throw Error('CONTEXT_UI_RECONCILE_DENIED');const v=await verifyNativeContextSnapshotV1(await project(n,'snapshot',{schemaVersion:'pansphaira.workspace-context-projection/snapshot-request/v1',audience:'MAIN_CONTRACT'}),'MAIN_CONTRACT');if(!matches(n))return;
  const current=contextProjectionRecordV1(JSON.parse(String(v.snapshotBytes)));
  const p=prepared,expected=!p?null:requestPhase==='REQUEST_UNCONFIRMED'?'INCLUDED_IN_PROMPT':requestPhase==='RESULT_UNCONFIRMED'?'RESULT_CHECKED':null;
  if(p&&expected){
   const original=contextProjectionRecordV1(await project(n,'read',{schemaVersion:'pansphaira.workspace-context-projection/checkpoint-read/v1',requestId:p.requestId}));
   if(!matches(n)||prepared!==p)return;
   if(expected==='RESULT_CHECKED'){
    const rows=(current.tasks as unknown[]).map(contextProjectionRecordV1).filter(t=>t.taskId===p.taskId);
    if(current.privacyEpoch!==p.privacyEpoch||current.providerEpoch!==p.providerEpoch||rows.length!==1||!rows[0]||rows[0].state!=='COMPLETED'||rows[0].resultPhase!=='RESULT_CHECKED')throw Error('CONTEXT_UI_OWNER_TASK_DENIED');
    const digest=await digestBytes(canonicalJson(original.result));
    if(!matches(n)||prepared!==p)return;
    if(digest!==rows[0].resultDigest)throw Error('CONTEXT_UI_OWNER_RESULT_DENIED');
   }
   acceptPhase(original,p,expected);
  }
  lastSnapshot=current;summarize(v);
  say('INDEPENDENT_READBACK',expected==='INCLUDED_IN_PROMPT'?'Empfang lokal bestätigt. Jetzt das Resultat prüfen. Kein erneuter Versand.':expected==='RESULT_CHECKED'?'Resultat lokal bestätigt. Der nächste Kontext kann fixiert werden. Keine Wiederholung.':'Abschluss/Delta aus signiertem Ownerstream gelesen. Reparatur fehlender Projektion hat keine Zielwirkung erneut ausgeführt. Fixierter Request bleibt unverändert.');
 });},{signal:o.signal});
 proof.addEventListener('click',()=>{void act(async n=>{const tasks=(lastSnapshot?.tasks as unknown[]??[]).map(contextProjectionRecordV1),task=tasks.find(t=>t.proof);if(!task){if(matches(n))say('NO_TARGET_PROOF','Kein unabhängiger Zielbeleg vorhanden; keine Zielwirkung erfunden.');return;}const ref=contextProjectionRecordV1(task.proof),v=contextProjectionRecordV1(await project(n,'proof',{schemaVersion:'pansphaira.workspace-context-projection/resolve-proof/v1',taskId:task.taskId,proofRef:ref.proofRef}));if(v.independentOwnerRegisterVerified!==true||v.executionAuthorityGranted!==false||v.argumentDigest!==ref.argumentDigest)throw Error('CONTEXT_UI_TARGET_PROOF_DENIED');if(matches(n))say('TARGET_PROOF_RESOLVED','Getrenntes natives Zielregister bestätigt Intent-/Argumentbindung, Scope, Generation und Ergebnisrevision. PREVIEW_VALIDATED ist weder DOMrender noch Profilsave; DOMACK ist keine Pixelsichtung.');});},{signal:o.signal});
 correct.addEventListener('click',()=>{void act(async n=>{const c=o.context.current();if(!c?.primaryObject)return;const v=contextProjectionRecordV1(await project(n,'correction',{schemaVersion:'pansphaira.workspace-context-projection/resource-correction/v1',context:verification(),kind:'LOCATION',objectId:c.primaryObject.objectId,valueRef:location.value}));if(v.businessEffectProduced!==false||v.rightsGranted!==false)throw Error('CONTEXT_UI_CORRECTION_DENIED');if(!matches(n))return;clearCheckpoint();say('RESOURCE_INVALIDATED','Lokaler Standortconstraint aufgezeichnet, betroffene alte Pläne gesperrt. Keine ERP-/Rechteänderung und keine Livepromptmutation. Neuer Request nur am Turn-/Toolcheckpoint.');});},{signal:o.signal});
 function clearCached(){resetReader();clearCheckpoint();}
 function clearCheckpoint(){if(retentionTimer!==null){clearTimeout(retentionTimer);retentionTimer=null;}requestPhase='READY';root.dataset.checkpointPhase=requestPhase;prepared=null;lastSnapshot=null;previous=null;root.dataset.snapshotDigest='';root.dataset.streamHead='';root.dataset.rulesProfile='';summary.textContent='Lokale Projektion-/Promptbytes verworfen. No-send bleibt aktiv.';}
 stop.addEventListener('click',()=>{generation++;busy=false;clearCached();say('LOCAL_STOPPED','Lokaler Checkpoint angehalten, späte Antworten verworfen. Kein Remote-Rollback oder Modell-/Zieleffektstopp behauptet.');},{signal:o.signal});
 revoke.addEventListener('click',()=>{if(!live())return;generation++;busy=false;privacyRevoked=true;clearCached();root.dispatchEvent(new CustomEvent('pan.workspace.native-privacy-revoke/v1',{bubbles:true}));say('REVOKE_PENDING','Lokale Caches entwertet; nativen Privacyepoch-Entzug bestätigen.');void o.context.contextProjectionTransportV1('revoke',{schemaVersion:'pansphaira.workspace-context-projection/privacy-revoke/v1'},live).then(value=>{const v=contextProjectionRecordV1(value);if(v.revoked!==true||v.cachedProjectionBytesRetained!==0||v.model!=='NOT_RUN')throw Error('CONTEXT_UI_PRIVACY_DENIED');const notice=new BroadcastChannel(channelName);try{notice.postMessage(null);}finally{notice.close();}if(live()){root.dispatchEvent(new CustomEvent('pan.workspace.native-privacy-revoke-confirmed/v1',{bubbles:true}));root.dataset.privacyEpoch=String(v.privacyEpoch);say('PRIVACY_REVOKED','Privacyepoch nativ entzogen. In-flight-Outputs und alte Projektionen bleiben ungültig; historischer Own-Audit ist eine getrennte Lesefähigkeit.');}}).catch(()=>{if(live())say('REVOKE_UNCONFIRMED','Lokale Caches gelöscht; nativer Entzug unbestätigt. Nicht weiterverwenden, kein automatisches Wiederbeleben.');});},{signal:o.signal});
 session.addEventListener('click',()=>{void act(async n=>{
  // Use the already authenticated tab, not a protected snapshot, for a cold restart.
  const context=verification(),active=()=>live()&&generation===n;
  const v=contextProjectionRecordV1(await o.context.contextProjectionTransportV1('session',
   {schemaVersion:'pansphaira.workspace-context-projection/contract-session-switch/v1',context},active,
   {schemaVersion:'pansphaira.workspace-context-projection/contract-session-readiness-request/v1',context}));
  if(v.oldProjectionBytesRetained!==0||v.modelProviderCreated!==false||v.model!=='NOT_RUN')throw Error('CONTEXT_UI_SESSION_DENIED');
  if(!active())return;
  privacyRevoked=false;peerInvalidated=false;clearCached();root.dataset.privacyEpoch=String(v.privacyEpoch);
  say('READY','Neue lokale Vertragsession/Privacyepoch. Alte Daten nicht wiederbelebt, kein Modellprovider angelegt. Explizit neuen Snapshot fixieren.');
 });},{signal:o.signal});
 let source=o.context.current();
 const unsubscribe=o.context.subscribe(current=>{
  const old=source;source=current;
  // Reader scope follows each handle, even when no checkpoint is cached or pending.
  if(!current||old?.contextHandle!==current.contextHandle)resetReader();else readerFrame();
  // A field selection on the same invoice is not a new object/location read set.
  // Context retirement or a different source must fence late replies as well as cached results.
  if(old&&(prepared||lastSnapshot||busy)&&(!current||old.moduleId!==current.moduleId||old.viewId!==current.viewId||old.primaryObject?.objectId!==current.primaryObject?.objectId||old.primaryObject?.revision!==current.primaryObject?.revision)){
   generation++;busy=false;clearCached();say('SOURCE_CONTEXT_CHANGED','Fachkontext gewechselt. Der frühere lokale Checkpoint gilt hier nicht. Keine Zielaktion wiederholt.');
  }else frame();
 });o.signal.addEventListener('abort',()=>{closed=true;generation++;clearCached();closeReader();unsubscribe();root.remove();},{once:true});frame();return Object.freeze({close(){if(closed)return;closed=true;generation++;clearCached();closeReader();unsubscribe();root.remove();}});
}
