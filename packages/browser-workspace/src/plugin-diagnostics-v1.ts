import {browserWorkspaceStringValuesV1, type BrowserShellPluginV1} from '../../contracts/src/browser-shell-plugin-v1.js';
import type {BrowserShellFactoryV1} from '../../browser-shell/src/registry-v1.js';
import {analysisPluginV1,createAnalysisViewV1,analysisContextRouteV1} from './plugin-analysis-v1.js';
import type {createBrowserShellRegistryV1} from '../../browser-shell/src/registry-v1.js';
import {ervContextRouteV1} from './plugin-erv-v1.js';

export function routeObjectV1(path:string, selected:string|null|undefined){
  const binding=[ervContextRouteV1,analysisContextRouteV1].find(r=>r.path===path);
  return binding ? selected ?? binding.defaultObject : null;
}
export function routePanelV1(registry:ReturnType<typeof createBrowserShellRegistryV1<HTMLElement>>, path:string|undefined, invoiceVisible:boolean){
  const route=registry.routes().find(r=>r.path===path && r.state==='REGISTERED');
  if(!route)return null;
  const panel=registry.contributions().find(c=>c.pluginId===route.pluginId && c.routeId===route.routeId && c.state==='REGISTERED' && c.kind==='PANEL' && c.slot==='shell.panels');
  return panel && (panel.id!==ervContextRouteV1.panel || invoiceVisible) ? panel.id : null;
}

// Composition root for reviewed, compiled-in views. No discovery, URLs supplied by
// metadata or browser-side grants. Backend session and source checks stay with the owner.
export function composeWorkspaceViewsV1(analysisEnabled:boolean, api:Parameters<typeof createAnalysisViewV1>[0], factories:Map<string,BrowserShellFactoryV1<HTMLElement>>):BrowserShellPluginV1[]{
  const admitted:BrowserShellPluginV1[]=[];
  if(analysisEnabled){factories.set(browserWorkspaceStringValuesV1[109] as string,createAnalysisViewV1(api));admitted.push(analysisPluginV1);}
  return admitted;
}

// Explicit owner-only diagnostic profile. Never enabled by a route/query/role,
// never imports runtime code and never contacts a business backend.
function descriptor(id: string, suffix: string, label: string): BrowserShellPluginV1 {
  return { schemaVersion: browserWorkspaceStringValuesV1[52], id, version: "1.0.0", shellVersion: "1.0.0", enabled: true,
    trustBoundary: browserWorkspaceStringValuesV1[39], needs: { data: [], context: [], rights: [], dependencies: [] },
    contributions: [
      { id: id + browserWorkspaceStringValuesV1[60], kind: "ROUTE", slot: browserWorkspaceStringValuesV1[56], factoryId: null, routeId: id + browserWorkspaceStringValuesV1[60], path: "/workspace/" + suffix, label },
      { id: id + browserWorkspaceStringValuesV1[121], kind: browserWorkspaceStringValuesV1[12], slot: browserWorkspaceStringValuesV1[37], factoryId: id + browserWorkspaceStringValuesV1[121], routeId: id + browserWorkspaceStringValuesV1[60], path: null, label },
      { id: id + ".view", kind: "VIEW", slot: browserWorkspaceStringValuesV1[17], factoryId: id + ".view", routeId: id + browserWorkspaceStringValuesV1[60], path: null, label },
    ],
  };
}
export function diagnosticPluginsV1() {
  const broken = descriptor("pan.diagnostic", "diagnostic", "Technischer Rendererfehlernachweis");
  const disabled = { ...descriptor("pan.disabled", "disabled", "Deaktiviertes Diagnosemodul"), enabled: false };
  const missingBase = descriptor("pan.missing", "missing", "Fehlende Pflichtabhängigkeit");
  const missing = { ...missingBase, needs: { ...missingBase.needs, dependencies: [{ id: "pan.not-installed", version: "1.0.0" }] } };
  const incompatible = { ...descriptor("pan.incompatible", "incompatible", "Inkompatible Shellversion"), shellVersion: "2.0.0" };
  return { broken, disabled, missing, incompatible };
}
export const diagnosticFailingViewV1: BrowserShellFactoryV1<HTMLElement> = { kind: "VIEW", render() { throw new Error("OWNED_DIAGNOSTIC_RENDERER_FAILED"); } };
