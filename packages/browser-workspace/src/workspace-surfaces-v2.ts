import {canonicalJson} from '../../contracts/src/canonical-json.js';
import type{createWorkspaceContextSelectionV1}from'./context-selection-v1.js';
import {createWorkspaceBrowserPairingV1}from'./workspace-browser-pairing-v1.js';
import{validateWorkspaceSurfaceLabelsV1,surfaceResponseV2,surfaceRecordV2,validateWorkspaceSurfaceV2,validateWorkspaceSurfaceRouteV2,verifyWorkspaceSurfaceProjectionV2,type WorkspaceSurfaceV2,type WorkspaceSurfaceCapabilityV2,type WorkspaceSurfaceRouteV2,type WorkspaceSurfaceProjectionV2}from'../../contracts/src/workspace-surface-v2.js';
import{text,facts}from'./api-v1.js';
import{validateBrowserErvReadV1}from'../../contracts/src/browser-erv-read-v1.js';
import{createErvRecordCardV1}from'./plugin-erv-v1.js';
import{renderSetupStatusSummaryV1}from'./plugin-setup-v1.js';
// Only the selected public work ID is a per-window hint. No task state or authentication is copied.
function namedWorkSessions(parent:HTMLElement,signal:AbortSignal,request:(body:{op:string;id?:string;name?:string})=>Promise<unknown>){
 const group=document.createElement('fieldset'),picker=document.createElement('select'),name=document.createElement('input'),status=text('p','');status.dataset.workStatus='';name.maxLength=48;group.className='work-session-picker';status.setAttribute('aria-live','polite');
 const field=(title:string,node:HTMLElement)=>{const label=text('label',title);node.setAttribute('aria-label',title);label.append(node);return label;};
 const button=(label:string,action:()=>void)=>{const b=text('button',label) as HTMLButtonElement;b.type='button';b.addEventListener('click',action,{signal});return b;};
 const create=button('Sitzung anlegen',()=>void load(true)),refresh=button('Liste aktualisieren',()=>void load(false)),run=button('Einrichtungsstatus einmal lesen',()=>void inspect(true));
 const selectedId=text('p','');selectedId.dataset.selectedWorkId='';selectedId.id='work-session-selected-id';selectedId.hidden=true;picker.setAttribute('aria-describedby',selectedId.id);
 group.append(text('legend','Meine Arbeitssitzungen'),text('p','Wähle selbst, welche Sitzung dieses Fenster zeigt. Pro Sitzung ist ein Leseauftrag möglich. Er steuert kein Fenster.'),field('Neue Arbeitssitzung',name),create,field('Arbeitssitzung in diesem Fenster',picker),selectedId,refresh,run,status);parent.querySelector('h2')!.after(group);
 const key='pan.work-session:'+location.pathname;let generation=0;const workId=(id:unknown):id is string=>typeof id==='string'&&/^work:[a-f0-9]{32}$/.test(id);
 function hint(){try{return sessionStorage.getItem(key)??'';}catch{return '';}}
 function save(){try{sessionStorage.setItem(key,picker.value);}catch{/* explicit choice still works */}}
 function pending(){selectedId.textContent='';selectedId.hidden=true;status.textContent='Aktuellen Stand lesen …';run.disabled=true;return ++generation;}
 function current(n:number){return generation===n&&!signal.aborted&&group.isConnected;}
 async function load(make:boolean){const n=pending();create.disabled=true;picker.disabled=true;refresh.disabled=true;try{
  const value=await request(make?{op:'create',name:name.value}:{op:'list'}) as {id?:string;sessions:{id:string;name:string}[]};if(!current(n))return;
  if(!Array.isArray(value.sessions)||value.sessions.length>32||value.sessions.some(s=>!workId(s.id)||typeof s.name!=='string')||make&&!workId(value.id))throw Error();
  const selected=make?value.id!:hint();picker.replaceChildren(new Option('Bitte wählen',''),...value.sessions.map(s=>new Option(s.name+' · '+s.id,s.id)));picker.value=value.sessions.some(s=>s.id===selected)?selected:'';save();if(make)name.value='';
  await inspect(false);
 }catch{if(current(n)){picker.replaceChildren();status.textContent='Sitzungen nicht bestätigt. Liste erneut lesen.';}}finally{if(!signal.aborted){create.disabled=false;picker.disabled=false;refresh.disabled=false;}}}
 async function inspect(start:boolean){const id=picker.value,n=pending();if(!workId(id)){status.textContent='Keine Arbeitssitzung ausgewählt.';return;}try{
  const res=await request({op:start?'run':'read',id}) as {id:string;task:null|{commandId:string;state:string;revision:number;result:{stages:{label:string;status:string}[]}}};if(!current(n))return;
  if(res.id!==id)throw Error();selectedId.textContent='Kennung dieser Arbeitssitzung: '+id;selectedId.hidden=false;const t=res.task;if(t===null){status.textContent='Noch kein Auftrag in dieser Sitzung.';run.disabled=false;return;}
  if(!/^workread:[a-f0-9]{32}$/.test(t.commandId)||t.state!=='COMPLETED'||!Array.isArray(t.result.stages))throw Error();status.textContent=t.commandId+' · '+t.state+' · Taskrevision '+t.revision+' · Damals gelesener Einrichtungsstatus: '+t.result.stages.map(s=>s.label+' — '+s.status).join('; ');
 }catch{if(current(n))status.textContent='Auftragsstand nicht bestätigt. Liste aktualisieren, kein automatischer Neustart.';}}
 picker.addEventListener('change',()=>{save();void inspect(false);},{signal});run.disabled=true;void load(false);
}
// Presentation only, in the existing lazy surface asset; synchronous and no additional read/store/authority.
export function createSurfaceProjectionFrameV2(projection:WorkspaceSurfaceProjectionV2,tenantId:string):HTMLElement {
    const frame=document.createElement('section');frame.className='surface-document';frame.dataset.surfaceRenderV2='true';frame.append(text('h1',projection.title));
    if(projection.kind==='DOCUMENT'){
      const value=validateBrowserErvReadV1(projection.data);if(value.invoiceId!==projection.objectId||value.revision!==projection.dataRevision||value.tenantId!==tenantId)throw Error('SURFACE_NATIVE_READ_DRIFT');
      const card=createErvRecordCardV1(value,text('h2','Rechnungsübersicht'));card.dataset.readableNative='DOCUMENT';frame.append(card);
    }else if(projection.kind==='MONITOR'){
      const status=document.createElement('section');status.className='surface-setup-summary';status.dataset.readableNative='MONITOR';status.append(text('h2','Einrichtungsstatus'));renderSetupStatusSummaryV1(status,projection.data);frame.append(status);
    }
    const provenance=document.createElement('section');provenance.className='surface-provenance';provenance.setAttribute('aria-label','Native Quelle und Revision');facts(provenance,[['Quelle',projection.kind==='DOCUMENT'?'Führender nativer Rechnungsspeicher':projection.kind==='MONITOR'?'Vorhandener Setupkoordinator':'Vorhandene native Projektion'],['Objektreferenz',projection.objectId],['Datenrevision',String(projection.dataRevision)],['Ergebnisrevision',projection.resultRevision]]);frame.append(provenance);
    const technical=document.createElement('details');technical.className='surface-technical-details';if(projection.kind!=='DOCUMENT'&&projection.kind!=='MONITOR')technical.open=true;technical.append(text('summary','Technische Quelldaten (JSON)'));const source=text('pre',JSON.stringify(projection.source,null,2));source.className='surface-source';const content=text('pre',JSON.stringify(projection.data,null,2));content.className='surface-content';technical.append(text('h2','Führende Quellenreferenz'),source,text('h2','Tatsächlicher nativer Browserread'),content);const boundary=projection.kind==='DOCUMENT'?'Native Rechnungsreferenz, kein Original-PDF oder DMS.':projection.kind==='MONITOR'?'Vorhandener Einrichtungsmonitor; kein neuer Ready-, Modell- oder Produktivnachweis.':'Vorhandene native Projektion; keine neue Fachausführung.';frame.append(technical,text('p','Nur lesen. '+boundary+' Physische Pixelsicht und Fachwirkung sind nicht bestätigt.'));
    return frame;
}
// Existing context transport and renderer own the tab/lifecycle. No Broadcast-
// Channel authorization, Shared-Cookie role write or second task controller.
export function createWorkspaceSurfacesV2(o:{sessionId:string;container:HTMLElement;main:HTMLElement;context:ReturnType<typeof createWorkspaceContextSelectionV1>;signal:AbortSignal;dirty:()=>boolean;render:(projection:WorkspaceSurfaceProjectionV2)=>void;returnToWorkspace:()=>void}){
 let surface:WorkspaceSurfaceV2|null=null,capability:WorkspaceSurfaceCapabilityV2|undefined,localGeneration=1,pinned=false,closed=false,stopped=false,busy=false,cursor=0,timer:ReturnType<typeof setTimeout>|undefined;
 const inFlight=new Set<string>(),attempted=new Set<string>(),originals=new Map<string,Readonly<Record<string,unknown>>>(),section=document.createElement('section');section.className='workspace-surfaces';section.dataset.state='SURFACE_CONNECTING';section.setAttribute('aria-labelledby','surface.heading');
 const heading=text('h2','Verbundene Browserflächen');heading.id='surface.heading';const status=text('p','Sessiongebundene Anzeige; kein Modelllauf und keine Fachausführung.');status.id='surface.delivery-status';status.setAttribute('role','status');const identity=text('p',''),controls=document.createElement('div');controls.className='surface-controls';
 const targets=document.createElement('select'),routes=document.createElement('select');targets.id='surface.target';routes.id='surface.route';const targetLabel=text('label','Zielfläche');targetLabel.setAttribute('for',targets.id);const routeLabel=text('label','Native Referenz');routeLabel.setAttribute('for',routes.id);
 const analysisAvailability=text('p','');analysisAvailability.id='surface.analysis-availability';analysisAvailability.setAttribute('aria-live','polite');routes.setAttribute('aria-describedby',analysisAvailability.id);let catalogEpoch=0;
 const labelInput=document.createElement('input');labelInput.id='surface.name';labelInput.maxLength=40;labelInput.autocomplete='off';const nameLabel=text('label','Name dieses Fensters');nameLabel.setAttribute('for',labelInput.id);const saveName=text('button','Fensternamen speichern')as HTMLButtonElement;saveName.type='button';saveName.disabled=true;let selfLabel='',labelEdited=false,labelEditGeneration=0;
 const manualHelp=text('p','Wenn das Popup nicht erscheint: über das Browsermenü ein zweites Fenster im selben Browserprofil öffnen und diese Arbeitsplatz-Adresse verwenden. Nicht erneut anmelden, keine Cookies oder Einladung kopieren. Beide Fenster lassen sich ohne Platzierungsberechtigung manuell platzieren. Ein noopener-Rückgabewert bestätigt keine Popup-Sperre.');manualHelp.id='surface.manual-help';const manual=document.createElement('a');manual.id='surface.manual-open';manual.textContent='Arbeitsplatz-Adresse für das zweite Fenster';manual.href=location.origin+location.pathname;manual.target='_blank';manual.rel='noopener';manual.setAttribute('aria-describedby',manualHelp.id);
 const currentReference=text('button','Aktuellen ERV-Vorgang wählen')as HTMLButtonElement;currentReference.type='button';currentReference.disabled=true;let choosingCurrentReference=false,referenceEpoch=0;
 const pin=document.createElement('input');pin.type='checkbox';pin.id='surface.pin';const pinLabel=text('label','Diese Fläche pinnen — spätere Anzeige blockieren');pinLabel.setAttribute('for',pin.id);const open=text('button','Zweite Browserfläche öffnen')as HTMLButtonElement,refresh=text('button','Flächen und Quellen aktualisieren')as HTMLButtonElement,send=text('button','Auf Zielfläche anzeigen')as HTMLButtonElement,retry=text('button','Ursprünglichen Befehl wiederlesen')as HTMLButtonElement,back=text('button','Zur Fachnavigation zurück')as HTMLButtonElement,stop=text('button','Diese Fläche widerrufen')as HTMLButtonElement;
 for(const b of[open,refresh,send,retry,back,stop])b.type='button';controls.append(nameLabel,labelInput,saveName,targetLabel,targets,routeLabel,routes,currentReference,send,refresh,open,pin,pinLabel,retry,back,stop);section.append(heading,text('p','Zwei Fenster derselben zulässigen Session. Native Dokumentreferenz, Analyse und Monitor; keine Original-PDF-/DMS- oder Gerätequalifikation.'),identity,controls,analysisAvailability,manualHelp,manual,status);o.container.append(section);
 type PlacementScreen={label:string;availLeft:number;availTop:number;availWidth:number;availHeight:number};
 const api=window as Window & {getScreenDetails?:()=>Promise<{screens:readonly PlacementScreen[]}>};
 if(typeof api.getScreenDetails==='function'){
  const consent=text('button','Bildschirmauswahl erlauben') as HTMLButtonElement,place=text('button','Persönliches Fenster auf Zielbildschirm öffnen') as HTMLButtonElement;
  const pick=document.createElement('select'),label=text('label','Zielbildschirm');pick.id='surface.placement-screen';label.setAttribute('for',pick.id);consent.type=place.type='button';pick.hidden=label.hidden=place.hidden=true;place.disabled=true;
  const hint=text('p','Optional: Bildschirmnamen für die Platzierung dieses Fensters lesen. Ohne Zustimmung bleibt die manuelle Platzierung verfügbar.');hint.setAttribute('aria-live','polite');manual.after(hint,consent,label,pick,place);
  let details:{screens:readonly PlacementScreen[]}|undefined,choices:PlacementScreen[]=[];
  consent.addEventListener('click',async()=>{consent.disabled=true;place.disabled=true;pick.hidden=label.hidden=place.hidden=true;try{
   details=await api.getScreenDetails!();if(o.signal.aborted)return;choices=Array.from(details.screens);pick.replaceChildren(new Option('Bitte wählen',''),...choices.map((s,i)=>new Option(s.label||`Bildschirm ${i+1}`,String(i))));pick.hidden=label.hidden=place.hidden=false;hint.textContent='Zielbildschirm wählen und Fensteröffnung bestätigen.';
  }catch{details=undefined;choices=[];hint.textContent='Keine Bildschirmauswahl verfügbar. Fenster manuell platzieren.';}finally{consent.disabled=false;}},{signal:o.signal});
  pick.addEventListener('change',()=>{place.disabled=!pick.value;},{signal:o.signal});
  place.addEventListener('click',()=>{const s=pick.value===''?undefined:choices[Number(pick.value)];if(!s||!details?.screens.includes(s)){place.disabled=true;hint.textContent='Ziel nicht verfügbar. Bildschirmauswahl erneut erlauben.';return;}
   window.open(manual.href,'_blank',`popup,noopener,left=${s.availLeft},top=${s.availTop},width=${Math.min(1100,s.availWidth)},height=${Math.min(900,s.availHeight)}`);hint.textContent='Fensteröffnung am gewählten Bildschirm angefordert.';
  },{signal:o.signal});
 }
 // This closed text shortcut selects a catalog entry locally. Only the existing
 // separate send button can submit a bounded command to the native owner.
 const intent=document.createElement('form'),input=document.createElement('input'),intentLabel=text('label','Auftrag für den Einrichtungsmonitor'),prepare=text('button','Monitorauftrag vorbereiten')as HTMLButtonElement;
 intent.className='surface-controls';input.id='surface.monitor-intent';input.maxLength=80;input.autocomplete='off';input.placeholder='Einrichtungsstatus anzeigen';intentLabel.setAttribute('for',input.id);prepare.type='submit';intent.append(intentLabel,input,prepare);section.insertBefore(intent,controls);
 const documentText='Zeige das ausgewählte Dokument rechts';
 const hint=text('p',`Rechnung geöffnet? „Aktuellen ERV-Vorgang wählen“, dann die Zielfläche selbst auswählen. Im Textfeld „${documentText}“ eingeben und mit Enter vorbereiten. „Rechts“ meint nur das gewählte Fenster. Für die manuelle Anzeige das Textfeld leeren und die Quelle neu wählen.`);
 hint.id='surface.intent-help';input.setAttribute('aria-describedby',hint.id);intent.before(hint);
 const isDocument=()=>input.value.trim().replace(/\.$/,'').toLowerCase()===documentText.toLowerCase();
 // undefined: manual display; null: text edited, rejected or already submitted.
 let proposal:{route:string;target:string;value:string;generation?:number}|null|undefined;
 let selectedTarget='',selectedDocument='',selectionEpoch=-1;
 const targetBinding=()=>{const opt=targets.selectedOptions[0];if(!opt)return '';const t=validateWorkspaceSurfaceV2(JSON.parse(opt.dataset.surface!));return canonicalJson([t.surfaceId,t.connectionEpoch,t.contextEpoch,t.localGeneration,t.revisionDigest,t.pinned,t.dirty,opt.textContent]);};
 function requireTargetChoice(){if(selectedTarget!==targetBinding())targets.selectedIndex=-1;}
 function currentDocument(){
  const c=o.context.current(),object=c?.primaryObject,target=targets.selectedOptions[0];
  if(c?.moduleId!=='pan.erv'||!object||selectionEpoch!==o.context.epoch()||!surface||surface.localGeneration!==localGeneration||!capability||o.dirty()||choosingCurrentReference)return false;
  if(!target||selectedTarget!==targetBinding()||selectedDocument!==routes.value)return false;
  const peer=validateWorkspaceSurfaceV2(JSON.parse(target.dataset.surface!));
  if(!peer.available||peer.pinned||peer.dirty||peer.surfaceId===surface.surfaceId)return false;
  const matches=[...routes.options].filter(opt=>matchesDocument(validateWorkspaceSurfaceRouteV2(JSON.parse(opt.value)),object));
  return matches.length===1&&matches[0]!.selected;
 }
 function matchesDocument(route:WorkspaceSurfaceRouteV2,object:{objectId:string;revision:number}){
  return route.kind==='DOCUMENT'&&route.objectId===object.objectId&&route.dataRevision===object.revision;
 }
 const staleProposal=()=>say('Text, Ziel oder Quelle geändert. '+(input.value.trim().toLowerCase()==='einrichtungsstatus anzeigen'?'Monitorauftrag':'Auftrag')+' erneut vorbereiten; nichts gesendet.','SURFACE_SELECTION_STALE');
 function selectReference(){selectedDocument=routes.value;selectionEpoch=o.context.epoch();proposal=input.value?null:undefined;}
 for(const control of [input,targets,routes])control.addEventListener('input',()=>{
  if(proposal)say('Auswahl oder Text geändert. Bitte erneut vorbereiten.','SURFACE_INTENT_CHANGED');
  if(control===targets)selectedTarget=targetBinding();
  if(control===routes)selectReference();
  else if(control===input||proposal)proposal=null;
  // A single auto-selected option is not a deliberate choice of window.
  if(control===input){
   intentLabel.textContent=isDocument()?'Auftrag für das ausgewählte Dokument':'Auftrag für den Einrichtungsmonitor';
   prepare.textContent=isDocument()?'Dokumentauftrag vorbereiten':'Monitorauftrag vorbereiten';
   if(isDocument())requireTargetChoice();
  }
 },{signal:o.signal});
 intent.addEventListener('submit',event=>{event.preventDefault();if(!live()||stopped)return;proposal=null;
  if(isDocument()){
   if(!currentDocument()){say('Aktuellen ERV-Vorgang und verfügbare Zielfläche ausdrücklich wählen. Nichts gesendet.','SURFACE_INTENT_UNAVAILABLE');return;}
  }else{
   if(input.value.trim().toLowerCase()!=='einrichtungsstatus anzeigen'){say('Kein passender Monitorauftrag oder Dokumentauftrag. Verwende „Einrichtungsstatus anzeigen“ oder „'+documentText+'“. Keine Anfrage gesendet.','SURFACE_INTENT_UNRECOGNIZED');return;}
   const matches=[...routes.options].filter(opt=>validateWorkspaceSurfaceRouteV2(JSON.parse(opt.value)).kind==='MONITOR');
   if(matches.length!==1||!targets.selectedOptions[0]){say('Monitor oder Zielfläche fehlt. Öffne ein zweites Fenster und aktualisiere die Flächen und Quellen.','SURFACE_INTENT_UNAVAILABLE');return;}
   routes.value=matches[0]!.value;browserPair.sync();
  }
  const destination=targets.selectedOptions[0];if(!destination)return;
  const route=validateWorkspaceSurfaceRouteV2(JSON.parse(routes.value));
  proposal={route:routes.value,target:targetBinding(),value:input.value,...(isDocument()?{generation:localGeneration}:{})};
  say('Noch nicht gesendet: '+route.objectId+' · Quellenrevision '+route.dataRevision+' an '+destination.textContent+'. Prüfe die Auswahl und bestätige mit „Auf Zielfläche anzeigen“.','SURFACE_INTENT_SELECTED',true);
 },{signal:o.signal});
 const history=document.createElement('select'),historyLabel=text('label','Gesendeten Auftrag auswählen');history.id='surface.original';historyLabel.setAttribute('for',history.id);controls.insertBefore(historyLabel,retry);controls.insertBefore(history,retry);retry.disabled=true;
 let readEpoch=0;
 // Reuse only the current authorized target list; never persist window names in command history.
 function labelOriginals(){
  const peers=[...targets.options];for(const option of history.options){const c=originals.get(option.value),target=peers.find(t=>t.value===c?.targetSurfaceId&&JSON.parse(t.dataset.surface!).connectionEpoch===c.targetConnectionEpoch);
   if(!target){option.textContent=option.value;continue;}
   // Start with a distinguishable part of the visible surface ID even on narrow screens with duplicate names.
   const start='surface:'.length;let end=start+4;while(end<target.value.length&&peers.some(t=>t!==target&&t.value.startsWith(target.value.slice(0,end))))end++;
   option.textContent=target.value.slice(start,end)+' · '+target.textContent+' · '+option.value;
  }
 }
 function selectOriginals(){const ids=[...originals.keys()];history.replaceChildren(...ids.map(id=>{const option=text('option',id)as HTMLOptionElement;option.value=id;return option;}));labelOriginals();history.value=ids.at(-1)??'';retry.disabled=!history.value;readEpoch++;}
 function trackOriginal(id:string,c:Readonly<Record<string,unknown>>){originals.set(id,c);if(originals.size>8)originals.delete(originals.keys().next().value!);selectOriginals();remember();}
 function clearDelivery(){delete section.dataset.delivery;delete section.dataset.commandId;delete section.dataset.nativeDenial;delete section.dataset.nativeStatus;}
 function readSelected(){
  const c=originals.get(history.value),epoch=++readEpoch;if(!c||!live()||stopped)return;
  clearDelivery();say('Status des ausgewählten Auftrags wird gelesen …','SURFACE_ORIGINAL_SELECTED');
  void reconcile(c,false,epoch).catch(error=>{if(!live()||stopped||epoch!==readEpoch||history.value!==c.commandId)return;nativeFailure(error,'Status nicht bestätigt. Ergebnis UNKNOWN/verweigert. Kein neuer Versand.','SURFACE_RETRY_DENIED');});
 }
 history.addEventListener('change',readSelected,{signal:o.signal});
 const storage='pan597.surface.v2:'+location.origin+location.pathname;let previous:Record<string,unknown>|null=null;try{const raw=sessionStorage.getItem(storage);if(raw)previous=surfaceRecordV2(JSON.parse(raw));}catch{previous=null;}
 // A live receiver reserves its opt-in before registration. Withdrawing deletes it: no space is needed even at quota.
 const participationKey=storage+':participating';
 const resume=text('button','Dieses Fenster wieder als Anzeige verbinden')as HTMLButtonElement;resume.type='button';resume.hidden=true;section.append(resume);
 resume.addEventListener('click',()=>{if(resume.disabled)return;if(o.dirty()){status.textContent='Ungespeicherten Entwurf zuerst abschließen oder ausdrücklich verwerfen. Anzeige bleibt angehalten.';return;}try{sessionStorage.setItem(participationKey,o.sessionId);}catch{status.textContent='Verbindung nicht begonnen: Browser-Sitzungsspeicher nicht verfügbar.';return;}resume.disabled=true;location.reload();},{signal:o.signal});
 const live=()=>!closed&&!o.signal.aborted&&section.isConnected&&o.main.isConnected;
 const browserPair=createWorkspaceBrowserPairingV1({container:section,signal:o.signal,ready:()=>live()&&!stopped&&!pinned&&!o.dirty()&&!!capability,surfaceId:()=>surface?.surfaceId,selected:()=>validateWorkspaceSurfaceRouteV2(JSON.parse(routes.value)),request:body=>o.context.surfaceTransportV2('browser-pair-v1',body,capability),presentationRequest:body=>o.context.surfaceTransportV2('display-session-v1',body,capability)});
 function say(message:string,state:string,besideSend=false){
  if(!live())return;
  const action=state==='SURFACE_ACCEPT_UNKNOWN'?send:
   state==='SURFACE_SOURCE_READBACK'&&document.activeElement===retry?retry:null;
  if(action)action.after(status);else if(besideSend)send.after(status);else if(status.parentElement===controls)manual.after(status);
  status.textContent=message;section.dataset.state=state;
  // Keep the result with the action, without pulling focus back after navigation.
  if(action&&document.activeElement===action&&status.getBoundingClientRect().bottom>innerHeight){
   const rect=action.getBoundingClientRect();
   if(rect.bottom>0&&rect.top<innerHeight)action.scrollIntoView({block:'start',inline:'nearest'});
  }
 }
 routes.addEventListener('change',()=>browserPair.sync(),{signal:o.signal});
 function syncCurrentReference(){const c=o.context.current();currentReference.disabled=!live()||stopped||!surface||!capability||o.dirty()||c?.moduleId!=='pan.erv'||!c.primaryObject;}
 async function chooseCurrentReference(){
  if(choosingCurrentReference||!live()||stopped)return;
  const captured=o.context.current(),capturedEpoch=o.context.epoch(),capturedGeneration=localGeneration;
  if(!surface||!capability||o.dirty()||captured?.moduleId!=='pan.erv'||!captured.primaryObject){say('Kein aktueller nativer ERV-Vorgang. Erst eine Rechnung in der Fachnavigation öffnen; keine andere Referenz wird geraten.','SURFACE_CURRENT_DOCUMENT_UNAVAILABLE');return;}
  choosingCurrentReference=true;const epoch=referenceEpoch=++catalogEpoch;const current=()=>epoch===catalogEpoch&&live()&&!stopped&&o.context.epoch()===capturedEpoch&&o.context.current()===captured&&localGeneration===capturedGeneration;
  try{
   await stateQueue;
   if(!current())return;const currentCatalog=await call('catalog',{schemaVersion:'pansphaira.workspace-surface/catalog/v2'},'catalog-readback');if(!Array.isArray(currentCatalog.routes))throw Error('SURFACE_RESPONSE_DENIED');const available=currentCatalog.routes.map(validateWorkspaceSurfaceRouteV2);
   if(!current()||o.dirty())return;
   const matches=available.filter(route=>matchesDocument(route,captured.primaryObject!));
   if(matches.length!==1){say('Der aktuelle ERV-Vorgang ist in dieser nativen Revision nicht als Dokumentreferenz verfügbar. Keine andere Rechnung gewählt.','SURFACE_CURRENT_DOCUMENT_UNAVAILABLE');return;}
   const options=available.map(route=>{const option=text('option',route.kind+' · '+route.objectId+' · Datenrevision '+route.dataRevision)as HTMLOptionElement;option.value=JSON.stringify(route);return option;});routes.replaceChildren(...options);routes.value=JSON.stringify(matches[0]!);browserPair.sync();send.disabled=stopped||!targets.options.length||!routes.options.length;
   selectReference();requireTargetChoice();
   say('Aktueller ERV-Vorgang '+captured.primaryObject.objectId+' · Fachversion '+captured.primaryObject.revision+' als Referenz gewählt. Zielfläche und Anzeige separat bestätigen; die Auswahl allein liefert keine Daten.','SURFACE_CURRENT_DOCUMENT_SELECTED');
  }catch{if(current())say('Aktuelle ERV-Referenz nicht nativ bestätigt. Keine automatische Auswahl oder Anzeige.','SURFACE_CURRENT_DOCUMENT_UNAVAILABLE');}
  finally{choosingCurrentReference=false;}
 }
 currentReference.addEventListener('click',()=>{void chooseCurrentReference();},{signal:o.signal});

 async function call(operation:string,body:unknown,schema:string){if(!live())throw Error('SURFACE_BROWSER_RETIRED');const v=surfaceResponseV2(await o.context.surfaceTransportV2(operation,body,capability),schema);if(!live())throw Error('SURFACE_BROWSER_RETIRED');return v;}
 function nativeFailure(error:unknown,message:string,state:string){const e=error as {nativeSurfaceDenied?:unknown;nativeStatus?:unknown;nativeCode?:unknown}|null;if(e?.nativeSurfaceDenied===true&&typeof e.nativeCode==='string'&&/^SURFACE_[A-Z0-9_]{1,80}$/.test(e.nativeCode)&&typeof e.nativeStatus==='number'&&Number.isInteger(e.nativeStatus)&&e.nativeStatus>=400&&e.nativeStatus<500){const staleAccept=state==='SURFACE_ACCEPT_DENIED'&&e.nativeStatus===409&&e.nativeCode==='SURFACE_VIEW_REVISION_STALE';const advice=staleAccept
    ? 'Zielfenster manuell neu laden. Dann hier das Ziel neu auswählen und die Anzeige erneut anfordern.'
    : 'Originalbytes behalten; keine rekonstruierten Preconditions.';
   say('Nativ verweigert: '+e.nativeCode+' (HTTP '+e.nativeStatus+'). Kein Rendernachweis. '+advice,state,staleAccept&&matchMedia('(max-width: 600px)').matches);section.dataset.nativeDenial=e.nativeCode;section.dataset.nativeStatus=String(e.nativeStatus);return;}say(message,state.endsWith('_DENIED')?state.replace(/_DENIED$/,'_UNKNOWN'):state);}
 async function readNames(operation:'list'|'set'='list'){if(!surface||!capability||!live()||stopped)throw Error('SURFACE_BROWSER_RETIRED');const result=validateWorkspaceSurfaceLabelsV1(await o.context.surfaceTransportV2('labels-v1',{schemaVersion:'pansphaira.workspace-surface/labels-command/v1',operation,...(operation==='set'?{label:labelInput.value}:{})},capability));if(!live()||stopped||result.selfSurfaceId!==surface.surfaceId)throw Error('SURFACE_LABEL_RESPONSE_DENIED');const own=result.labels.find(r=>r.surfaceId===surface?.surfaceId);if(!own||own.connectionEpoch!==surface.connectionEpoch)throw Error('SURFACE_LABEL_RESPONSE_DENIED');return{ownLabel:own.label,labels:result.labels};}
 function applyName(name:string){selfLabel=name;section.dataset.label=selfLabel;if(!labelEdited)labelInput.value=selfLabel;saveName.disabled=false;showSurface();}
 async function saveLabel(){const generation=labelEditGeneration,result=await readNames('set');if(generation===labelEditGeneration)labelEdited=false;applyName(result.ownLabel);}
 function remember(){if(!stopped&&surface&&capability)sessionStorage.setItem(storage,JSON.stringify({...capability,sessionId:o.sessionId,localGeneration,pinned,originals:[...originals.values()].slice(-8)}));}
 function showSurface(){if(!surface)return;identity.textContent='Fläche '+(selfLabel?selfLabel+' · ':'')+surface.surfaceId+' · Verbindung '+surface.connectionEpoch+' · lokale Generation '+localGeneration+'. Rolle nur aus authentisierter Session.';section.dataset.surfaceId=surface.surfaceId;section.dataset.connectionEpoch=String(surface.connectionEpoch);section.dataset.localGeneration=String(localGeneration);remember();browserPair.sync();syncCurrentReference();}
 let stateQueue:Promise<void>=Promise.resolve();
 function invalidate(){if(choosingCurrentReference&&referenceEpoch===catalogEpoch)say('Vorgang während der Quellenabfrage gewechselt. Keine Referenz automatisch übernommen; den aktuellen Vorgang erneut ausdrücklich wählen.','SURFACE_CURRENT_DOCUMENT_STALE');catalogEpoch++;analysisAvailability.textContent='';localGeneration++;showSurface();if(!surface||!capability||!live())return;const captured=surface,expected=localGeneration-1,next=localGeneration;stateQueue=stateQueue.then(async()=>{if(!live())return;const v=await call('state',{schemaVersion:'pansphaira.workspace-surface/state/v2',connectionEpoch:captured.connectionEpoch,expectedGeneration:expected,localGeneration:next,pinned,dirty:o.dirty()},'state-readback');surface=validateWorkspaceSurfaceV2(v);showSurface();}).catch(()=>{say('Lokale Änderung schützt DOM/Fokus/Entwurf. Native Generation unbestätigt; keine automatische Anzeige.','SURFACE_STATE_UNCONFIRMED');});}
  async function catalog(){
  const epoch=++catalogEpoch,contextEpoch=o.context.epoch(),current=()=>epoch===catalogEpoch&&contextEpoch===o.context.epoch()&&live()&&!stopped;
  try{
   await stateQueue;if(!surface||!current())return false;
   const listing=await call('list',{schemaVersion:'pansphaira.workspace-surface/list/v2'},'list-readback');if(!current())return false;if(!Array.isArray(listing.surfaces))throw Error('SURFACE_RESPONSE_DENIED');
   const rows=listing.surfaces.map(validateWorkspaceSurfaceV2),labelRead=await readNames();if(!current())return false;
   const c=await call('catalog',{schemaVersion:'pansphaira.workspace-surface/catalog/v2'},'catalog-readback');if(!current())return false;if(!Array.isArray(c.routes))throw Error('SURFACE_RESPONSE_DENIED');
   // Prepare both selects off-DOM. Retain the user's selection as of commit, not request start.
   const confirmed=c.routes.map(validateWorkspaceSurfaceRouteV2),selected=targets.value,chosen=routes.value?validateWorkspaceSurfaceRouteV2(JSON.parse(routes.value)):null;
   const targetOptions=rows.filter(s=>s.surfaceId!==surface!.surfaceId&&s.available).map(s=>{const name=labelRead.labels.find(n=>n.surfaceId===s.surfaceId&&n.connectionEpoch===s.connectionEpoch)?.label;const opt=text('option',(name?name+' · ':'')+s.surfaceId+' · Verbindung '+s.connectionEpoch+(s.pinned?' · gepinnt':'')+(s.dirty?' · Entwurf':''))as HTMLOptionElement;opt.value=s.surfaceId;opt.dataset.surface=JSON.stringify(s);opt.selected=s.surfaceId===selected;return opt;});
   const routeOptions=confirmed.map(r=>{const opt=text('option',r.kind+' · '+r.objectId+' · Datenrevision '+r.dataRevision)as HTMLOptionElement;opt.value=JSON.stringify(r);opt.selected=chosen?.routeId===r.routeId&&chosen.objectId===r.objectId;return opt;});
   targets.replaceChildren(...targetOptions);labelOriginals();routes.replaceChildren(...routeOptions);browserPair.sync();applyName(labelRead.ownLabel);send.disabled=!targetOptions.length||!routeOptions.length;
   // A manual document selection must not follow the same window ID across a reconnect either.
   if(isDocument()||(!input.value&&chosen?.kind==='DOCUMENT'&&selectedTarget))requireTargetChoice();
   analysisAvailability.textContent=confirmed.some(r=>r.kind==='ANALYSIS')?'':document.body.dataset.ownerAnalysisReader==='true'?'Keine Analysequelle für die Zweitfläche freigegeben.':'Keine bestätigte Analysequelle. Der Bestandswert ist unbekannt, nicht null.';
   if(section.dataset.state==='SURFACE_CATALOG_DENIED')say('Flächen und Quellen nativ bestätigt.','SURFACE_READY');return true;
  }catch{if(current()){analysisAvailability.textContent='';send.disabled=true;say('Flächen-/Quellenkatalog nicht bestätigt.','SURFACE_CATALOG_DENIED');}return false;}
 }
 async function verifyDelivery(original:Readonly<Record<string,unknown>>,value:Record<string,unknown>){
  const task=surfaceRecordV2(value.task),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonicalJson(original)))),b=>b.toString(16).padStart(2,'0')).join('');
  if(value.commandId!==original.commandId||canonicalJson(value.originalCommand)!==canonicalJson(original)||value.requestDigest!==digest||task.requestDigest!==digest||task.commandId!==original.commandId||task.schemaVersion!=='pansphaira.workspace-ui-task/readback/v2'||!Number.isSafeInteger(task.revision)||Number(task.revision)<1||task.model!=='NOT_RUN'||task.executionAuthorityGranted!==false||task.personalViewPersistenceProduced!==false||task.businessEffectProduced!==false)throw Error('SURFACE_TASK_BINDING_DENIED');
  if(value.status==='RENDERED'){
   const receipt=surfaceRecordV2(value.render),hash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
   if(task.state!=='COMPLETED'||canonicalJson(task.result)!==canonicalJson(receipt)||receipt.schemaVersion!=='pansphaira.workspace-surface/render-receipt/v2'||receipt.routeId!==original.routeId||receipt.objectId!==original.objectId||receipt.dataRevision!==original.expectedRevision||receipt.surfaceId!==original.targetSurfaceId||receipt.connectionEpoch!==original.targetConnectionEpoch||receipt.localGeneration!==original.targetLocalGeneration||receipt.contextEpoch!==Number(original.targetContextEpoch)+1||!hash(receipt.resultRevision)||!hash(receipt.projectionDigest)||receipt.nativeReadVerified!==true||receipt.clientReportedDomCommit!==true||receipt.physicalPixelSightCertified!==false)throw Error('SURFACE_RENDER_BINDING_DENIED');
  }else{
   const state=['ACCEPTED','DELIVERED','DATA_LOADED'].includes(String(value.status))?'ACCEPTED':value.status;
   if(!['ACCEPTED','OUTCOME_UNCONFIRMED','REVOKED'].includes(String(state))||task.state!==state||task.result!==null||value.render!==null)throw Error('SURFACE_TASK_BINDING_DENIED');
  }
  return task;
 }
 async function reconcile(original:Readonly<Record<string,unknown>>,sameBytes=false,epoch=readEpoch){const value=await call(sameBytes?'accept':'read',sameBytes?original:{schemaVersion:'pansphaira.workspace-surface/read/v2',commandId:original.commandId},'delivery-readback');const task=await verifyDelivery(original,value);
  if(!live()||stopped||epoch!==readEpoch||history.value!==original.commandId)return value;
  const summary=task.state==='COMPLETED'?'Abgeschlossen: Das Zielfenster hat die Anzeige bestätigt.':task.state==='REVOKED'?'Widerrufen.':task.state==='OUTCOME_UNCONFIRMED'?'Ausgang unbestätigt.':'Angenommen. Die Anzeige ist noch nicht bestätigt.';
  section.dataset.commandId=String(value.commandId);section.dataset.delivery=String(value.status);say(summary+' Befehl '+value.commandId+' · Delivery '+value.status+' · Task '+task.state+' · Taskrevision '+task.revision+' · '+original.objectId+' · Quellenrevision '+original.expectedRevision+'. Transportannahme ist kein Renderbeleg.','SURFACE_SOURCE_READBACK');return value;}
 async function receive(raw:unknown){const row=surfaceResponseV2(raw,'delivery-readback'),command=surfaceRecordV2(row.originalCommand),commandId=String(row.commandId);if(!surface||command.targetSurfaceId!==surface.surfaceId||inFlight.has(commandId)||attempted.has(commandId))return;const generation=localGeneration,contextEpoch=o.context.epoch(),matches=()=>live()&&generation===localGeneration&&contextEpoch===o.context.epoch()&&!stopped&&!pinned&&!o.dirty()&&Number.isSafeInteger(command.expiresAtMs)&&Date.now()<Number(command.expiresAtMs)&&command.targetConnectionEpoch===surface?.connectionEpoch&&command.targetLocalGeneration===localGeneration;
  if(!matches()){say('Altes/geschütztes Zielereignis verworfen. DOM, Fokus und Entwurf unverändert.','SURFACE_EVENT_STALE');return;}inFlight.add(commandId);attempted.add(commandId);
  // Rendering adopts a new context. Bind subsequent feedback to that exact frame,
  // not the pre-render context or the historical receipt in the native ledger.
  let feedbackCurrent=matches;
  try{const loaded=await call('load',{schemaVersion:'pansphaira.workspace-surface/load/v2',commandId},'load-readback'),projection=await verifyWorkspaceSurfaceProjectionV2(loaded.projection);if(!matches())return;if(projection.routeId!==command.routeId||projection.objectId!==command.objectId||projection.dataRevision!==command.expectedRevision)throw Error('SURFACE_NATIVE_READ_DRIFT');
   const permit=await call('before-dom',{schemaVersion:'pansphaira.workspace-surface/before-dom/v2',commandId,readToken:loaded.readToken,projectionDigest:projection.projectionDigest,localGeneration:generation},'dom-permit');if(!matches()||permit.projectionDigest!==projection.projectionDigest)return;
   // Last local fence and synchronous actual DOM commit; no await/focus change
   // between validation and renderer. HTTP acceptance alone NEVER reaches ACK.
   const next=validateWorkspaceSurfaceV2(permit.surface);if(!matches())return;o.render(projection);surface=next;showSurface();if(o.main.dataset.surfaceProjectionDigest!==projection.projectionDigest||o.main.dataset.surfaceObjectId!==projection.objectId||!o.main.querySelector('[data-surface-render-v2="true"]'))throw Error('SURFACE_DOM_NOT_COMMITTED');
   const frame=o.main.firstElementChild,renderGeneration=localGeneration,renderEpoch=o.context.epoch();
   feedbackCurrent=()=>live()&&!stopped&&renderGeneration===localGeneration&&renderEpoch===o.context.epoch()&&frame===o.main.firstElementChild;
   const ack=await call('ack',{schemaVersion:'pansphaira.workspace-surface/render-ack/v2',commandId,commitToken:permit.commitToken,projectionDigest:projection.projectionDigest,localGeneration:generation,contextEpoch:next.contextEpoch,domCommitted:true},'delivery-readback');await verifyDelivery(command,ack);const rendered=surfaceRecordV2(ack.render);if(ack.status!=='RENDERED'||rendered.resultRevision!==projection.resultRevision||rendered.projectionDigest!==projection.projectionDigest)throw Error('SURFACE_RENDER_BINDING_DENIED');if(!feedbackCurrent())return;section.dataset.commandId=commandId;section.dataset.delivery=String(ack.status);say('Native Daten tatsächlich im Browser committed; '+ack.status+'. Quellen-/Objekt-/Generationbeleg, keine physische Pixelsicht und keine Fachwirkung.','SURFACE_RENDERED');
  }catch{if(feedbackCurrent())say('Delivery/Render nicht bestätigt. Keine automatische Wiederwirkung; ursprünglichen Befehl getrennt zurücklesen.','SURFACE_OUTCOME_UNCONFIRMED');}finally{inFlight.delete(commandId);}
 }
 async function poll(){if(!live()||stopped||busy)return;busy=true;let feedEpoch:number|undefined;try{await stateQueue;await browserPair.refresh();feedEpoch=o.context.epoch();const feed=await call('events',{schemaVersion:'pansphaira.workspace-surface/events/v2',cursor},'events-readback');if(!Number.isSafeInteger(feed.cursor)||Number(feed.cursor)<0||!Array.isArray(feed.pending)||feed.pending.length>8||!Array.isArray(feed.events)||feed.events.length>16)throw Error('SURFACE_EVENT_BUDGET_DENIED');cursor=Number(feed.cursor);if(feed.outcome==='SNAPSHOT_RESYNC')say('Begrenzte Sequenzlücke: nativen Snapshot statt Eventspekulation konsumiert.','SURFACE_SNAPSHOT_RESYNC');for(const row of feed.pending)await receive(row);}catch(error){const denial=error as {nativeSurfaceDenied?:unknown;nativeStatus?:unknown;nativeCode?:unknown}|null;
   // An old poll's native context rejection must not replace feedback from the new context.
   if(stopped)return;if(feedEpoch!==undefined&&feedEpoch!==o.context.epoch()&&denial?.nativeSurfaceDenied===true&&denial.nativeStatus===409&&denial.nativeCode==='SURFACE_CONTEXT_STALE_DENIED')return;
   say('Ereigniskanal nicht aktuell bestätigt. Verbindungen/Epochen zurücklesen; kein blindes Retry.','SURFACE_CHANNEL_UNCONFIRMED');}finally{busy=false;if(live()&&!stopped)timer=setTimeout(()=>{void poll();},1500);}}
 labelInput.addEventListener('input',()=>{labelEdited=true;labelEditGeneration++;},{signal:o.signal});labelInput.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();saveName.click();}},{signal:o.signal});saveName.addEventListener('click',()=>{if(stopped)return;saveName.disabled=true;void saveLabel().then(()=>say('Fenstername nativ bestätigt. Nur Anzeigemetadaten; Fläche, Epoche und Rechte unverändert.','SURFACE_LABEL_SAVED')).catch(error=>{if(live()&&!stopped)saveName.disabled=false;nativeFailure(error,'Fenstername nicht nativ bestätigt; Eingabe bleibt erhalten.','SURFACE_LABEL_DENIED');});},{signal:o.signal});
 open.addEventListener('click',()=>{window.open(manual.href,'_blank','popup,width=1100,height=900,noopener');say('Fensteröffnung angefordert, nicht als Registrierung oder Rendern bestätigt. Falls kein Fenster erscheint, die stets sichtbare manuelle Route im selben Browserprofil nutzen.','SURFACE_OPEN_REQUESTED');},{signal:o.signal});refresh.addEventListener('click',()=>{void catalog();},{signal:o.signal});pin.addEventListener('change',()=>{pinned=pin.checked;invalidate();say(pinned?'Gepinnt: alte Events ändern weder DOM noch Fokus noch Entwurf.':'Pin lokal gelöst; Native Generation wird neu geprüft.','SURFACE_LOCAL_GUARD');},{signal:o.signal});
 send.addEventListener('click',()=>{if(stopped||!targets.value||!routes.value)return;const chosenTarget=targets.value,chosenRoute=routes.value,shown=proposal;
  const currentProposal=()=>{
   if(shown===undefined)return !input.value;
   if(!shown||shown!==proposal||shown.value!==input.value||shown.route!==routes.value||shown.target!==targetBinding())return false;
   return shown.generation===undefined||shown.generation===localGeneration&&currentDocument()&&section.dataset.state==='SURFACE_INTENT_SELECTED';
  };
  if(!currentProposal()){staleProposal();return;}
  void(async()=>{if(!await catalog()||!live()||stopped)return;if(shown!==proposal||!currentProposal()){if(shown===proposal)proposal=null;staleProposal();return;}if(!surface||!targets.selectedOptions[0]||targets.value!==chosenTarget||routes.value!==chosenRoute){say('Quelle, Revision oder Zielfläche geändert. Bitte neu auswählen; kein Auftrag gesendet.','SURFACE_SELECTION_STALE');return;}const target=validateWorkspaceSurfaceV2(JSON.parse(targets.selectedOptions[0].dataset.surface!)),route=validateWorkspaceSurfaceRouteV2(JSON.parse(routes.value)),id='display:'+Array.from(crypto.getRandomValues(new Uint8Array(16))).map(n=>n.toString(16).padStart(2,'0')).join('');const c=Object.freeze({schemaVersion:'pansphaira.workspace-surface/display-command/v2',commandId:id,sourceSurfaceId:surface.surfaceId,sourceConnectionEpoch:surface.connectionEpoch,sourceContextEpoch:surface.contextEpoch,sourceRevisionDigest:surface.revisionDigest,targetSurfaceId:target.surfaceId,targetConnectionEpoch:target.connectionEpoch,targetContextEpoch:target.contextEpoch,targetRevisionDigest:target.revisionDigest,targetLocalGeneration:target.localGeneration,routeId:route.routeId,objectId:route.objectId,expectedRevision:route.dataRevision,expiresAtMs:Date.now()+60000});if(shown)proposal=null;trackOriginal(id,c);const epoch=readEpoch;clearDelivery();say('Annahme des Auftrags wird geprüft …','SURFACE_ACCEPT_PENDING');try{await reconcile(c,true,epoch);}catch(error){if(epoch===readEpoch&&live()&&!stopped)nativeFailure(error,'Annahmeausgang unbestätigt. Nicht erneut senden. Mit „Ursprünglichen Befehl wiederlesen“ den Status prüfen.','SURFACE_ACCEPT_DENIED');}})().catch(error=>nativeFailure(error,'Annahmeausgang unbestätigt. Originalbytes behalten; keine rekonstruierten Preconditions.','SURFACE_ACCEPT_DENIED'));},{signal:o.signal});
 retry.addEventListener('click',readSelected,{signal:o.signal});back.addEventListener('click',()=>{invalidate();o.returnToWorkspace();},{signal:o.signal});stop.addEventListener('click',()=>{if(stopped||!surface||!capability)return;stopped=true;
  if(o.main.querySelector(':scope > [data-surface-render-v2="true"]')){o.main.replaceChildren(text('p','Empfangene Anzeige in diesem Fenster beendet.'));delete o.main.dataset.surfaceObjectId;delete o.main.dataset.surfaceProjectionDigest;delete document.body.dataset.nativeRevision;o.context.beginTarget();}clearDelivery();
  sessionStorage.removeItem(participationKey);stop.disabled=true;resume.hidden=false;resume.disabled=true;section.querySelector('.work-session-picker')?.remove();saveName.disabled=true;labelInput.disabled=true;browserPair.stop();if(timer)clearTimeout(timer);send.disabled=true;invalidate();void call('revoke',{schemaVersion:'pansphaira.workspace-surface/revoke/v2'},'revoke-readback').then(()=>{say('Fläche nativ widerrufen. Erhaltene Task-/Outboxmarker werden nicht entfernt.','SURFACE_REVOKED');closed=true;if(timer)clearTimeout(timer);}).catch(()=>say('Widerruf unbestätigt; lokale Anzeige gestoppt.','SURFACE_REVOKE_UNKNOWN')).finally(()=>{resume.disabled=false;});},{signal:o.signal});
 const unlisten=o.context.subscribe(c=>{if(c&&surface){invalidate();if(!routes.options.length&&!stopped)void catalog();}syncCurrentReference();});document.body.addEventListener('input',event=>{if(event.target instanceof Node&&!section.contains(event.target)&&o.dirty())invalidate();},{signal:o.signal});
 void(async()=>{if(previous?.sessionId===o.sessionId&&sessionStorage.getItem(participationKey)!==o.sessionId){stopped=true;for(const child of Array.from(section.children))if(child!==heading&&child!==status&&child!==resume)(child as HTMLElement).hidden=true;resume.hidden=false;say('Anzeige in diesem Fenster lokal angehalten. Erneut verbinden lädt den Arbeitsplatz neu; kein früherer Auftrag wird erneut gesendet.','SURFACE_LOCALLY_STOPPED');return;}
  sessionStorage.setItem(participationKey,o.sessionId);
  // A legacy record is not evidence that the authenticated session matches.
  const prior=previous&&typeof previous.sessionId==='string'&&previous.sessionId===o.sessionId&&typeof previous.surfaceId==='string'&&typeof previous.surfaceProof==='string'?previous:null;
  const v=await call('register',{schemaVersion:'pansphaira.workspace-surface/register/v2',previousSurfaceId:prior?.surfaceId??null,previousProof:prior?.surfaceProof??null,localGeneration:typeof prior?.localGeneration==='number'?prior.localGeneration+1:1,pinned:prior?.pinned===true,dirty:o.dirty()},'register-readback');surface=validateWorkspaceSurfaceV2(v);if(typeof v.surfaceProof!=='string'||!/^[a-f0-9]{64}$/.test(v.surfaceProof))throw Error('SURFACE_RESPONSE_DENIED');capability={surfaceId:surface.surfaceId,surfaceProof:v.surfaceProof};localGeneration=surface.localGeneration;pinned=surface.pinned;pin.checked=pinned;if(Array.isArray(previous?.originals))for(const raw of previous.originals.slice(-8)){const c=surfaceRecordV2(raw);if(typeof c.commandId!=='string')continue;
   if(!prior){try{const result=await call('read',{schemaVersion:'pansphaira.workspace-surface/read/v2',commandId:c.commandId},'delivery-readback');await verifyDelivery(c,result);}catch(error){if(error instanceof Error&&error.message==='SURFACE_SERVER_DENIED_403')continue;throw error;}if(!live())return;}
   originals.set(c.commandId,c);}selectOriginals();showSurface();say('Fläche nativ verbunden. Taskannahme, Delivery, Datenread und DOMreceipt bleiben getrennt.','SURFACE_READY');if(history.value)readSelected();namedWorkSessions(section,o.signal,body=>{if(!live()||stopped)throw Error();return o.context.surfaceTransportV2(({create:'state',list:'list',read:'read',run:'accept'} as Record<string,string>)[body.op]!,{schemaVersion:'pansphaira.work-session/v1',...body},capability);});await catalog();void poll();})().catch(()=>say('Native Surfaceverbindung nicht bestätigt. Fachnavigation und Abmelden bleiben unabhängig.','SURFACE_UNAVAILABLE'));
 o.signal.addEventListener('abort',()=>{closed=true;localGeneration++;if(timer)clearTimeout(timer);unlisten();capability=undefined;surface=null;section.remove();},{once:true});return Object.freeze({invalidate,address(body:unknown){
  if(!live()||stopped||!capability)throw Error('WORK_CONTEXT_RETIRED');
  if(body===null)return o.context.surfaceTransportV2('list',{schemaVersion:'pansphaira.work-session/v1',op:'list'},capability);
  const {name,id,selection}=body as {name:string;id:string;selection:string};return o.context.surfaceTransportV2('accept',{schemaVersion:'pansphaira.work-session/named-run/v1',op:'run',name,id,selection},capability);
 },invocationReadCapabilityV1(){if(!live()||stopped||!surface||!capability)return null;return Object.freeze({...capability});},async invocationSnapshotV1(){if(!live()||stopped||pinned||o.dirty())return null;if(!await catalog()||!surface||!capability||!live()||stopped||pinned||o.dirty())return null;return Object.freeze({capability:Object.freeze({...capability}),source:surface,targets:Object.freeze([...targets.options].map(option=>validateWorkspaceSurfaceV2(JSON.parse(option.dataset.surface!)))).filter(target=>target.available&&!target.pinned&&!target.dirty)});},rememberInvocationDeliveryV1(value:unknown){const row=surfaceResponseV2(value,'delivery-readback'),c=surfaceRecordV2(row.originalCommand);if(!surface||c.sourceSurfaceId!==surface.surfaceId||typeof row.commandId!=='string')throw Error('SURFACE_INVOCATION_DELIVERY_DENIED');trackOriginal(row.commandId,Object.freeze({...c}));section.dataset.commandId=row.commandId;section.dataset.delivery=String(row.status);say('Auftrag nativ angenommen; Delivery/Render separat zurücklesen.','SURFACE_SOURCE_READBACK');return true;}});
}
