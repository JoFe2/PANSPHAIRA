import {verifyWorkspaceBrowserPairV1,verifyWorkspaceBrowserPairListV1,type WorkspaceBrowserPairV1} from '../../contracts/src/workspace-browser-pairing-v1.js';
import {text} from './api-v1.js';
import type {WorkspaceSurfaceRouteV2} from '../../contracts/src/workspace-surface-v2.js';
// Only the authenticated transport's closed denial identity is safe to display.
// Arbitrary errors may contain credentials; unknown outcomes remain unconfirmed.
export function workspaceDisplayFailureV1(error:unknown):string{
 const e=error as {nativeSurfaceDenied?:unknown;nativeStatus?:unknown;nativeCode?:unknown}|null;
 const denied=e?.nativeSurfaceDenied===true&&Number.isInteger(e.nativeStatus)&&Number(e.nativeStatus)>=400&&Number(e.nativeStatus)<500&&typeof e.nativeCode==='string'&&/^DISPLAY_[A-Z0-9_]{1,80}$/.test(e.nativeCode);
 return (denied?'Native Präsentationsanfrage verweigert · '+e.nativeCode+' · HTTP '+e.nativeStatus+'.':'Ausgang unbestätigt · DISPLAY_OUTCOME_UNCONFIRMED. Verbindung oder native Antwort nicht verlässlich bestätigt.')+' Kein alter Inhalt bleibt angezeigt. Kopplungsstatus prüfen; eigene Anmeldung und aktuelle Referenz prüfen, bevor Sie erneut ausdrücklich bestätigen. Keine automatische Wiederholung einer Freigabe oder Wiederherstellung alter Daten.';
}
// Same SURF lifecycle/transport and existing refresh cadence. No storage,
// clipboard permission, popup placement, extension, session copy or new timer.
export function createWorkspaceBrowserPairingV1(o:{container:HTMLElement;signal:AbortSignal;ready:()=>boolean;surfaceId:()=>string|undefined;selected:()=>WorkspaceSurfaceRouteV2;request:(body:unknown)=>Promise<unknown>;presentationRequest?:(body:unknown)=>Promise<unknown>}){
 let current:WorkspaceBrowserPairV1|null=null,busy=false,retired=false,generation=0;
 const root=document.createElement('section');root.className='surface-browser-pairing';root.dataset.state='PAIR_CONNECTING';root.setAttribute('aria-labelledby','browser-pair.heading');
 const heading=text('h3','Browserprofile beidseitig koppeln');heading.id='browser-pair.heading';
 const intro=text('p','Vorleistung für die Präsentation: Jede Seite braucht eine eigene Anmeldung. Die Kopplung allein zeigt keine Fachdaten und gibt keine Anzeige-, Schreib- oder Audiorechte frei. Zwei Profile sind keine Geräteabnahme.');
 const controls=document.createElement('div');controls.className='surface-pair-controls';
 const offer=text('button','Kopplungscode für Dokument erzeugen')as HTMLButtonElement,confirm=text('button','Empfänger und Referenz bestätigen')as HTMLButtonElement,refreshButton=text('button','Kopplungsstatus prüfen')as HTMLButtonElement,revoke=text('button','Browserkopplung widerrufen')as HTMLButtonElement,claim=text('button','Code prüfen und als Empfänger bestätigen')as HTMLButtonElement;
 for(const b of[offer,confirm,refreshButton,revoke,claim])b.type='button';
 const output=document.createElement('input');output.id='browser-pair.offer-code';output.readOnly=true;output.autocomplete='off';output.setAttribute('aria-describedby','browser-pair.code-help');
 const outputLabel=text('label','Einmaliger Code für das andere Browserprofil');outputLabel.setAttribute('for',output.id);
 const input=document.createElement('input');input.id='browser-pair.receiver-code';input.maxLength=20;input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-describedby','browser-pair.code-help');
 const inputLabel=text('label','Code aus dem anderen Browserprofil');inputLabel.setAttribute('for',input.id);
 const help=text('p','Code exakt übernehmen. Einmalig, kurzlebig und auf fünf Prüfversuche je angemeldeter Session und Minute begrenzt. Danach bestätigt die Quelle ausdrücklich den Empfänger.');help.id='browser-pair.code-help';
 const details=text('p','Noch keine aktuelle Kopplung.');details.className='surface-pair-details';
 const status=text('p','Native Verbindung wird geprüft.');status.setAttribute('role','status');
 const offerHelp=text('p','Keine Dokumentreferenz ausgewählt. Für einen neuen Code unter „Native Referenz“ ein Dokument wählen. Ist dort kein Dokument aufgeführt, kann dieses Profil keinen Code erzeugen. Einen erhaltenen Code können Sie hier auch ohne Dokument eingeben.');offerHelp.id='browser-pair.offer-help';
 controls.append(offerHelp,offer,outputLabel,output,inputLabel,input,claim,confirm,refreshButton,revoke);const profileHelp=text('p','Für ein zweites Profil: Linkadresse kopieren und im anderen Browserprofil öffnen. Dort separat anmelden. Nur die Adresse übertragen, keine Sitzungsdaten. Der Kopplungscode ersetzt die Anmeldung nicht.');profileHelp.id='browser-pair.profile-help';
 const profileLink=document.createElement('a');profileLink.textContent='Arbeitsplatz-Adresse für ein separat angemeldetes Profil';profileLink.href=location.origin+location.pathname;profileLink.target='_blank';profileLink.rel='noopener noreferrer';profileLink.setAttribute('aria-describedby',profileHelp.id);
 root.append(heading,intro,profileHelp,profileLink,controls,help,details,status);o.container.append(root);
 // A distinct PAN606 principal/Origin, never a copied workspace session or kiosk.
 let presentation:Record<string,any>|null=null,displayRead=0,presentationBusy=false,presentationOrigin:string|null=null,frame:HTMLIFrameElement|null=null;
 const display=document.createElement('section');display.className='surface-native-presentation';display.dataset.state='DISPLAY_NONE';
 const displayHeading=text('h4','Begrenzte native Dokumentpräsentation');
 const displayHelp=text('p','Die eingebettete Anzeige hat eine eigene eingeschränkte Session und Origin. Der umgebende Arbeitsbereich bleibt Ihre eigene Anmeldung, kein Kiosk- oder Gerätenachweis. Nur Rechnungskennung, bestätigte Fachversion, Währung, Betrag und nativer Status; keine weiteren Felder, Schreib- oder Audiorechte.');
 const displayControls=document.createElement('div');displayControls.className='surface-pair-controls';
 const displayOffer=text('button','Begrenzte native Dokumentpräsentation freigeben')as HTMLButtonElement,displayConfirm=text('button','Begrenzte Dokumentanzeige als Empfänger bestätigen')as HTMLButtonElement,displayRevoke=text('button','Dokumentpräsentation widerrufen')as HTMLButtonElement;
 for(const button of[displayOffer,displayConfirm,displayRevoke])button.type='button';
 const displayStatus=text('p','Noch keine getrennte Präsentationsfreigabe. Kopplung allein liefert weiterhin keine Fachdaten.');displayStatus.setAttribute('role','status');displayStatus.tabIndex=-1;
 const frameHost=document.createElement('div');frameHost.className='native-display-host';displayControls.append(displayOffer,displayConfirm,displayRevoke);display.append(displayHeading,displayHelp,displayControls,displayStatus,frameHost);root.append(display);
 function dropFrame(){if(frame){frame.src='about:blank';frame.remove();frame=null;}}
 function displayFeedback(message:string,error=false,focus=false){displayStatus.setAttribute('role',error?'alert':'status');displayStatus.setAttribute('aria-live',error?'assertive':'polite');displayStatus.textContent=message;if(focus)displayStatus.focus({preventScroll:true});}
 function clearPresentation(){displayStatus.setAttribute('role','status');displayStatus.setAttribute('aria-live','polite');dropFrame();presentation=null;presentationOrigin=null;display.dataset.state='DISPLAY_NONE';displayStatus.textContent='Keine aktuell bestätigte eingeschränkte Präsentation. Kein Inhalt wird aus Browserstorage wiederhergestellt.';}
 function originV1(value:unknown){if(typeof value!=='string')throw Error('DISPLAY_ORIGIN_DENIED');const u=new URL(value);if(u.origin!==value||u.protocol!=='https:'||u.hostname!==location.hostname||u.origin===location.origin||!u.port)throw Error('DISPLAY_ORIGIN_DENIED');return value;}
 function sessionV1(value:any,origin:string){
  if(!value||value.schemaVersion!=='pansphaira.workspace-display/readback/v1'||!current||value.pairId!==current.pairId||value.sourceSurfaceId!==current.sourceSurfaceId||value.targetSurfaceId!==current.targetSurfaceId||!/^presentation:[a-f0-9]{32}$/.test(value.sessionId)||!['OFFERED','ACTIVE','REVOKED','EXPIRED','UNAVAILABLE'].includes(value.state)||!/^[a-f0-9]{64}$/.test(value.grantDigest)||value.executionAuthorityGranted!==false||value.businessEffectProduced!==false||value.modelAcceptance!==false||value.audioAuthorityGranted!==false||value.physicalDeviceQualified!==false||value.humanPerceptionConfirmed!==false)throw Error('DISPLAY_READBACK_DENIED');
  const g=value.grant;if(!g||g.schemaVersion!=='pansphaira.workspace-display/field-grant/v1'||g.displayOrigin!==origin||g.sourceOrigin!==location.origin||g.workspaceId!==current.scope.workspaceId||g.pairId!==current.pairId||g.pairScopeDigest!==current.scopeDigest||g.sourceSurfaceId!==current.sourceSurfaceId||g.targetSurfaceId!==current.targetSurfaceId||g.objectId!==current.scope.objectId||g.dataRevision!==current.scope.dataRevision||g.dataClass!=='ERV_INVOICE_REFERENCE_MINIMAL'||JSON.stringify(g.fields)!==JSON.stringify(['invoiceId','revision','currency','invoiceAmountMinor','status'])||!Number.isSafeInteger(value.expiresAtMs)||g.expiresAtMs!==value.expiresAtMs)throw Error('DISPLAY_FIELD_GRANT_DENIED');return value as Record<string,any>;
 }
 function syncPresentation(){const available=live()&&o.ready()&&!busy&&!presentationBusy&&current?.state==='PAIRED'&&!!presentationOrigin;displayOffer.disabled=!available||current?.sourceSurfaceId!==o.surfaceId()||!!presentation&&['OFFERED','ACTIVE'].includes(presentation.state);displayConfirm.disabled=!available||current?.targetSurfaceId!==o.surfaceId()||presentation?.state!=='OFFERED';displayRevoke.disabled=!available||!presentation||!['OFFERED','ACTIVE'].includes(presentation.state);}
 function showPresentation(row:Record<string,any>|null,origin:string){if(presentation?.sessionId!==row?.sessionId||row?.state!=='ACTIVE')dropFrame();presentation=row;presentationOrigin=origin;display.dataset.state='DISPLAY_'+(row?.state??'NONE');display.dataset.sessionId=row?.sessionId??'';displayStatus.setAttribute('role','status');displayStatus.setAttribute('aria-live','polite');displayStatus.textContent=row?'Native Präsentation '+row.state+' · Referenz '+row.grant.objectId+' · Datenklasse '+row.grant.dataClass+' · Zielanzeige '+row.renderState+'. Kein physischer oder menschlicher Wahrnehmungsnachweis.':'Beidseitige Kopplung vorhanden; beide Seiten müssen die getrennte Feldprojektion noch ausdrücklich bestätigen.';syncPresentation();}
 async function presentationRaw(operation:string,fields:Record<string,unknown>={}){if(!live()||!o.ready()||!current||!o.presentationRequest)throw Error('DISPLAY_BROWSER_RETIRED');return await o.presentationRequest({schemaVersion:'pansphaira.workspace-display/command/v1',operation,pairId:current.pairId,...fields})as any;}
 // Mutations fence pre-action reads; read sequence fences both stale success and failure.
 async function refreshPresentation(){if(!live()||!o.ready()||busy||presentationBusy)return;if(current?.state!=='PAIRED'){clearPresentation();syncPresentation();return;}const captured=generation,read=++displayRead,pairId=current.pairId;try{const value=await presentationRaw('read');if(!live()||captured!==generation||read!==displayRead||current?.pairId!==pairId)return;const origin=originV1(value.displayOrigin);if(value.schemaVersion!=='pansphaira.workspace-display/status/v1')throw Error('DISPLAY_READBACK_DENIED');showPresentation(value.session===null?null:sessionV1(value.session,origin),origin);}catch(error){if(live()&&captured===generation&&read===displayRead){clearPresentation();displayFeedback(workspaceDisplayFailureV1(error),true);syncPresentation();}}}
 async function runPresentation(operation:string,fields:Record<string,unknown>){if(!live()||!o.ready()||busy||presentationBusy||!current||current.state!=='PAIRED')return;presentationBusy=true;const captured=++generation,pairId=current.pairId;sync();try{const value=await presentationRaw(operation,fields);if(!live()||captured!==generation||current?.pairId!==pairId)return;const origin=originV1(value.displayOrigin),row=sessionV1(value,origin);showPresentation(row,origin);if(operation==='confirm'){
   const launch=value.restrictedLaunch;if(!launch||launch.origin!==origin||typeof launch.ticket!=='string'||!/^[a-f0-9]{64}$/.test(launch.ticket)||current.targetSurfaceId!==o.surfaceId()||row.state!=='ACTIVE')throw Error('DISPLAY_LAUNCH_DENIED');dropFrame();frame=document.createElement('iframe');frame.className='native-display-frame';frame.title='Eingeschränkte native Dokumentpräsentation';frame.referrerPolicy='no-referrer';frame.setAttribute('sandbox','allow-scripts allow-same-origin');frame.setAttribute('allow',"microphone 'none'; camera 'none'; autoplay 'none'");frame.src=origin+'/display/#'+launch.ticket;frameHost.append(frame);
  }displayStatus.focus({preventScroll:true});}catch(error){if(live()&&captured===generation){clearPresentation();displayFeedback(workspaceDisplayFailureV1(error),true,true);}}finally{presentationBusy=false;sync();}}
 displayOffer.addEventListener('click',()=>{if(current)void runPresentation('offer',{scopeDigest:current.scopeDigest,dataClass:'ERV_INVOICE_REFERENCE_MINIMAL',fields:['invoiceId','revision','currency','invoiceAmountMinor','status'],confirmation:'CONFIRM_MINIMAL_NATIVE_PRESENTATION_SOURCE'});},{signal:o.signal});
 displayConfirm.addEventListener('click',()=>{if(presentation)void runPresentation('confirm',{sessionId:presentation.sessionId,grantDigest:presentation.grantDigest,confirmation:'CONFIRM_MINIMAL_NATIVE_PRESENTATION_RECEIVER'});},{signal:o.signal});
 displayRevoke.addEventListener('click',()=>{if(presentation)void runPresentation('revoke',{sessionId:presentation.sessionId});},{signal:o.signal});

 const live=()=>!retired&&!o.signal.aborted&&root.isConnected;
 function sync(){const available=live()&&o.ready()&&!busy&&!presentationBusy;let documentSelected=false;try{documentSelected=o.selected().kind==='DOCUMENT';}catch{/* No selected native route yet. */}offer.disabled=!available||!documentSelected;offerHelp.hidden=documentSelected;input.disabled=!live()||!o.ready();input.readOnly=busy||presentationBusy;claim.disabled=!available;refreshButton.disabled=!available;confirm.disabled=!available||!current||current.sourceSurfaceId!==o.surfaceId()||!['CLAIMED','PAIRED'].includes(current.state);revoke.disabled=!available||!current||current.state==='REVOKED';syncPresentation();}
 function clear(message:string,state='PAIR_UNKNOWN'){generation++;current=null;clearPresentation();output.value='';details.textContent='Keine aktuell bestätigte Kopplung. Kein Inhalt und keine Anzeigeautorität werden aus Browserstorage wiederhergestellt.';status.textContent=message;root.dataset.state=state;delete root.dataset.pairId;sync();}
 function show(row:WorkspaceBrowserPairV1){
  if(!live())return;
  if(current?.pairId!==row.pairId)output.value='';current=row;
  if(row.code!==undefined)output.value=row.code;
  if(row.state!=='OFFERED'||Date.now()>=row.claimExpiresAtMs)output.value='';
  root.dataset.pairId=row.pairId;root.dataset.state='PAIR_'+row.state;
  // Terminal readbacks retain their historical scope; do not keep displaying it.
  const active=row.state==='OFFERED'||row.state==='CLAIMED'||row.state==='PAIRED';
  details.textContent=!active?'Keine aktuelle Freigabe. Die frühere Dokumentreferenz wird nicht mehr angezeigt.':'Referenz '+row.scope.objectId+' · Workspace '+row.scope.workspaceId+' · Quelle '+row.sourceSurfaceId+' · Empfänger '+(row.targetSurfaceId??'noch nicht bestätigt')+' · Scope '+row.scopeDigest+'. Keine Feld- oder Datenklassenfreigabe.';
  const messages:Record<WorkspaceBrowserPairV1['state'],string>={OFFERED:'Code im separat angemeldeten Browserprofil prüfen. Die Quelle bestätigt anschließend den konkreten Empfänger.',CLAIMED:'Empfänger hat bestätigt. Noch keine beidseitige Kopplung: Die Quelle muss Empfänger und Referenz ausdrücklich bestätigen.',PAIRED:'Beidseitige Browserkopplung nativ bestätigt. Noch keine Präsentationssession und keine Fachdatenauslieferung.',REVOKED:'Browserkopplung nativ widerrufen. Der alte Code bleibt verbraucht.',EXPIRED:'Kopplung abgelaufen. Neuer Code und beide Bestätigungen sind erforderlich.',UNAVAILABLE:'Session, Rechte, Quelle oder Verbindung nicht mehr aktuell. Keine alte Kopplung wiederverwenden.'};status.textContent=messages[row.state];sync();void refreshPresentation();
 }
 async function raw(operation:string,fields:Record<string,unknown>={}){if(!live()||!o.ready())throw Error('BROWSER_PAIR_BROWSER_RETIRED');const v=await o.request({schemaVersion:'pansphaira.workspace-surface/browser-pair-command/v1',operation,...fields});if(!live()||!o.ready())throw Error('BROWSER_PAIR_BROWSER_RETIRED');return v;}
 async function refresh(){
  if(!live()||!o.ready()||busy||presentationBusy){sync();return;}const captured=generation;
  try{const rows=await verifyWorkspaceBrowserPairListV1(await raw('list'),location.origin);if(!live()||captured!==generation)return;const row=rows.find(r=>r.pairId===current?.pairId)??rows[0];if(row)show(row);else{if(current){clear('Alte Kopplung nicht mehr nativ vorhanden. Keine Wiederherstellung aus lokalem Zustand.');return;}if(root.dataset.state==='PAIR_UNKNOWN'){sync();return;}root.dataset.state='PAIR_READY';status.textContent='Eigene native Session verbunden. Dokument oben wählen oder einen Code des anderen Profils bestätigen.';sync();}}
  catch{if(live()&&captured===generation)clear('Kopplungsstatus nicht aktuell bestätigt. Keine automatische Wiederholung eines Codes oder einer Bestätigung.');}
 }
 async function run(operation:string,fields:Record<string,unknown>){
  if(!live()||!o.ready()||busy||presentationBusy)return;busy=true;const captured=++generation;sync();
  try{const row=await verifyWorkspaceBrowserPairV1(await raw(operation,fields),location.origin);if(live()&&captured===generation)show(row);}
  catch(error){if(live()&&captured===generation){
   const e=error as {nativeSurfaceDenied?:unknown;nativeCode?:unknown;nativeStatus?:unknown}|null;
   const claimDenied=operation==='claim'&&e?.nativeSurfaceDenied===true;
   if(claimDenied&&e.nativeCode==='SURFACE_BROWSER_PAIR_ATTEMPT_LIMIT_CAPACITY_DENIED'&&e.nativeStatus===429)clear('Prüfversuche begrenzt. Bitte warten und den Code später ausdrücklich prüfen. Keine automatische Wiederholung.');
   else if(claimDenied&&e.nativeCode==='SURFACE_BROWSER_PAIR_CODE_DENIED'&&e.nativeStatus===400)clear('Code nicht angenommen. Bitte den aktuellen Code im anderen Profil prüfen.');
   else clear('Kopplung verweigert oder Ausgang unbestätigt. Code, eigene Anmeldung und aktuellen Scope prüfen; kein blindes Retry.');
  }}
  finally{busy=false;sync();}
 }
 offer.addEventListener('click',()=>{let r:WorkspaceSurfaceRouteV2;try{r=o.selected();if(r.kind!=='DOCUMENT')throw Error('DOCUMENT_REQUIRED');}catch{clear('Oben eine native Dokumentreferenz auswählen; dieser Teilvertrag koppelt keine Analyse- oder Monitoranzeige.');return;}void run('offer',{routeId:r.routeId,objectId:r.objectId,expectedRevision:r.dataRevision});},{signal:o.signal});
 claim.addEventListener('click',()=>{const code=input.value;input.value='';void run('claim',{code,confirmation:'CONFIRM_RECEIVER_PAIRING'});},{signal:o.signal});
 input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();claim.click();}},{signal:o.signal});
 confirm.addEventListener('click',()=>{if(current)void run('confirm',{pairId:current.pairId,targetSurfaceId:current.targetSurfaceId,scopeDigest:current.scopeDigest,confirmation:'CONFIRM_SOURCE_PAIRING'});},{signal:o.signal});
 revoke.addEventListener('click',()=>{if(current){output.value='';input.value='';void run('revoke',{pairId:current.pairId});}},{signal:o.signal});
 refreshButton.addEventListener('click',()=>{void refresh();},{signal:o.signal});
 o.signal.addEventListener('abort',()=>{retired=true;generation++;current=null;dropFrame();input.value='';output.value='';root.remove();},{once:true});sync();
 return Object.freeze({refresh,sync,stop(){clear('Lokale Fläche gestoppt. Kopplung nicht als peer-seitig widerrufen ausgeben, solange kein nativer Readback vorliegt.');retired=true;input.value='';sync();}});
}
