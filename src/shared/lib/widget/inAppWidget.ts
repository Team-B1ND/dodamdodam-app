import { NativeModules, Platform } from "react-native";
import type { InApp } from "@entities/inapp/types";

const { RNInAppWidgetModule } = NativeModules;

export const saveInAppsToWidget = (apps: InApp[]) => {
  if (Platform.OS !== "ios") return;
  RNInAppWidgetModule?.saveInApps(JSON.stringify(apps));
};
