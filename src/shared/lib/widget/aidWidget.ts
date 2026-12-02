import { NativeModules, Platform } from "react-native";
import type { InApp, WidgetSelection } from "@entities/inapp/types";

interface AidWidgetModule {
  updateApps(appsJson: string): Promise<void>;
  getSettings?(): Promise<string>;
  setSelectedApps?(idsJson: string): Promise<void>;
}

export type AidWidgetApp = Pick<InApp, "appId" | "name" | "subtitle" | "iconUrl" | "darkIconUrl">;

interface AidWidgetSettings {
  apps: AidWidgetApp[];
  selectedAppIds: string[] | null;
  includeNewApps?: boolean;
}

const aidWidgetModule: AidWidgetModule | undefined = NativeModules.AidWidget;

export const supportsAidWidget = Platform.OS === "android" && Boolean(aidWidgetModule);
export const supportsAidWidgetSettings = supportsAidWidget &&
  typeof aidWidgetModule?.getSettings === "function" && typeof aidWidgetModule.setSelectedApps === "function";

export const getAidWidgetSettings = async (): Promise<AidWidgetSettings> => {
  if (!aidWidgetModule?.getSettings) throw new Error("AID widget settings are unavailable");
  return JSON.parse(await aidWidgetModule.getSettings());
};

export const saveAidWidgetSelection = async (
  selection: WidgetSelection,
  initialSelection: WidgetSelection,
): Promise<void> => {
  if (
    selection.includeNewApps === initialSelection.includeNewApps &&
    selection.appIds.length === initialSelection.appIds.length &&
    selection.appIds.every((id, index) => id === initialSelection.appIds[index])
  ) {
    return;
  }
  if (!aidWidgetModule?.setSelectedApps) throw new Error("AID widget settings are unavailable");
  await aidWidgetModule.setSelectedApps(JSON.stringify(selection.includeNewApps ? selection : selection.appIds));
};

export const saveAidAppsToWidget = async (apps: InApp[]): Promise<void> => {
  if (!supportsAidWidget) return;
  await aidWidgetModule!.updateApps(JSON.stringify(
    apps.map(({ appId, name, subtitle, iconUrl, darkIconUrl }) => ({ appId, name, subtitle, iconUrl, darkIconUrl })),
  ));
};
