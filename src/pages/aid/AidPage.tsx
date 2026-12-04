import React, { Suspense, useCallback, useRef } from "react";
import { Platform, StyleSheet } from "react-native";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { RootStackParamList } from "@app/navigation/navigationTypes";
import { useTheme } from "@shared/theme";
import { useTabPageEdges } from "@shared/hooks";
import { TopNavBar, RefreshView } from "@shared/ui";
import { Gear } from "@shared/icons/mono";
import { InAppGrid, useAidShortcutSheet, useInAppWidgetSync } from "@features/inapp";
import { inappQueryKeys } from "@entities/inapp/api/queryKeys";
import { supportsAidWidgetSettings } from "@shared/lib/widget/aidWidget";

const AID_REFRESH_QUERY_KEYS = [
  inappQueryKeys.activeApps,
  inappQueryKeys.widgetApps,
] as const;

export const AidPage = () => {
  const { colors } = useTheme();
  const edges = useTabPageEdges();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  // 다음 페이지 로드 함수는 Suspense 안쪽 훅에 있어서, ref로 끌어올려 RefreshView에 연결한다.
  const loadMoreRef = useRef<(() => void) | null>(null);
  const handleEndReached = useCallback(() => loadMoreRef.current?.(), []);
  const openWidgetSetting = useCallback(() => navigation.navigate("AidWidgetSettings"), [navigation]);
  const shortcutSheet = useAidShortcutSheet();
  // 다른 탭이나 화면으로 넘어가면 시트를 닫는다.
  useFocusEffect(useCallback(() => () => shortcutSheet?.close(), [shortcutSheet]));
  useInAppWidgetSync();

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background.default }]}
      edges={edges}
    >
      <TopNavBar
        right={Platform.OS === "ios" || supportsAidWidgetSettings ? (
          <TopNavBar.IconButton
            accessibilityLabel="위젯 설정"
            icon={<Gear />}
            size={48}
            onPress={openWidgetSetting}
          />
        ) : undefined}
      >
        <TopNavBar.Title>앱인도담</TopNavBar.Title>
      </TopNavBar>
      <RefreshView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        queryKeys={AID_REFRESH_QUERY_KEYS}
        onEndReached={handleEndReached}
      >
        <Suspense fallback={<InAppGrid.Skeleton />}>
          <InAppGrid
            onEndReachedRef={loadMoreRef}
            onLongPressApp={shortcutSheet?.open}
          />
        </Suspense>
      </RefreshView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 12,
    paddingBottom: 24,
  },
});
