import {registerWorkspaceCardV1} from '../../browser-shell/src/registry-v1.js';
import {buildBrowserDeepLinkV1} from '../../browser-shell/src/deep-link-v1.js';
import {browserWorkspaceStringValuesV1} from "../../contracts/src/browser-shell-plugin-v1.js";
import type { BrowserErvReadV1 } from "../../contracts/src/browser-erv-read-v1.js";
import { validateBrowserErvReadV1 } from "../../contracts/src/browser-erv-read-v1.js";
import type { BrowserShellPluginV1 } from "../../contracts/src/browser-shell-plugin-v1.js";
import type { BrowserShellFactoryV1 } from "../../browser-shell/src/registry-v1.js";
import { attachZoneHelp, text, facts, readState, deniedMessage, type WorkspaceViewApiV1 } from "./api-v1.js";
const el=<K extends keyof HTMLElementTagNameMap>(tag:K)=>document.createElement(tag);
function verifiedInvoice(api:WorkspaceViewApiV1){const v=api.invoice(),c=api.context();return v&&v.tenantId===c.tenantId&&v.invoiceId===c.objectId?v:null;}

export function createErvWorkspaceApiV1(context:WorkspaceViewApiV1['context'],read:WorkspaceViewApiV1['read'],refresh:()=>Promise<void>|undefined,present:(show:boolean)=>void){
  let invoice:BrowserErvReadV1|null=null;
  return Object.freeze({context,read,invoice:()=>invoice,rememberInvoice(value:BrowserErvReadV1,signal:AbortSignal){
    invoice=value;document.body.dataset.nativeRevision=String(value.revision);signal.addEventListener('abort',()=>{if(invoice===value)invoice=null;},{once:true});
  },async openInvoicePanel(){const captured=context();await refresh();if(context()!==captured)return;const fresh=await read();if(context()===captured)present(fresh.outcome===browserWorkspaceStringValuesV1[20]&&!!invoice);}});
}
export const ervPluginV1: BrowserShellPluginV1 = {
  schemaVersion: browserWorkspaceStringValuesV1[52], id: browserWorkspaceStringValuesV1[15] as string, version: "1.0.0", shellVersion: "1.0.0", enabled: true,
  trustBoundary: browserWorkspaceStringValuesV1[39],
  needs: { data: [browserWorkspaceStringValuesV1[160] as string], context: [browserWorkspaceStringValuesV1[8], browserWorkspaceStringValuesV1[16], browserWorkspaceStringValuesV1[5], browserWorkspaceStringValuesV1[3]], rights: [browserWorkspaceStringValuesV1[160] as string], dependencies: [] },
  contributions: [
    { id: browserWorkspaceStringValuesV1[29] as string, kind: "ROUTE", slot: browserWorkspaceStringValuesV1[56], factoryId: null, routeId: browserWorkspaceStringValuesV1[29] as string, path: browserWorkspaceStringValuesV1[42] as string, label: browserWorkspaceStringValuesV1[155] as string },
    { id: browserWorkspaceStringValuesV1[185] as string, kind: browserWorkspaceStringValuesV1[12], slot: browserWorkspaceStringValuesV1[37], factoryId: browserWorkspaceStringValuesV1[185] as string, routeId: browserWorkspaceStringValuesV1[29] as string, path: null, label: browserWorkspaceStringValuesV1[155] as string },
    { id: browserWorkspaceStringValuesV1[30] as string, kind: "VIEW", slot: browserWorkspaceStringValuesV1[17], factoryId: browserWorkspaceStringValuesV1[30] as string, routeId: browserWorkspaceStringValuesV1[29] as string, path: null, label: browserWorkspaceStringValuesV1[67] as string },
    { id: browserWorkspaceStringValuesV1[13] as string, kind: "PANEL", slot: browserWorkspaceStringValuesV1[218], factoryId: browserWorkspaceStringValuesV1[13] as string, routeId: browserWorkspaceStringValuesV1[29], path: null, label: browserWorkspaceStringValuesV1[170] as string },
    { id: browserWorkspaceStringValuesV1[75] as string, kind: browserWorkspaceStringValuesV1[126], slot: browserWorkspaceStringValuesV1[215], factoryId: browserWorkspaceStringValuesV1[75] as string, routeId: browserWorkspaceStringValuesV1[29], path: null, label: "Informationspanel öffnen" },
  ],
};
const euros = (value: number,currency:string) => new Intl.NumberFormat("de-DE",{style:"currency",currency}).format(value/100);
// One synchronous read-only invoice card shared by the canonical view and verified surface projection.
export function createErvRecordCardV1(value:BrowserErvReadV1,heading:HTMLElement):HTMLElement {
    heading.className='erv-workspace-title';
    const header=el('div');header.className='erv-workspace-heading';const symbol=text('span','▤');symbol.className='erv-workspace-symbol';symbol.setAttribute('aria-hidden','true');header.append(symbol,heading,text('p','Aktuelle Eingangsrechnung · '+value.invoiceId));header.lastElementChild!.className='erv-workspace-subtitle';
    const record=el('section');record.className='erv-record-card';record.dataset.invoiceReference=value.invoiceId;record.dataset.nativeRevision=String(value.revision);record.setAttribute('aria-label','Belegkontext und nativer Abgleich');record.append(header);
    const match=text('p',value.varianceMinor===0?'Beträge im nativen Abgleich stimmig':'Betragsabweichung: Bitte den Vorgang klären.');match.className=value.varianceMinor===0?'erv-match':'erv-attention';record.append(match);
    if(value.status!=='RELEASED_LOCAL_SYNTHETIC'){const warnings:Readonly<Record<string,string>>={UNRESOLVED_AMOUNT_DEVIATION:'Betragsabweichung — Klärung erforderlich.',UNRESOLVED_PARTIAL_INVOICE:'Teilrechnung — Klärung erforderlich.',UNRESOLVED_CONFIRMATION_CHANGE_NOT_APPROVED:'Bestätigungsänderung noch nicht freigegeben.'};const warning=text('p',warnings[value.status]??'Prüfstand nicht freigegeben.');warning.className='erv-attention';record.append(warning);}
    const summary=el('section');summary.className='erv-financial-summary';summary.setAttribute('aria-label','Native Beträge der aktuellen Rechnung');for(const[label,amount]of[[browserWorkspaceStringValuesV1[206]as string,value.invoiceAmountMinor],[browserWorkspaceStringValuesV1[161]as string,value.expectedAmountMinor],[browserWorkspaceStringValuesV1[124]as string,value.varianceMinor]]as const){const card=el('div');card.className='erv-value-card';card.dataset.nativeAmountMinor=String(amount);card.dataset.nativeCurrency=value.currency;card.dataset.nativeRevision=String(value.revision);const display=el('dl');display.className='erv-amount';display.append(text('dt',label),text('dd',euros(amount,value.currency)));card.append(display);summary.append(card);}record.append(summary);
    return record;
}
function viewButton(label:string, accessibleLabel:string, view:'PROFILE'|'SOURCES'|'CONTEXT') {
  const button=text('button',label) as HTMLButtonElement;
  button.type='button';button.dataset.workspaceView=view;
  button.setAttribute('aria-label',accessibleLabel);
  if(view!=='CONTEXT')button.className='erv-compact-list-action';
  return button;
}
function attachInvoiceHelp(root:HTMLElement,signal:AbortSignal){
 attachZoneHelp(root,signal,'Hilfe zur Rechnungsprüfung',[
 ['Rechnungsauswahl',()=>document.getElementById('native-invoice-query'),'Im Feld „Vorgangs-ID suchen“ die Rechnung suchen und einen Treffer ausdrücklich auswählen.'],
 ['Prüfansicht',()=>root.querySelector('.erv-record-card'),'In der Belegansicht stehen Rechnungsbetrag, erwarteter Betrag und Abweichung.'],
 ['Ergebnisanzeige',()=>root.querySelector('.erv-source-details'),'Unter „Vorgang & Quelldaten“ stehen die Entscheidung des vorhandenen Prüfers und der fachliche Status.']],document.getElementById('workspace.invoice-search'));
}
export function createErvViewV1(api: WorkspaceViewApiV1): BrowserShellFactoryV1<HTMLElement> {
  return { kind: "VIEW",objectRoute:{defaultObject:browserWorkspaceStringValuesV1[94],taskLabel:'Rechnung',readPath(id,revision){const q=new URLSearchParams({objectId:id});if(revision!==null)q.set('revision',String(revision));return '/workspace/erv?'+q;}},currentObject(){const v=verifiedInvoice(api);return v?{objectId:v.invoiceId,revision:v.revision}:null;}, async render({ target, signal }) {
    target.append(text("h1", browserWorkspaceStringValuesV1[67] as string)); readState(target, "erv", browserWorkspaceStringValuesV1[26] as string, "Fachlicher Readback aus dem führenden nativen Speicher wird geladen …");
    const response = await api.read(); if (signal.aborted) return;
    target.replaceChildren(text("h1", browserWorkspaceStringValuesV1[67] as string));
    if (response.outcome !== browserWorkspaceStringValuesV1[20]) { readState(target, "erv", response.outcome, response.outcome==='BACKEND_UNAVAILABLE'&&document.body.dataset.ervSourceUnconfigured==='true'?'Keine Rechnungsquelle angebunden. Ohne aktuellen Beleg ist keine persönliche Kartenvorschau möglich.':deniedMessage(response.outcome)); return; }
    const value = validateBrowserErvReadV1(response.value);
    if (value.tenantId !== api.context().tenantId || value.invoiceId !== api.context().objectId) throw new Error("ERV_CURRENT_CONTEXT_DENIED");
    api.rememberInvoice(value,signal);
    target.classList.add('erv-workspace');const heading=target.querySelector('h1')!;
    const template=document.getElementById('workspace.invoice-banner-template')as HTMLTemplateElement|null;if(template)target.append(template.content.cloneNode(true));
    const work=el('div');work.className='erv-review-layout';
    const record=createErvRecordCardV1(value,heading);work.append(record);
    const decision=el('div');decision.className='erv-decision-slot';work.append(decision);
    const documentCard=el('section');documentCard.className='erv-document-card';documentCard.dataset.invoiceReference=value.invoiceId;documentCard.dataset.nativeRevision=String(value.revision);documentCard.setAttribute('aria-label','Aktuelle native Belegbezüge');const references=el('div');references.className='erv-document-references';references.append(text('p','Keine bestätigten Belegbezüge im aktuellen Lesestand.'));documentCard.append(text('h2','Belege & Mengen'),references);
    const quantities=el('dl');quantities.className='erv-quantity-summary';for(const[label,quantity]of[['Bestellt',value.orderedQuantity],['Angenommen',value.acceptedQuantity],['Berechnet',value.invoicedQuantity]]as const){const item=el('div'),amount=text('dd',new Intl.NumberFormat('de-DE').format(quantity)+' '),unit=text('span','Einheit nicht bestätigt');unit.className='erv-quantity-unit';amount.append(unit);item.append(text('dt',label),amount);quantities.append(item);}const linked=text('p','');linked.className='erv-linked-reference visually-hidden';linked.hidden=true;documentCard.append(quantities,linked);work.append(documentCard);
    const source=el('details');source.className='erv-source-details';source.dataset.workspaceSourceDetails='';const sourceSummary=text('summary','Vorgang & Quelldaten'),sourceIdentity=text('span',value.invoiceId);sourceIdentity.className='erv-source-identity';sourceSummary.append(sourceIdentity);source.append(sourceSummary);const sourceFacts=el('div');facts(sourceFacts,[['Rechnung / Vorgang',value.invoiceId],['Native Objektversion',String(value.revision)],['Bestellt / angenommen / berechnet',[value.orderedQuantity,value.acceptedQuantity,value.invoicedQuantity].join(' / ')],['Entscheidung des vorhandenen Prüfers',value.decisionOutcome],['Fachlicher Status',value.status]]);source.append(sourceFacts,text('p','Lokaler synthetischer Fall im vorhandenen führenden SQLite-Ziel. Keine externe Fiskal-/Archiv-/FiBuqualifikation; keine Buchungs- oder Zahlungsrechte.'));
    const support=el('section');support.className='erv-support-card';support.setAttribute('aria-label','Quellen und Nachvollziehbarkeit');support.append(text('h2','Quelle & Nachvollziehbarkeit'),text('p','Beleg im führenden Speicher gelesen.'),text('p','Nur lesen · keine Buchung oder Zahlung'),source);const readback=el('details');readback.className='erv-readback-details';readback.append(text('summary','Datenherkunft & Lesestatus'));readState(readback,'erv',browserWorkspaceStringValuesV1[20]as string,'Echter fachlicher Readback empfangen — nur lesen, keine Buchung und kein Zahlungsauftrag.');support.append(readback);work.append(support);
    const view=el('section');view.className='erv-view-card';view.append(text('h2','Deine Arbeitsansicht'),text('p','Persönliche Ansicht — Änderungen erst bestätigen.'));const edit=viewButton('Ansicht anpassen','Arbeitsansicht im vorhandenen Editor bearbeiten','PROFILE');const viewSource=viewButton('Belegquellen recherchieren','Vorhandene Belegquellen über Arbeitsansichtskarte recherchieren','SOURCES');view.append(edit,viewSource);work.append(view);
    const context=el('section');context.className='erv-context-card';const scenery=document.createElementNS('http://www.w3.org/2000/svg','svg'),sceneryUse=document.createElementNS('http://www.w3.org/2000/svg','use');scenery.classList.add('erv-context-scenery');scenery.setAttribute('viewBox','0 0 360 118');scenery.setAttribute('preserveAspectRatio','xMidYMid slice');scenery.setAttribute('aria-hidden','true');sceneryUse.setAttribute('href','#workspace.reference-mountain');scenery.append(sceneryUse);context.append(scenery);context.append(text('h2','Dein Kontext'),text('p','Klarer Kontext. Sicherer nächster Schritt.'));const inspect=viewButton('Auswahl & Rechte','Aktuelle native Auswahl und Berechtigungen im Kontextbereich prüfen','CONTEXT');context.append(inspect);work.append(context);
    const actions=el('section');actions.className='erv-worktools-card';actions.append(text('h2','Vorgangsaktionen'),text('p','Vorhandene Wege zum aktuellen Beleg.'));const info=text('button','Beleginformationen öffnen')as HTMLButtonElement;info.type='button';info.setAttribute('aria-label','Aktuelle Beleginformationen im vorhandenen Panel öffnen');info.addEventListener('click',()=>api.openInvoicePanel(),{signal});info.className='erv-compact-list-action';const provenance=viewButton('Quelldaten ansehen','Vorhandene Quelldaten über kompakte Vorgangsliste öffnen','SOURCES');actions.append(info,provenance);work.append(actions);for(const[node,id,label,role,required]of[[record,'pan.erv.summary','Beleg und Beträge','summary',true],[decision,'pan.erv.decision','Native Prüfung','decision',true],[documentCard,'pan.erv.references','Belege und Mengen','references',true],[support,'pan.erv.provenance','Quelle und Nachvollziehbarkeit','provenance',true],[view,'pan.erv.personal-view','Deine Arbeitsansicht','view',false],[context,'pan.erv.context','Aktueller Kontext','context',true],[actions,'pan.erv.actions','Vorgangsaktionen','actions',true]]as const)registerWorkspaceCardV1(node,{id,label,role,required},signal);target.append(work);attachInvoiceHelp(target,signal);
  } };
}
export function createErvPanelV1(api: WorkspaceViewApiV1): BrowserShellFactoryV1<HTMLElement> {
  return { kind: "PANEL", available:()=>!!verifiedInvoice(api), render({ target }) {
    const value = api.invoice(); if (!value || value.invoiceId !== api.context().objectId || value.tenantId !== api.context().tenantId) throw new Error("ERV_PANEL_CURRENT_CONTEXT_DENIED");
    target.replaceChildren(text("h2", browserWorkspaceStringValuesV1[170] as string));
    facts(target, [["Vorgang", value.invoiceId], ["Objektversion", String(value.revision)], ["Führender Speicher", value.leadingStore], ["Bestätigungsdigest", value.confirmationDigest], ["Quellbelegdigest", value.invoiceSourceSha256]]);
  } };
}
export function createErvActionV1(api: WorkspaceViewApiV1): BrowserShellFactoryV1<HTMLElement> {
  return { kind: browserWorkspaceStringValuesV1[126], available:()=>!!verifiedInvoice(api), render({ target, signal }) {
    const button = text(browserWorkspaceStringValuesV1[1] as string, "Informationspanel zum aktuellen Vorgang öffnen") as HTMLButtonElement;
    button.type = browserWorkspaceStringValuesV1[1]; button.addEventListener("click", () => api.openInvoicePanel(), { signal }); target.append(button);
    const v=verifiedInvoice(api);if(!v)throw Error('ERV_ACTION_CURRENT_CONTEXT_DENIED');const c=api.context(),anchor=text('a','Deep Link zum aktuellen Rechnungsvorgang') as HTMLAnchorElement;
    anchor.href=buildBrowserDeepLinkV1({path:browserWorkspaceStringValuesV1[42],tenantId:c.tenantId,sessionId:c.sessionId,objectId:v.invoiceId,revision:v.revision});target.append(anchor);
  } };
}
