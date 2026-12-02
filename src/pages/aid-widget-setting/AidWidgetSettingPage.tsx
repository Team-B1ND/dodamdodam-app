import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@shared/theme";
import { shapes, typo } from "@shared/tokens";
import { useInfiniteScroll } from "@shared/hooks";
import {
  Divider,
  EmptyState,
  FilledButton,
  TextButton,
  TopNavBar,
  toast,
} from "@shared/ui";
import { Globe } from "@shared/icons/illustration";
import { getAllActiveInApps } from "@entities/inapp/api/activeApps";
import { inappQueryKeys } from "@entities/inapp/api/queryKeys";
import { widgetSelectionStorage } from "@entities/inapp/storage/widgetSelectionStorage";
import type { InApp } from "@entities/inapp/types";
import {
  syncInAppWidget,
  syncInAppWidgetFromQuery,
  useInAppsSuspense,
  useWidgetSelectedIdsSuspense,
} from "@features/inapp";
import {
  getAidWidgetSettings,
  saveAidAppsToWidget,
  saveAidWidgetSelection,
  type AidWidgetApp,
} from "@shared/lib/widget/aidWidget";
import { WidgetAppRow } from "./ui/WidgetAppRow";
import { WidgetSettingSkeleton } from "./ui/WidgetSettingSkeleton";

const mergeApps = (primary: InApp[], secondary: InApp[]): InApp[] => {
  const seen = new Set(primary.map((app) => app.appId));
  const merged = [...primary];
  for (const app of secondary) {
    if (!seen.has(app.appId)) {
      seen.add(app.appId);
      merged.push(app);
    }
  }
  return merged;
};

interface AidWidgetSettingContentProps {
  apps: AidWidgetApp[];
  savedIds: string[];
  persistSelection: (ids: string[]) => Promise<void>;
  pagination?: Pick<ReturnType<typeof useInAppsSuspense>,
    "fetchMore" | "hasNext" | "isFetching" | "loadingMore" | "loadMoreError">;
  onSaved: () => void;
}

const AidWidgetSettingContent = ({
  apps,
  savedIds,
  persistSelection,
  pagination,
  onSaved,
}: AidWidgetSettingContentProps) => {
  const { colors } = useTheme();
  const { fetchMore, hasNext, isFetching, loadingMore, loadMoreError } = pagination ?? {};

  // 화면을 처음 열 때의 선택 순서만 상단 정렬에 고정해 체크 변경 시 행이 튀지 않게 한다.
  const [initialSelectedIds] = useState<string[]>(() => savedIds);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => savedIds);
  const [isSaving, setIsSaving] = useState(false);

  const {
    onScroll,
    onLayout,
    onContentSizeChange,
    checkEndReached,
    onEndReachedRef,
  } = useInfiniteScroll();
  onEndReachedRef.current = useCallback(() => {
    if (fetchMore && hasNext && !isFetching && !loadingMore && !loadMoreError) {
      void fetchMore();
      return true;
    }
    return false;
  }, [fetchMore, hasNext, isFetching, loadMoreError, loadingMore]);

  // 초기 리페치가 끝난 뒤에도 목록이 화면보다 짧으면 다음 페이지를 이어 불러온다.
  useEffect(() => {
    if (!hasNext || isFetching || loadingMore || loadMoreError) return;
    checkEndReached();
  }, [checkEndReached, hasNext, isFetching, loadMoreError, loadingMore]);

  // 기존 선택 앱이 다음 페이지에 있으면 자동으로 이어 불러와 상단에 표시한다.
  // 다음 페이지 조회에 실패하면 무한 재요청을 막고 사용자가 다시 시도할 수 있게 멈춘다.
  useEffect(() => {
    if (!fetchMore || !hasNext || isFetching || loadingMore || loadMoreError) return;
    const loadedIds = new Set(apps.map((app) => app.appId));
    if (initialSelectedIds.some((id) => !loadedIds.has(id))) {
      void fetchMore();
    }
  }, [apps, fetchMore, hasNext, initialSelectedIds, isFetching, loadMoreError, loadingMore]);

  const handleLoadMore = useCallback(() => {
    if (fetchMore && hasNext && !isFetching && !loadingMore) {
      void fetchMore();
    }
  }, [fetchMore, hasNext, isFetching, loadingMore]);

  const sortedApps = useMemo(() => {
    const orderMap = new Map(initialSelectedIds.map((id, index) => [id, index]));
    const seen = new Set<string>();
    const selected: AidWidgetApp[] = [];
    const unselected: AidWidgetApp[] = [];

    for (const app of apps) {
      if (seen.has(app.appId)) continue;
      seen.add(app.appId);
      if (orderMap.has(app.appId)) {
        selected.push(app);
      } else {
        unselected.push(app);
      }
    }

    selected.sort((a, b) => orderMap.get(a.appId)! - orderMap.get(b.appId)!);
    return [...selected, ...unselected];
  }, [apps, initialSelectedIds]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const handleToggle = useCallback((appId: string) => {
    setSelectedIds((prev) =>
      prev.includes(appId)
        ? prev.filter((id) => id !== appId)
        : [...prev, appId],
    );
  }, []);

  const handleSave = useCallback(async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await persistSelection(selectedIds);
      onSaved();
    } catch {
      toast.error("위젯 설정을 저장하지 못했어요. 다시 시도해주세요.", { position: "top" });
    } finally {
      setIsSaving(false);
    }
  }, [isSaving, onSaved, persistSelection, selectedIds]);

  return (
    <View style={styles.body}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          sortedApps.length === 0 && styles.scrollContentEmpty,
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        onLayout={onLayout}
        onContentSizeChange={onContentSizeChange}
        scrollEventThrottle={16}
      >
        <Text style={[typo("Caption1", "Regular"), { color: colors.text.tertiary }]}>
          위젯에 보여줄 앱을 골라주세요. 고른 순서대로 표시되며, 선택한 앱이 없으면 전체 앱을 보여줘요.
        </Text>

        {sortedApps.length === 0 ? (
          <EmptyState
            icon={<Globe size={36} />}
            message={"아직 사용할 수 있는\n미니앱이 없어요."}
          />
        ) : (
          <>
            <View style={[styles.card, { backgroundColor: colors.background.surface }]}>
              {sortedApps.map((app, index) => (
                <React.Fragment key={app.appId}>
                  <WidgetAppRow
                    app={app}
                    selected={selectedIdSet.has(app.appId)}
                    disabled={isSaving}
                    onToggle={handleToggle}
                  />
                  {index < sortedApps.length - 1 ? (
                    <Divider marginHorizontal={0} marginVertical={0} />
                  ) : null}
                </React.Fragment>
              ))}
            </View>

            {loadingMore ? (
              <View style={styles.loadMoreContainer}>
                <ActivityIndicator color={colors.brand.primary} />
              </View>
            ) : loadMoreError ? (
              <View style={styles.loadMoreContainer}>
                <Text style={[typo("Caption1", "Regular"), { color: colors.text.tertiary }]}>
                  앱 목록을 더 불러오지 못했어요.
                </Text>
                <TextButton size="small" onPress={handleLoadMore}>
                  다시 시도
                </TextButton>
              </View>
            ) : hasNext ? (
              <View style={styles.loadMoreContainer}>
                <TextButton size="small" onPress={handleLoadMore}>
                  더 보기
                </TextButton>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <FilledButton
          display="fill"
          size="large"
          onPress={handleSave}
          disabled={isSaving}
          isLoading={isSaving}
        >
          저장
        </FilledButton>
      </View>
    </View>
  );
};

const IosWidgetSettings = ({ onSaved }: { onSaved: () => void }) => {
  const queryClient = useQueryClient();
  const { apps, ...pagination } = useInAppsSuspense();
  const savedIds = useWidgetSelectedIdsSuspense();
  const { hasNext } = pagination;

  const persistSelection = useCallback(async (selectedIds: string[]) => {
    // 진행 중인 위젯 동기화 쿼리가 이전 선택으로 덮어쓰지 않도록 먼저 취소한다.
    await queryClient.cancelQueries({ queryKey: inappQueryKeys.widgetApps });
    const cachedWidgetApps = queryClient.getQueryData<InApp[]>(inappQueryKeys.widgetApps) ?? [];
    const allKnownApps = mergeApps(apps, cachedWidgetApps);
    const knownIds = new Set(allKnownApps.map(app => app.appId));
    const nextSelectedIds = hasNext ? selectedIds : selectedIds.filter(id => knownIds.has(id));
    const hasMissingSelection = nextSelectedIds.some(id => !knownIds.has(id));
    const saveIds = async () => {
      await widgetSelectionStorage.setSelectedIds(nextSelectedIds);
      queryClient.setQueryData(inappQueryKeys.widgetSelectedIds, nextSelectedIds);
    };

    if (nextSelectedIds.length === 0 || hasMissingSelection) {
      // 빈 선택이나 누락된 앱은 기존 위젯 목록 동기화 경로에서 조회한다.
      await syncInAppWidgetFromQuery(queryClient, nextSelectedIds, {
        forceFetch: hasMissingSelection,
        beforeSave: saveIds,
      });
    } else {
      await saveIds();
      await syncInAppWidget(allKnownApps, nextSelectedIds);
    }
  }, [apps, hasNext, queryClient]);

  return (
    <AidWidgetSettingContent
      apps={apps}
      savedIds={savedIds}
      persistSelection={persistSelection}
      pagination={pagination}
      onSaved={onSaved}
    />
  );
};

const AndroidWidgetSettings = ({ onSaved }: { onSaved: () => void }) => {
  const { colors } = useTheme();
  const [settings, setSettings] = useState<Awaited<ReturnType<typeof getAidWidgetSettings>> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      let current = await getAidWidgetSettings();
      if (active && current.apps.length === 0) {
        const apps = await getAllActiveInApps();
        if (!active) return;
        await saveAidAppsToWidget(apps);
        current = await getAidWidgetSettings();
      }
      if (active) setSettings(current);
    };
    void load().catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [attempt]);

  if (loadError || settings?.apps.length === 0) {
    return (
      <View style={styles.status}>
        <Text style={[typo("Body1", "Medium"), { color: colors.text.primary }]}>
          {loadError ? "미니앱 목록을 불러오지 못했어요." : "선택할 수 있는 미니앱이 없어요."}
        </Text>
        <FilledButton onPress={() => {
          setSettings(null);
          setLoadError(false);
          setAttempt(value => value + 1);
        }}>다시 시도</FilledButton>
      </View>
    );
  }
  if (!settings) return <WidgetSettingSkeleton />;

  const storedIds = settings.selectedAppIds ?? [];
  const availableIds = new Set(settings.apps.map(app => app.appId));
  const savedIds = storedIds.filter(id => availableIds.has(id));

  return (
    <AidWidgetSettingContent
      apps={settings.apps}
      savedIds={savedIds}
      persistSelection={ids => saveAidWidgetSelection(ids, storedIds)}
      onSaved={onSaved}
    />
  );
};

export const AidWidgetSettingPage = () => {
  const { colors } = useTheme();
  const navigation = useNavigation();
  const goBack = useCallback(() => {
    if (navigation.isFocused()) navigation.goBack();
  }, [navigation]);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background.default }]}
      edges={["top", "bottom", "left", "right"]}
    >
      <TopNavBar left={<TopNavBar.BackButton onPress={goBack} />}>
        <TopNavBar.Title hasBackButton>위젯 설정</TopNavBar.Title>
      </TopNavBar>
      <Suspense fallback={<WidgetSettingSkeleton />}>
        {Platform.OS === "ios"
          ? <IosWidgetSettings onSaved={goBack} />
          : <AndroidWidgetSettings onSaved={goBack} />}
      </Suspense>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 12,
    paddingBottom: 16,
    paddingHorizontal: 16,
    gap: 12,
  },
  scrollContentEmpty: {
    flexGrow: 1,
  },
  card: {
    borderRadius: shapes.large,
    paddingHorizontal: 16,
    paddingVertical: 4,
    overflow: "hidden",
  },
  loadMoreContainer: {
    alignItems: "center",
    paddingVertical: 8,
    gap: 4,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  status: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    paddingHorizontal: 16,
  },
});
