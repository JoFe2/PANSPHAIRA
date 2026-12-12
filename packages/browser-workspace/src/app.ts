import {composeWorkspaceNavigationV1,workspaceNavigationPresentationV1} from './workspace-navigation-presentation-v1.js';
import {browserWorkspaceStringValuesV1} from "../../contracts/src/browser-shell-plugin-v1.js";
import { createBrowserContextOwnerV1, type BrowserContextV1 } from "../../browser-shell/src/context-owner-v1.js";
import { createBrowserShellRegistryV1, type BrowserShellFactoryV1 } from "../../browser-shell/src/registry-v1.js";
import { parseBrowserDeepLinkV1, buildBrowserDeepLinkV1, type BrowserDeepLinkV1 } from "../../browser-shell/src/deep-link-v1.js";
import { setupPluginV1, createSetupViewV1 } from "./plugin-setup-v1.js";
import { createErvWorkspaceApiV1, ervPluginV1, createErvViewV1, createErvPanelV1, createErvActionV1 } from "./plugin-erv-v1.js";
import { configurationDraftPluginV1, createConfigurationDraftViewV1 } from "./plugin-configuration-draft-v1.js";
import { text } from "./api-v1.js";
import { createWorkspaceProfileEditorV1 } from "./profile-editor-v1.js";
import type { BrowserProfileReadV1 } from "../../contracts/src/browser-profile-v1.js";
import { createWorkspaceNotificationsV1 } from "./notifications-v1.js";
import {knowledgePluginV1} from "./plugin-knowledge-v1.js";
import {routePanelV1,composeWorkspaceViewsV1,diagnosticPluginsV1,diagnosticFailingViewV1} from "./plugin-diagnostics-v1.js";
import { createWorkspaceContextSelectionV1 } from "./context-selection-v1.js";
import type { createWorkspaceModuleViewEditorV1 } from "./module-view-editor-v1.js";
import type {WorkspaceDirtyDraftV1,WorkspaceNavigationDriverV1} from './workspace-dirty-draft-v1.js';
import type {WorkspaceNavigationNativeReadbackV1} from '../../contracts/src/workspace-invoice-navigation-v1.js';
import type {WorkspaceNativeNavigationFrameV1} from './workspace-invoice-navigation-v1.js';

const workspaceFlags = () => document.body.dataset;
const byId = (id: string) => document.getElementById(id);
const element = (id: string): HTMLElement => { const node = byId(id); if (!node) throw new Error("SHELL_SLOT_MISSING"); return node; };
async function start() {
  const scope = /^\/t\/([a-z0-9][a-z0-9-]{0,63})\/workspace$/.exec(location.pathname); if (!scope) throw new Error("WORKSPACE_ROUTE_DENIED");
  const base = "/t/" + scope[1]; const main = element(browserWorkspaceStringValuesV1[17] as string); const panel = element(browserWorkspaceStringValuesV1[218] as string); const actions = element(browserWorkspaceStringValuesV1[215] as string); const nav = element(browserWorkspaceStringValuesV1[37] as string); const widget = element(browserWorkspaceStringValuesV1[119] as string);
  const lifetime = new AbortController(); let link: BrowserDeepLinkV1 | null = null;let currentObjectId:string|null=null;
  nav.addEventListener('focusin',event=>{const item=event.target instanceof Element?event.target.closest<HTMLElement>('.workspace-nav-item'):null;if(item?.parentElement===nav)item.scrollIntoView({block:'nearest',inline:'nearest'});},{signal:lifetime.signal});

  const taskMode=element('workspace.mode-task')as HTMLButtonElement,assistantMode=element('workspace.mode-assistant')as HTMLButtonElement;workspaceFlags().mobileWorkArea='TASK';assistantMode.disabled=true;
  function mobileArea(area:'TASK'|'ASSISTANT',focus=true){if(area==='ASSISTANT'&&!byId('shell.agent-panel'))area='TASK';workspaceFlags().mobileWorkArea=area;taskMode.setAttribute('aria-pressed',String(area==='TASK'));assistantMode.setAttribute('aria-pressed',String(area==='ASSISTANT'));if(!focus)return;if(area==='TASK'&&!main.hidden)main.focus({preventScroll:true});else byId('shell.agent-panel')?.querySelector<HTMLElement>('.agent-title')?.focus({preventScroll:true});}
  taskMode.addEventListener('click',()=>mobileArea('TASK'),{signal:lifetime.signal});assistantMode.addEventListener('click',()=>mobileArea('ASSISTANT'),{signal:lifetime.signal});
  let profileEditor: Awaited<ReturnType<typeof createWorkspaceProfileEditorV1>> | null = null;
  let presentation: BrowserProfileReadV1 | null = null; let panelEpoch = 0;
  let notifications: ReturnType<typeof createWorkspaceNotificationsV1> | null = null;
  let navigation:WorkspaceNavigationDriverV1|null=null,targetTransition=false,acceptedHash=location.hash||browserWorkspaceStringValuesV1[90] as string;
  let surfacesV2:ReturnType<typeof import('./workspace-surfaces-v2.js').createWorkspaceSurfacesV2>|null=null;
  const draftOwners=new Set<WorkspaceDirtyDraftV1>();
  const canvas = element("profile.canvas");
  const assistantHost=element('workspace.assistant-host');
  // Shared helpers: one definition per repeated emitted sequence (size-only dedup; identical behavior).
  const navButton = (path?: string) => [...nav.querySelectorAll<HTMLButtonElement>('button[data-workspace-module]')].find(e => e.dataset.workspaceModule === path);
  function notice(msg: string) { canvas.append(text('p', msg)); }
  function openDetails(id: string) { const d = element(id) as HTMLDetailsElement; d.open = true; d.querySelector<HTMLElement>('summary')?.focus(); }
  function denyNotice(heading: string, message: string) { main.hidden = false; main.replaceChildren(text('h1', heading), text('p', message)); }
  async function renderNavContributions(activation: { live: () => boolean }): Promise<boolean> {
    for (const c of registry.contributions()) if (c.kind === browserWorkspaceStringValuesV1[12]) {
      const rendered = await registry.render(c.id, nav); if (!activation.live() || rendered.outcome === browserWorkspaceStringValuesV1[120]) return false;
    }
    composeReferenceModules(); syncWorkspaceNavigation(); return true;
  }
  function fitAssistantDock(){if(lifetime.signal.aborted)return;const root=assistantHost.querySelector<HTMLElement>('[id="shell.agent-panel"]'),visible=!!root?.getClientRects().length;
    // Project the existing owned information slot; never clone it or create a second owner.
    if(visible&&!panel.hidden&&panel.parentElement!==assistantHost)assistantHost.append(panel);
    else if(!visible&&panel.parentElement===assistantHost){const order=presentation?.profile.items??[],index=order.findIndex(item=>cards.get(item.id)===panel),next=order.slice(index+1).map(item=>cards.get(item.id)).find(node=>node?.parentElement===canvas);canvas.insertBefore(panel,next??null);}
    // The assistant aligns with the workspace, not the invoice below its heading/tabs.
    if(!visible||!root)return;if(assistantHost.style.getPropertyValue('--workspace-assistant-offset')!=='0px')assistantHost.style.setProperty('--workspace-assistant-offset','0px');
    const available=Math.max(180,window.innerHeight-Math.max(0,root.getBoundingClientRect().top)-12),chrome=Math.ceil(((root.querySelector<HTMLElement>('.agent-header')?.getBoundingClientRect().height??0)+(root.querySelector<HTMLElement>('.agent-integrated-composer')?.getBoundingClientRect().height??0))/(parseFloat(getComputedStyle(root).zoom)||1))+30,height=Math.floor(Math.max(available,chrome))+'px';if(assistantHost.style.getPropertyValue('--workspace-assistant-height')!==height)assistantHost.style.setProperty('--workspace-assistant-height',height);
  }
  const dockObserver=new ResizeObserver(()=>requestAnimationFrame(fitAssistantDock));for(const e of [document.querySelector('.product-header'),document.querySelector('.workspace-module-strip'),document.querySelector('.workspace-workarea')])if(e)dockObserver.observe(e);window.addEventListener('resize',()=>requestAnimationFrame(fitAssistantDock),{signal:lifetime.signal});window.addEventListener('scroll',()=>requestAnimationFrame(fitAssistantDock),{passive:true,signal:lifetime.signal});lifetime.signal.addEventListener('abort',()=>dockObserver.disconnect(),{once:true}); const boundary = element(browserWorkspaceStringValuesV1[113] as string);
  const cards=new Map([...canvas.children].filter((node):node is HTMLElement=>node instanceof HTMLElement&&!!node.id).map(node=>[node.dataset.profileContribution??node.id,node]));
  const selectedPanel=()=>routePanelV1(registry,link?.path);
  async function renderPanel() {
    const epoch = ++panelEpoch;
    const visible = presentation?.effectiveItems.some(i => i.id === browserWorkspaceStringValuesV1[13] && i.visible);
    const panelId=selectedPanel();
    if (!visible || !panelId) { panel.hidden = true; panel.replaceChildren(); return; }
    panel.hidden = false;
    const result = await registry.render(panelId, panel);
    if (epoch !== panelEpoch || panelId!==selectedPanel()) return;
    if (result.outcome !== browserWorkspaceStringValuesV1[118]) { panel.hidden = true; panel.replaceChildren(); }
    fitAssistantDock();
  }
  function applyPresentation(value: BrowserProfileReadV1) {
    const configurationFocus = configurationEnabled && document.activeElement instanceof HTMLElement && document.activeElement.closest(".configuration-draft") ? document.activeElement : null;
    presentation = value;
    const protectedCompositionOwner=value.catalog.some(c=>c.id==='pan.setup.navigation'&&c.state==='AVAILABLE');
    for (const [id, node] of cards) {
      const item = value.effectiveItems.find(i => i.id === id);
      node.classList.remove("profile-compact", "profile-regular", "profile-large");
      if (item) node.classList.add("profile-" + item.size);
      node.hidden = !item?.visible || (node===panel && !selectedPanel());
      if(protectedCompositionOwner&&['shell.main','shell.widgets','pan.workspace.boundary'].includes(id))node.hidden=false;
    }
    // MAIN is the stable native analysis attachment. Reorder the other cards
    // around it, and do not manufacture removal/reinsert records for an
    // unchanged profile. Permanent retirement of genuinely removed roots stays.
    let next: ChildNode | null = null;
    for (const item of [...value.profile.items].reverse()) {
      const card = cards.get(item.id); if (!card) continue;
      if(card===panel&&panel.parentElement===assistantHost)continue;
      if (card !== main && (card.parentNode !== canvas || card.nextSibling !== next)) canvas.insertBefore(card, next);
      next = card;
    }
    const size = value.effectiveItems.find(i => i.id === browserWorkspaceStringValuesV1[13])?.size ?? browserWorkspaceStringValuesV1[14];
    canvas.classList.remove("panel-compact", "panel-regular", "panel-large"); canvas.classList.add("panel-" + size);
    canvas.classList.toggle(browserWorkspaceStringValuesV1[187] as string, !panel.hidden);
    void renderPanel();
    if (configurationFocus?.isConnected && !main.hidden) configurationFocus.focus({ preventScroll: true });
  }
  const skip = document.querySelector<HTMLAnchorElement>(".skip-link"); if (!skip) throw new Error("SHELL_SKIP_LINK_MISSING");
  skip.addEventListener("click", event => { event.preventDefault(); if (main.hidden) element(browserWorkspaceStringValuesV1[199] as string).querySelector<HTMLButtonElement>(browserWorkspaceStringValuesV1[1] as string)?.focus(); else main.focus(); }, { signal: lifetime.signal });
  async function get(path: string, signal?: AbortSignal) {
    const response = await fetch(base + path, { credentials: browserWorkspaceStringValuesV1[6], cache: browserWorkspaceStringValuesV1[7], ...(signal ? { signal } : {}) });
    return { status: response.status, value: response.status === 200 ? await response.json() as unknown : null };
  }
  const bootstrap = await get(browserWorkspaceStringValuesV1[18] as string); if (bootstrap.status !== 200) throw new Error("WORKSPACE_SESSION_DENIED");
  const owner = createBrowserContextOwnerV1({ initialContext: bootstrap.value as BrowserContextV1, async readBackend(context, signal) {
    const expected = link; const fresh = await get(browserWorkspaceStringValuesV1[18] as string, signal);
    const current = fresh.value as BrowserContextV1 | null;
    if (fresh.status !== 200 || current?.tenantId !== context.tenantId || current.sessionId !== context.sessionId) return { status: 401, value: null };
    const path=context.objectId===null?'/api/status':registry.routeSlots(expected?.path,'VIEW')[0]?.objectRoute?.readPath?.(context.objectId,expected?.revision??null);
    if(!path)return {status:403,value:null};
    const response=await get(path,signal);
    const after = await get(browserWorkspaceStringValuesV1[18] as string, signal); const binding = after.value as BrowserContextV1 | null;
    if (after.status !== 200 || binding?.tenantId !== context.tenantId || binding.sessionId !== context.sessionId) return { status: 401, value: null };
    return response;
  } });
  const contextSelection = workspaceFlags().ownerContextSelection === "true"
    ? createWorkspaceContextSelectionV1({ root: element("shell.context-selection"), base, context: owner.context, signal: lifetime.signal }) : null;
  if(workspaceFlags().ownerAdministration==='true'&&workspaceFlags().ownerAgentRuns!=='true'&&contextSelection)void import(base+'/workspace/administration/app.js').then(async module=>{if(!lifetime.signal.aborted){await module.mountWorkspaceAdministrationManualPanelV1({
    ...(workspaceFlags().ownerSurfacesV2==='true'?{work:(v:unknown)=>surfacesV2?.address(v),showMonitorArea:()=>!!surfacesV2&&(mobileArea('TASK',false),true)}:{}),container:element("workspace.assistant-host"),context:contextSelection,signal:lifetime.signal});if(!lifetime.signal.aborted)assistantMode.disabled=!byId('shell.agent-panel');syncWorkspaceNavigation();}}).catch(()=>{if(!lifetime.signal.aborted)notice('Gemeinsames Manuellpanel nicht verfügbar; Einrichtung, Fachnavigation und Abmelden bleiben unabhängig.');});
  let moduleViewEditor: ReturnType<typeof createWorkspaceModuleViewEditorV1> | null = null;
  let workspaceArea='TASK';
  function composeReferenceModules(){composeWorkspaceNavigationV1(nav);}
  function syncWorkspaceNavigation(){requestAnimationFrame(fitAssistantDock);for(const a of document.querySelectorAll<HTMLAnchorElement>('a[data-workspace-module-link]')){const path=a.dataset.workspaceModuleLink,b=navButton(path);a.hidden=!b||b.disabled||b.hidden||lifetime.signal.aborted;if(path===link?.path)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
    for(const b of document.querySelectorAll<HTMLButtonElement>('button[data-workspace-module-action]')){const target=navButton(b.dataset.workspaceModuleAction),available=!lifetime.signal.aborted&&!!target&&!target.disabled;b.hidden=!!target?.hidden;b.disabled=!available;const hint=b.querySelector('small');if(hint)hint.textContent=available?'Nur lesen':'Noch nicht angebunden';b.setAttribute('aria-label',available?'Vorhandene gebundene Bestandsanalyse über die Seitenleiste öffnen':'BI — Noch nicht angebunden');if(available&&b.dataset.workspaceModuleAction===link?.path)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
    const live=!lifetime.signal.aborted,hasSource=!!main.querySelector('[data-workspace-source-details]'),hasAssistant=!!byId('shell.agent-panel'),hasPersonalView=!!moduleViewEditor?.frame()||!!profileEditor;const sessionLabel=byId('workspace.session-label'),sessionState=byId('workspace.session-state');if(sessionLabel&&sessionState){if(!live){sessionLabel.textContent='Sitzung beendet';sessionState.textContent='Abgemeldet';}else{try{sessionLabel.textContent='Mandant '+owner.context().tenantId;sessionState.textContent='Geschützte Sitzung';}catch{sessionLabel.textContent='Lokale Sitzung';sessionState.textContent='Nicht bestätigt';}}}
    for(const b of document.querySelectorAll<HTMLButtonElement>('button[data-workspace-view]')){const key=b.dataset.workspaceView;b.disabled=!live||(key==='ASSISTANT'?!hasAssistant||assistantMode.disabled:key==='PROFILE'?!hasPersonalView:key==='SOURCES'?!hasSource:key==='CONTEXT'?!contextSelection:main.hidden);b.setAttribute('aria-pressed',String(key===workspaceArea));if(b.closest('.workspace-module-tools'))b.hidden=key==='ASSISTANT'?!hasAssistant:key==='PROFILE'?!hasPersonalView:!hasSource;if(key==='CONTEXT'){const card=b.closest<HTMLElement>('.erv-context-card');if(card)card.hidden=!contextSelection;}if(b.dataset.referenceModule==='agent'){const s=b.querySelector('.nav-binding-state');if(s)s.textContent=hasAssistant?'Lokal':'Noch nicht angebunden';}}
    const label=byId('workspace.sidebar-context'),object=byId('workspace.sidebar-object');if(label)label.textContent=element('workspace.section-name').textContent;if(object)object.textContent=currentObjectId??'Bereich ohne ausgewählten Beleg';
  }
  document.addEventListener('click',event=>{const moduleAction=(event.target as Element|null)?.closest<HTMLButtonElement>('button[data-workspace-module-action]');if(moduleAction){if(moduleAction.disabled||lifetime.signal.aborted)return;const target=navButton(moduleAction.dataset.workspaceModuleAction);if(target&&!target.disabled)target.click();return;}const b=(event.target as Element|null)?.closest<HTMLButtonElement>('button[data-workspace-view]');if(!b||b.disabled||lifetime.signal.aborted)return;const key=b.dataset.workspaceView;workspaceArea=key??'TASK';if(key==='ASSISTANT')mobileArea('ASSISTANT');else{mobileArea('TASK');if(key==='PROFILE'){if(!moduleViewEditor?.openManual()){openDetails('workspace.profile-details');}}else if(key==='SOURCES'){const d=main.querySelector<HTMLDetailsElement>('[data-workspace-source-details]');if(d){d.open=true;d.scrollIntoView({block:'nearest'});d.querySelector<HTMLElement>('summary')?.focus();}}else if(key==='CONTEXT'){openDetails('workspace.context-details');}else main.focus({preventScroll:true});}syncWorkspaceNavigation();},{signal:lifetime.signal});
  function mountWorkspaceTabs(target:HTMLElement){const template=byId('workspace.context-tabs-template')as HTMLTemplateElement|null;if(!template)return;const tabs=template.content.cloneNode(true);element('workspace.context-nav').replaceChildren(tabs);syncWorkspaceNavigation();}
  // Optional editor transport never gates the shared registry, navigation or logout.
  const moduleViewReady = workspaceFlags().ownerModuleViews === "true" && contextSelection
    ? import(base+"/workspace/module-view/app.js").then(module=>{
      if(lifetime.signal.aborted)return null;
      const editor=module.createWorkspaceModuleViewEditorV1({main,context:contextSelection,signal:lifetime.signal});moduleViewEditor=editor;editor.subscribeFrame(syncWorkspaceNavigation);
      if(workspaceFlags().ownerAgentRuns==="true")void import(base+"/workspace/agent-run/app.js")
        .then(module=>{if(!lifetime.signal.aborted){module.createWorkspaceAgentPanelV1({container:element("workspace.assistant-host"),context:contextSelection,editor,signal:lifetime.signal,showTask:()=>mobileArea('TASK'),openInfo:()=>{mobileArea('TASK');api.openInvoicePanel();}});assistantMode.disabled=false;syncWorkspaceNavigation();}})
        .catch(()=>{if(!lifetime.signal.aborted){assistantMode.disabled=true;mobileArea('TASK');notice('Auftragspanel nicht verfügbar. Kein Lauf bestätigt; Fachnavigation, Profile und Abmelden bleiben unabhängig.');}});
      return editor;
    }).catch(()=>{if(!lifetime.signal.aborted)notice("Persönliche Modulansicht nicht verfügbar. Kein gespeicherter Effekt oder Auftrag bestätigt; andere Module und Abmelden bleiben unabhängig.");return null;}) : Promise.resolve(null);
  if (workspaceFlags().ownerHumanDecisions === "true" && contextSelection) void import(base+"/workspace/erv-human/app.js")
    .then(module=>{if(!lifetime.signal.aborted)module.createWorkspaceErvHumanV1({main,context:contextSelection,signal:lifetime.signal,refreshNativeSources:()=>moduleViewEditor?.refreshNativeSources()??Promise.resolve(false)});})
    .catch(()=>{if(!lifetime.signal.aborted)main.append(text('p','Native Human-Browserkontrollen nicht verfügbar. Keine Fachentscheidung bestätigt; andere Module und Abmelden bleiben unabhängig.'));});
  let registry: ReturnType<typeof createBrowserShellRegistryV1<HTMLElement>>;
  const api=createErvWorkspaceApiV1(owner.context,owner.read,()=>profileEditor?.refreshAuthority(),async show=>{
    if(!show){panel.hidden=true;panel.replaceChildren();return;}if(profileEditor?.setVisible(browserWorkspaceStringValuesV1[13])){await renderPanel();if(!panel.hidden)panel.focus();}
  });
  const diagnostic = workspaceFlags().ownerDiagnosticPlugins === "true" ? diagnosticPluginsV1() : null;
  const configurationEnabled = workspaceFlags().ownerConfigurationDrafts === "true";
  const analysisEnabled = workspaceFlags().ownerAnalysisReader === "true";
  const factories = new Map<string, BrowserShellFactoryV1<HTMLElement>>([
    [browserWorkspaceStringValuesV1[112] as string, createSetupViewV1(api)], [browserWorkspaceStringValuesV1[30] as string, createErvViewV1(api)], [browserWorkspaceStringValuesV1[13] as string, createErvPanelV1(api)], [browserWorkspaceStringValuesV1[75] as string, createErvActionV1(api)],
  ]);
  const required = [workspaceFlags().ownerAdministration==="true"?setupPluginV1:{...setupPluginV1,contributions:setupPluginV1.contributions.filter(c=>!c.id.startsWith("pan.setup.administration."))}, ervPluginV1,...composeWorkspaceViewsV1(analysisEnabled,{base,context:owner.context,selected:()=>link},factories)];
  const plugins=[...required]; if(workspaceFlags().ownerKnowledgeExplorer==="true"&&contextSelection)plugins.push(knowledgePluginV1); if (configurationEnabled) plugins.push(configurationDraftPluginV1); if (diagnostic) plugins.push(diagnostic.broken, diagnostic.disabled, diagnostic.missing);
  const diagnosticStates: string[] = [];
  function showStates(message: string,critical=false) {
    widget.dataset.critical=String(critical);
    const label=critical?'Verbindung prüfen':'Verbindung & Status';
    const current=widget.querySelector<HTMLDetailsElement>(':scope > details.workspace-connection-details');
    const summary=current?.querySelector('summary'), description=current?.querySelector('p');
    if(summary && description && document.activeElement===summary){
      // Preserve the active native disclosure and its user-selected open state.
      summary.textContent=label;description.textContent=message;return;
    }
    const details=document.createElement('details');details.className='workspace-connection-details';details.open=critical;details.append(text('summary',label),text('p',message));widget.replaceChildren(details);
    if(diagnosticStates.length){const list=document.createElement('ul');for(const state of diagnosticStates)list.append(text('li',state));details.append(list);}
  }
  if(workspaceFlags().ownerKnowledgeExplorer==="true"&&contextSelection){for(const kind of ["VIEW","PANEL"] as const){factories.set(kind==="VIEW"?"pan.knowledge.view":"pan.knowledge.context",{kind,async render({target,signal}){target.append(text("p","Wissensexplorer wird geladen …"));const module=await import(base+"/workspace/knowledge/app.js");if(!signal.aborted&&target.isConnected)module[kind==="VIEW"?"renderWorkspaceKnowledgeViewV1":"renderWorkspaceKnowledgePanelV1"]({target,signal,context:contextSelection,profile:()=>profileEditor,selected:()=>link?.path,renderPanel});}});}}
  if(workspaceFlags().ownerAdministration==='true'&&contextSelection)factories.set('pan.setup.administration.view',{kind:'VIEW',headerDescription:'Geschützte Einrichtung, Freigaben und Wiederaufnahme',async render({target,signal}){target.append(text('p','Geschützte Administration wird geladen …'));const module=await import(base+'/workspace/administration/app.js');if(!signal.aborted&&target.isConnected)module.renderWorkspaceAdministrationV1({target,signal,context:contextSelection});}});
  if (diagnostic) for (const p of [diagnostic.broken, diagnostic.disabled, diagnostic.missing, diagnostic.incompatible]) factories.set(p.id + ".view", diagnosticFailingViewV1);
  if (configurationEnabled) factories.set(browserWorkspaceStringValuesV1[110] as string, createConfigurationDraftViewV1(owner.context,draft=>{draftOwners.add(draft);return()=>draftOwners.delete(draft);},contextSelection));
  if(configurationEnabled&&contextSelection&&workspaceFlags().ownerConfigurationApplication==='true'){const original=factories.get(browserWorkspaceStringValuesV1[30] as string)!;factories.set(browserWorkspaceStringValuesV1[30] as string,{...original,async render(o){await original.render(o);if(o.signal.aborted)return;const m=await import(base+'/workspace/configuration-editor/app.js');if(!o.signal.aborted&&o.target.isConnected)m.renderConfiguredErvReferenceV1({...o,context:contextSelection});}});}
  for (const plugin of plugins) for (const c of plugin.contributions) if (c.kind === browserWorkspaceStringValuesV1[12]) {
    const route = plugin.contributions.find(r => r.kind === "ROUTE" && r.id === c.routeId);
    factories.set(c.factoryId, { kind: browserWorkspaceStringValuesV1[12], render({ target, signal }) {
      const appearance=workspaceNavigationPresentationV1(plugin.id,c.id,c.label);
      const button=text('button','')as HTMLButtonElement;button.type='button';button.setAttribute('aria-label',c.label);button.title=c.label;button.className='workspace-nav-item';button.dataset.workspaceModule=route?.path??'diagnostic';const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');const line=document.createElementNS('http://www.w3.org/2000/svg','path');line.setAttribute('d',appearance.icon);icon.append(line);const label=text('span',appearance.label);label.className='nav-label';button.append(icon,label);
      if (route?.path === link?.path) button.setAttribute("aria-current", "page");
      button.dataset.workspacePlugin=plugin.id;button.dataset.workspaceContribution=c.id;
      button.disabled = registry.status(plugin.id).outcome !== browserWorkspaceStringValuesV1[21];
      button.addEventListener("click", () => { if (route?.path) location.hash = "#" + route.path; }, { signal }); target.append(button);
    } });
  }
  registry = createBrowserShellRegistryV1({ factories, reportFault(fault) { showStates("Pluginfehler: " + fault.outcome + ". Andere Module und Abmelden bleiben bedienbar.",true); } });
  for (const plugin of plugins) {
    const result = registry.register(plugin);
    if (required.includes(plugin) && result.outcome !== browserWorkspaceStringValuesV1[21]) throw new Error("WORKSPACE_PLUGIN_REGISTRATION_DENIED");
    if (result.outcome === browserWorkspaceStringValuesV1[152]) diagnosticStates.push("Deaktiviert: " + plugin.id);
    if (result.outcome === browserWorkspaceStringValuesV1[106]) diagnosticStates.push("Fehlende Pflichtabhängigkeit: " + plugin.id);
  }
  if (diagnostic) {
    const result = registry.register(diagnostic.incompatible);
    if (result.outcome !== browserWorkspaceStringValuesV1[2] || !(browserWorkspaceStringValuesV1[83] in result) || result.reason !== browserWorkspaceStringValuesV1[196]) throw new Error("DIAGNOSTIC_VERSION_DENIAL_MISSING");
    diagnosticStates.push("Inkompatible Shellversion: " + diagnostic.incompatible.id);
  }
  if(workspaceFlags().ownerAppearanceV1==='true')void import(base+'/workspace/appearance/app.js').then(module=>{if(lifetime.signal.aborted)return;const appearance=module.createWorkspaceAppearanceEditorV1({base,sessionId:owner.context().sessionId,signal:lifetime.signal,main,nav,assistantHost,context:owner.context,routes:()=>registry.routes(),openEditor(){if(moduleViewEditor?.openManual())return true;openDetails('workspace.profile-details');return !!profileEditor;},openInfo:api.openInvoicePanel,primaryArea:(area:'TASK'|'ASSISTANT')=>mobileArea(area,false),changed:syncWorkspaceNavigation,denied(){if(lifetime.signal.aborted)return;contextSelection?.close();owner.close();registry.close();lifetime.abort();main.hidden=false;main.replaceChildren(text('h1','Zugriff nicht bestätigt'),text('p','Sitzungsbindung nicht mehr aktuell. Alte Inhalte und Bedienung wurden verworfen; kein gespeicherter Erfolg behauptet.'));}});draftOwners.add(appearance);lifetime.signal.addEventListener('abort',()=>draftOwners.delete(appearance),{once:true});}).catch(()=>{if(!lifetime.signal.aborted)widget.append(text('p','Designprofile nicht verfügbar. Notebook, native Arbeit und Abmelden bleiben unabhängig.'));});
  if (workspaceFlags().ownerNotifications === "true") notifications = createWorkspaceNotificationsV1({ root: element(browserWorkspaceStringValuesV1[217] as string), base, context: owner.context, signal: lifetime.signal,
    onSessionDenied() {
      const c = owner.context(); owner.switchContext({ ...c, objectId: null, revision: c.revision + 1 }); disposal();
      workspaceFlags().nativeRevision = browserWorkspaceStringValuesV1[58]; main.hidden = false;
      main.append(text("h1", browserWorkspaceStringValuesV1[235] as string), text("p", "Session, Berechtigung oder aktueller Objektstand nicht mehr bestätigt. Frühere fachliche Inhalte und Kontextlisteners wurden verworfen. Arbeitsbereich mit aktueller Session neu laden."));
      widget.dataset.critical="true";widget.dataset.state = browserWorkspaceStringValuesV1[2]; widget.textContent = "Aktueller Zugriff nicht bestätigt — keine alten Vorgangsinhalte.";
    },
    openTarget(value) {
      const route=registry.routes().find(r=>r.pluginId===value.target.pluginId&&r.routeId===value.target.routeId&&r.state==='REGISTERED');if(!route?.path)throw Error('WORKSPACE_NOTIFICATION_ROUTE_DENIED');
      const c=owner.context();location.hash=buildBrowserDeepLinkV1({path:route.path,tenantId:c.tenantId,sessionId:c.sessionId,...value.target.params});
    },
  });
  function disposal() { owner.onDispose(() => { if(!targetTransition)contextSelection?.retire(); panelEpoch++; registry.retireAll(); currentObjectId=null; delete workspaceFlags().analysisResultRevision; main.replaceChildren(); actions.replaceChildren(); panel.replaceChildren(); panel.hidden = true; canvas.classList.remove(browserWorkspaceStringValuesV1[187] as string); nav.replaceChildren(); element('workspace.context-nav').replaceChildren(); syncWorkspaceNavigation(); }); }
  let latestActivation: object | null = null;
  function captureActivation(invocation: object) {
    const binding = owner.context(), nativeContextEpoch = contextSelection?.epoch();
    return { binding, nativeContextEpoch, live: () => latestActivation === invocation && !lifetime.signal.aborted
      && owner.context() === binding && contextSelection?.epoch() === nativeContextEpoch };
  }
  async function activate(native?:WorkspaceNavigationNativeReadbackV1):Promise<WorkspaceNativeNavigationFrameV1|undefined> {
    surfacesV2?.invalidate();delete main.dataset.surfaceProjectionDigest;delete main.dataset.surfaceObjectId;
    const invocation = Object.freeze({}); latestActivation = invocation;
    if(native)contextSelection?.beginTarget();else contextSelection?.retire();
    acceptedHash=location.hash||browserWorkspaceStringValuesV1[90] as string;
    const current = owner.context(); let selected: BrowserDeepLinkV1|undefined;
    try { selected = parseBrowserDeepLinkV1(acceptedHash, current, registry.routes().filter(r => r.state === browserWorkspaceStringValuesV1[21]).map(r => r.path!)); } catch { /* Invalid links and unavailable views both retire the previous route. */ }
    const [view]=registry.routeSlots(selected?.path,'VIEW');
    if(workspaceFlags().ownerAdministration==='true'){const heading=document.querySelector('header strong'),description=document.querySelector('header p');if(heading)heading.textContent='PanSphaira';if(description)description.textContent=view?.headerDescription??'Gemeinsamer Arbeitsplatz · native Fachansichten';}
    if(!selected||!view){
      link=null;delete workspaceFlags().workspaceRoute;delete workspaceFlags().nativeRevision;
      const heading=selected?'Ansicht nicht verfügbar':'Deep Link verweigert';element('workspace.section-name').textContent=taskMode.textContent=heading;
      owner.switchContext({ ...current, objectId: null, revision: current.revision + 1 }); disposal();
      const activation = captureActivation(invocation); if (!activation.live()) return;
      if(contextSelection)contextSelection.unavailable(contextSelection.epoch());
      workspaceFlags().contextRevision=String(activation.binding.revision);mobileArea('TASK',false);
      void notifications?.refresh();denyNotice(heading,'Keine Vorgangsdaten angezeigt. Anderes Modul wählen oder im Browser zurückgehen.');showStates(heading,true);
      await renderNavContributions(activation);if(activation.live()&&document.activeElement===document.body)main.focus();return;
    }
    link=selected;

    const behavior=view.objectRoute;const routeLabel=workspaceNavigationPresentationV1(view.pluginId,view.routeId,view.label).label;element('workspace.section-name').textContent=routeLabel;workspaceFlags().workspaceRoute=selected.path;taskMode.textContent=behavior?.taskLabel??routeLabel;
    targetTransition=!!native;try{owner.switchContext({ ...current, objectId: behavior?selected.objectId??behavior.defaultObject:null, revision: current.revision + 1 });}finally{targetTransition=false;}disposal();
    const activation = captureActivation(invocation); if (!activation.live()) return;
    workspaceFlags().contextRevision = String(owner.context().revision); workspaceFlags().nativeRevision = browserWorkspaceStringValuesV1[58];
    void notifications?.refresh();
    showStates("Lesender Arbeitsplatz. Pluginmetadaten gewähren keine Backendrechte.");
    if (!(await renderNavContributions(activation))) return;
    const nativeContextEpoch = activation.nativeContextEpoch;
    const target = document.createElement(browserWorkspaceStringValuesV1[10]); main.append(target); const result = await registry.render(view.id, target);
    if (!activation.live()) return;
    if (result.outcome !== browserWorkspaceStringValuesV1[118]) { if (result.outcome !== browserWorkspaceStringValuesV1[120]) { target.replaceChildren(text("p", "Pluginansicht konnte nicht gerendert werden.")); if (nativeContextEpoch !== undefined) contextSelection?.unavailable(nativeContextEpoch); if (!main.hidden && document.activeElement === document.body) main.focus(); } return; }
    mountWorkspaceTabs(target);
    // Optional context transport must not hold the existing native actions,
    // deep link, navigation or logout hostage to a slow/failed context request.
    const source=result.sourceObject?.objectId===activation.binding.objectId?result.sourceObject:null;
    currentObjectId=source?.objectId??null;syncWorkspaceNavigation();
    if (contextSelection && nativeContextEpoch !== undefined){const binding=contextSelection.bind({ localEpoch: nativeContextEpoch, moduleId: view.pluginId, viewId: view.id,
      primaryObjectId: source?.objectId ?? null, domainRevision: source?.revision ?? null });if(native)await binding;else void binding;}
    if(!activation.live())return;
    for(const action of registry.routeSlots(selected.path,'ACTION')){await registry.render(action.id,actions);if(!activation.live())return;}
    if (presentation) applyPresentation(presentation);
    if (activation.live() && target.isConnected && !main.hidden && document.activeElement === document.body) main.focus();
    if(native&&source&&activation.live()){const invoice=api.invoice();if(invoice)return {context:contextSelection!.current(),invoice,root:target,main,isLive:activation.live};}
  }
  disposal(); window.addEventListener("hashchange", () => {if(navigation)navigation.hashChange(acceptedHash,()=>{latestActivation=Object.freeze({});},()=>{void activate();});else if(workspaceFlags().ownerInvoiceNavigation==='true'&&(moduleViewEditor?.isDirty()||profileEditor?.isDirty()||[...draftOwners].some(d=>d.isDirty()))){history.replaceState(null,'',acceptedHash);widget.textContent='Navigation angehalten: Entwurf behalten. Erst verwerfen oder nativ zurücklesen; kein Retry.';}else void activate();}, { signal: lifetime.signal });
  function retireWorkspace(confirmed: boolean) {
    if (lifetime.signal.aborted) return;
    mobileArea('TASK');taskMode.disabled=true;assistantMode.disabled=true;
    contextSelection?.close(); owner.close(); registry.close(); lifetime.abort();currentObjectId=null; syncWorkspaceNavigation(); nav.replaceChildren(); actions.replaceChildren(); panel.replaceChildren(); panel.hidden = true;
    delete main.dataset.surfaceObjectId; delete main.dataset.surfaceProjectionDigest; delete workspaceFlags().nativeRevision;
    if (confirmed) denyNotice("Abgemeldet", "Die aktuelle Session wurde serverseitig widerrufen.");
    else denyNotice("Sitzung nicht mehr bestätigt", "Der bisherige Arbeitsplatz wurde geschlossen. Bitte neu anmelden oder die Seite neu laden.");
    (element(browserWorkspaceStringValuesV1[216] as string) as HTMLButtonElement).disabled = true;
    widget.textContent = confirmed ? "Session beendet." : "Bisherige Ansicht geschlossen.";
  }
  // A sibling can request a fresh check, never grant access or log another session out.
  const sessionChanges = typeof BroadcastChannel === 'function' ? new BroadcastChannel('pan.workspace.session-change/v1:' + base) : null;
  lifetime.signal.addEventListener('abort', () => sessionChanges?.close(), {once:true});
  sessionChanges?.addEventListener('message', async event => {
    if (event.data !== 'recheck' || lifetime.signal.aborted) return;
    const binding = owner.context();
    const reply = await get(browserWorkspaceStringValuesV1[18] as string, AbortSignal.any([lifetime.signal, AbortSignal.timeout(3000)])).catch(() => null);
    const current = reply?.value as BrowserContextV1 | undefined;
    if (reply?.status === 200 && current?.sessionId === binding.sessionId && current.tenantId === binding.tenantId) return;
    retireWorkspace(false);
  });
  element(browserWorkspaceStringValuesV1[216] as string).addEventListener("click", async () => {
    const response = await fetch(base + "/workspace/logout", { method: "POST", credentials: browserWorkspaceStringValuesV1[6] });
    if (lifetime.signal.aborted) return;
    if (response.status !== 200) { widget.textContent = "Abmelden nicht bestätigt. Keine Erfolgsmeldung."; return; }
    try { sessionChanges?.postMessage('recheck'); } finally { retireWorkspace(true); }
  }, { signal: lifetime.signal });
  const profileReady = createWorkspaceProfileEditorV1({ root: element(browserWorkspaceStringValuesV1[199] as string), base, sessionId: owner.context().sessionId, signal: lifetime.signal,
    apply: applyPresentation, denied() { presentation = null; owner.switchContext({ ...owner.context(), objectId: null, revision: owner.context().revision + 1 }); disposal(); denyNotice(browserWorkspaceStringValuesV1[235] as string, "Aktuelle Session abgelaufen oder gewechselt. Keine fachlichen Daten aus dem alten Kontext."); },
  });
  await activate();
  profileEditor = await profileReady;
  syncWorkspaceNavigation();
  await moduleViewReady; if(lifetime.signal.aborted)return;
  if(workspaceFlags().ownerSurfacesV2==='true'&&contextSelection){try{const module=await import(base+'/workspace/surfaces/app.js');if(lifetime.signal.aborted)return;surfacesV2=module.createWorkspaceSurfacesV2({sessionId:owner.context().sessionId,container:canvas,main,context:contextSelection,signal:lifetime.signal,dirty:()=>!!(moduleViewEditor?.isDirty()||profileEditor?.isDirty()||[...draftOwners].some(d=>d.isDirty())),returnToWorkspace:()=>{main.focus();void activate();},render(projection:import('../../contracts/src/workspace-surface-v2.js').WorkspaceSurfaceProjectionV2){
    latestActivation=Object.freeze({});panelEpoch++;registry.retireAll();currentObjectId=null;actions.replaceChildren();panel.replaceChildren();panel.hidden=true;contextSelection.adoptSurfaceContextV2(projection.routeId,projection.objectId);
    const frame=module.createSurfaceProjectionFrameV2(projection,owner.context().tenantId);
    main.hidden=false;main.replaceChildren(frame);main.dataset.surfaceObjectId=projection.objectId;main.dataset.surfaceProjectionDigest=projection.projectionDigest;workspaceFlags().nativeRevision=String(projection.dataRevision);
  }});}catch{notice('Surfaceanzeige nicht verbunden. Fachnavigation und Abmelden bleiben unabhängig.');}}
  if(workspaceFlags().ownerInvocationsV1==='true'&&contextSelection&&moduleViewEditor&&surfacesV2){try{const module=await import(base+'/workspace/invocations/app.js');if(!lifetime.signal.aborted)module.createWorkspaceInvocationsV1({container:canvas,context:contextSelection,editor:moduleViewEditor,surfaces:surfacesV2,signal:lifetime.signal});}catch{notice('Modellfreier Schnellauftrag nicht verbunden; native Fachnavigation bleibt unabhängig.');}}
  if(workspaceFlags().ownerMailLocalV1==='true'&&contextSelection){try{const module=await import(base+'/workspace/mail-local/app.js');if(!lifetime.signal.aborted)module.createWorkspaceMailLocalV1({container:canvas,context:contextSelection,signal:lifetime.signal});}catch{notice('Lokale synthetische Nachrichtenquelle nicht verbunden; keine Mail-, Modell- oder Versandrechte.');}}
  if(workspaceFlags().ownerReadonlyEventsV1==='true'&&contextSelection){try{const module=await import(base+'/workspace/readonly-events/app.js');if(!lifetime.signal.aborted)module.createWorkspaceReadonlyEventsV1({container:canvas,context:contextSelection,signal:lifetime.signal});}catch{notice('Native Ereignisquelle nicht verbunden; keine Frische oder Werte erfunden.');}}
  if(workspaceFlags().ownerContextProjectionV1==='true'&&contextSelection){try{const module=await import(base+'/workspace/context-projection/app.js');if(!lifetime.signal.aborted)module.createWorkspaceContextProjectionV1({base,container:canvas,context:contextSelection,signal:lifetime.signal,rulesVertical:workspaceFlags().ownerRulesVerticalV1==='true'});}catch{notice('Lokaler Kontextvertrag nicht verbunden; Fachnavigation bleibt unabhängig.');}}
  if(workspaceFlags().ownerInvoiceNavigation==='true'&&contextSelection&&moduleViewEditor){try{const module=await import(base+'/workspace/invoice-navigation/app.js');if(lifetime.signal.aborted)return;navigation=module.createWorkspaceInvoiceNavigationV1({container:element('workspace.invoice-search'),context:contextSelection,signal:lifetime.signal,drafts:draftOwners,editor:moduleViewEditor,profile:profileEditor,shellContext:owner.context,registry,activate});}catch{notice('Suche nicht verfügbar.');}}
}
void start().catch(() => { const main = element(browserWorkspaceStringValuesV1[17] as string); main.replaceChildren(text("h1", "Arbeitsplatz nicht verfügbar"), text("p", "Keine gültige aktuelle Session oder kein gültiges Frontendbinding. Es wurde kein fachlicher Erfolg bestätigt.")); });
