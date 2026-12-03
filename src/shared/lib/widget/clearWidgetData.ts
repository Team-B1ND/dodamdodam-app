import * as SecureStore from "expo-secure-store";
import { clearAidWidgetData } from "./aidWidget";
import { clearInAppsWidget, runWidgetCacheCleaner, setWidgetCacheCleaner } from "./inAppWidget";

// src/entities/inapp/storage/widgetSelectionStorage.ts와 같은 키를 쓴다.
const WIDGET_SELECTION_KEY = "inapp_widget_selected_ids";

export { setWidgetCacheCleaner };

/**
 * 로그아웃·세션 만료 시 이전 계정의 위젯 앱 목록, 선택 설정, 캐시를 모두 비운다.
 * 어느 단계가 실패해도 나머지 정리와 로그아웃 흐름은 중단되지 않는다.
 */
export const clearWidgetData = async (): Promise<void> => {
  try {
    await runWidgetCacheCleaner();
  } catch {
    // 캐시 정리 실패가 저장소 초기화를 막지 않게 한다.
  }

  try {
    clearInAppsWidget();
  } catch {
    // 네이티브 모듈 호출 실패가 나머지 정리를 막지 않게 한다.
  }

  await Promise.allSettled([
    clearAidWidgetData(),
    SecureStore.deleteItemAsync(WIDGET_SELECTION_KEY),
  ]);
};
