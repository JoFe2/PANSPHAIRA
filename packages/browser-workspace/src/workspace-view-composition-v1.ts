import {browserWorkspaceStringValuesV1, type BrowserShellPluginV1} from '../../contracts/src/browser-shell-plugin-v1.js';
import type {BrowserShellFactoryV1} from '../../browser-shell/src/registry-v1.js';
import {analysisPluginV1,createAnalysisViewV1} from './plugin-analysis-v1.js';

// Composition root for reviewed, compiled-in views. No discovery, URLs supplied by
// metadata or browser-side grants. Backend session and source checks stay with the owner.
export function composeWorkspaceViewsV1(analysisEnabled:boolean, api:Parameters<typeof createAnalysisViewV1>[0], factories:Map<string,BrowserShellFactoryV1<HTMLElement>>):BrowserShellPluginV1[]{
  const admitted:BrowserShellPluginV1[]=[];
  if(analysisEnabled){factories.set(browserWorkspaceStringValuesV1[109] as string,createAnalysisViewV1(api));admitted.push(analysisPluginV1);}
  return admitted;
}
