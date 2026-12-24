import type { SiteSpec } from "./content";
import { renderReactSiteFiles } from "./react-templates";

export function renderSiteFiles(spec: SiteSpec): Array<{ path: string; content: string }> {
  return renderReactSiteFiles(spec);
}

export { renderFreeformScaffold } from "./react-templates";
