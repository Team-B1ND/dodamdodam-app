import * as SecureStore from "expo-secure-store";
import type { WidgetSelection } from "../types";

const WIDGET_SELECTION_KEY = "inapp_widget_selected_ids";

const parseSelection = (raw: string | null): WidgetSelection => {
  const empty = { appIds: [], includeNewApps: false };
  if (!raw) return empty;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return { appIds: parsed.filter((id): id is string => typeof id === "string"), includeNewApps: false };
    }
    if (!parsed || typeof parsed !== "object" || !("appIds" in parsed) || !Array.isArray(parsed.appIds)) {
      return empty;
    }
    return {
      appIds: parsed.appIds.filter((id): id is string => typeof id === "string"),
      includeNewApps: "includeNewApps" in parsed && parsed.includeNewApps === true,
    };
  } catch {
    return empty;
  }
};

export const widgetSelectionStorage = {
  getSelection: async (): Promise<WidgetSelection> => {
    const raw = await SecureStore.getItemAsync(WIDGET_SELECTION_KEY);
    return parseSelection(raw);
  },

  setSelection: async (selection: WidgetSelection) => {
    const appIds = [...new Set(selection.appIds)];
    const stored = selection.includeNewApps ? { ...selection, appIds } : appIds;
    await SecureStore.setItemAsync(WIDGET_SELECTION_KEY, JSON.stringify(stored));
  },
};
