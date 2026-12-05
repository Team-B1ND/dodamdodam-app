import { NativeModules, Platform } from "react-native";
import type { InApp } from "@entities/inapp/types";

const { RNInAppWidgetModule } = NativeModules;

type WidgetCacheCleaner = () => void | Promise<void>;
let widgetCacheCleaner: WidgetCacheCleaner | null = null;

/**
 * 위젯 데이터 초기화 시 React Query 위젯 캐시와 진행 중 동기화를 함께 정리할
 * 핸들러를 등록한다. shared/entities 계층이 features를 직접 참조하지 않기 위함.
 */
export const setWidgetCacheCleaner = (cleaner: WidgetCacheCleaner | null) => {
  widgetCacheCleaner = cleaner;
};

export const runWidgetCacheCleaner = async (): Promise<void> => {
  await widgetCacheCleaner?.();
};

export const saveInAppsToWidget = (apps: InApp[]) => {
  if (Platform.OS !== "ios") return;
  RNInAppWidgetModule?.saveInApps(JSON.stringify(apps));
};

export const clearInAppsWidget = () => {
  if (Platform.OS !== "ios") return;
  if (typeof RNInAppWidgetModule?.clearInApps === "function") {
    RNInAppWidgetModule.clearInApps();
  } else {
    RNInAppWidgetModule?.saveInApps("[]");
  }
};
