import {browserWorkspaceStringValuesV1} from "../../contracts/src/browser-shell-plugin-v1.js";
import type { BrowserContextV1, BrowserContextReadV1 } from "../../browser-shell/src/context-owner-v1.js";
import type { BrowserErvReadV1 } from "../../contracts/src/browser-erv-read-v1.js";
export interface WorkspaceViewApiV1 {
  readonly context: () => BrowserContextV1;
  readonly read: () => Promise<BrowserContextReadV1>;
  readonly rememberInvoice: (value: BrowserErvReadV1,signal:AbortSignal) => void;
  readonly invoice: () => BrowserErvReadV1 | null;
  readonly openInvoicePanel: () => void;
}
// Text-only help; capture existing elements on entry, never dispatch or retarget.
export function attachZoneHelp(root:HTMLElement,signal:AbortSignal,title:string,steps:readonly (readonly [string,()=>HTMLElement|null,string])[],relatedZone?:HTMLElement|null){
 const trigger=text('button',title) as HTMLButtonElement,dialog=document.createElement('dialog'),step=text('p',''),next=text('button','Weiter') as HTMLButtonElement,close=text('button','Schließen') as HTMLButtonElement;
 for(const b of [trigger,next,close])b.type='button';trigger.setAttribute('aria-keyshortcuts','?');dialog.setAttribute('aria-label',title);step.setAttribute('aria-current','step');step.setAttribute('aria-live','polite');
 dialog.append(text('h2',title),text('p','? öffnet die Hilfe. Escape schließt sie. Die Einführung sucht, prüft und bestätigt nichts.'),step,next,close);root.prepend(trigger);root.append(dialog);
 let index=0,origin:HTMLElement=trigger,targets:(HTMLElement|null)[]=[];function draw(){const [label,resolve,hint]=steps[index]!,target=targets[index];const usable=target?.isConnected&&target===resolve()&&!target.closest('[hidden],[inert]')&&!target.matches(':disabled');const line=`Schritt ${index+1} von ${steps.length}: ${label}. ${usable?hint:'Dieses Ziel steht in der aktuellen Ansicht nicht zur Verfügung.'}`;if(step.textContent!==line)step.textContent=line;if(next.hidden!==(index===steps.length-1))next.hidden=index===steps.length-1;}
 const observer=new MutationObserver(()=>{if(!dialog.open)return;if(!trigger.getClientRects().length){dialog.close();return;}draw();});function open(from:HTMLElement){if(dialog.open||signal.aborted||trigger.hidden||!trigger.getClientRects().length)return;origin=from;index=0;targets=steps.map(s=>s[1]());draw();dialog.showModal();next.focus();observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','hidden','inert']});}
 trigger.addEventListener('click',()=>open(trigger),{signal});const shortcut=(e:KeyboardEvent)=>{if(e.defaultPrevented||dialog.open||!trigger.getClientRects().length||e.key!=='?'||e.ctrlKey||e.metaKey||e.altKey||!(e.target instanceof HTMLElement)||e.target.closest('input,textarea,select,[contenteditable]'))return;e.preventDefault();open(e.target);};root.addEventListener('keydown',shortcut,{signal});relatedZone?.addEventListener('keydown',shortcut,{signal});next.addEventListener('click',()=>{if(index<steps.length-1)index++;draw();if(next.hidden)close.focus();},{signal});close.addEventListener('click',()=>dialog.close(),{signal});dialog.addEventListener('close',()=>{observer.disconnect();targets=[];if(origin.isConnected&&origin.getClientRects().length)origin.focus();},{signal});signal.addEventListener('abort',()=>{observer.disconnect();dialog.remove();trigger.remove();},{once:true});return {available(on:boolean){trigger.hidden=!on;if(!on&&dialog.open)dialog.close();}};
}
export function taskHistoryRegionV1(){const region=document.createElement('section');region.setAttribute('aria-label','Taskverlauf');region.dataset.workspaceTaskHistory='';region.append(text('h3','Taskverlauf'));return region;}
export function text(tag: string, value: string): HTMLElement {
  const node = document.createElement(tag); node.textContent = value; return node;
}
export function facts(target: HTMLElement, pairs: readonly (readonly [string, string])[]) {
  const list = document.createElement("dl"); list.className = "facts";
  for (const [label, value] of pairs) { list.append(text("dt", label), text("dd", value)); }
  target.append(list);
}
export function readState(target: HTMLElement, backend: string, outcome: string, message: string) {
  target.dataset.backend = backend; target.dataset.outcome = outcome;
  const status = text("p", message); status.className = browserWorkspaceStringValuesV1[203] as string; status.setAttribute("role", browserWorkspaceStringValuesV1[22] as string); target.append(status);
}

// Shared PAN549/PAN604 text-only alternative table. Keep the scroll/focus
// attachment stable when source rows change; unknown values are explicit text.
export function createWorkspaceReadonlyTableV1(target:HTMLElement,caption:string,titles:readonly string[]){
 const scroll=text('div','');scroll.className='analysis-table-scroll';scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label',caption+' — Tabelle lokal horizontal scrollbar');const table=document.createElement('table');table.append(text('caption',caption));const head=document.createElement('thead'),row=document.createElement('tr');for(const title of titles){const th=text('th',title);th.setAttribute('scope','col');row.append(th);}head.append(row);table.append(head);const body=document.createElement('tbody');table.append(body);scroll.append(table);target.append(scroll);
 return Object.freeze({scroll,setRows(rows:readonly {readonly key:string;readonly cells:readonly string[]}[]){const fragment=document.createDocumentFragment();for(const row of rows){if(row.cells.length!==titles.length)throw Error('READONLY_TABLE_SHAPE_DENIED');const tr=document.createElement('tr');tr.dataset.analysisKey=row.key;for(let i=0;i<row.cells.length;i++){const cell=text(i===0?'th':'td',row.cells[i]!);if(i===0)cell.setAttribute('scope','row');if(i===2)cell.setAttribute('data-analysis-value','');tr.append(cell);}fragment.append(tr);}body.replaceChildren(fragment);}});
}

export function deniedMessage(outcome: string): string {
  return outcome === browserWorkspaceStringValuesV1[2] ? "Zugriff verweigert: aktuelle Session, Tenant oder Objektbindung prüfen."
    : outcome === browserWorkspaceStringValuesV1[38] ? "Kontext gewechselt: alte Antwort verworfen."
    : "Backend nicht verfügbar oder Vorgang veraltet. Kein erfolgreicher fachlicher Readback.";
}
