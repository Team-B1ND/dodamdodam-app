import type { InApp, WidgetSelection } from "./types";

export function createWidgetSelection(
  appIds: string[],
  apps: readonly Pick<InApp, "appId">[],
  complete = true,
): WidgetSelection {
  const selected = new Set(appIds);
  const catalogue = new Set(apps.map(app => app.appId));
  return {
    appIds: [...selected],
    includeNewApps: complete && selected.size > 0 && selected.size === catalogue.size &&
      [...catalogue].every(id => selected.has(id)),
  };
}

export function getSelectedWidgetAppIds(
  apps: readonly Pick<InApp, "appId">[],
  selection: WidgetSelection,
): string[] {
  const remaining = new Set(apps.map(app => app.appId));
  const ordered = selection.appIds.filter(id => remaining.delete(id));
  return selection.includeNewApps ? [...ordered, ...remaining] : ordered;
}
