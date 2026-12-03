import React, { useCallback } from "react";
import { StyleSheet, Text } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { StackNavigationProp } from "@react-navigation/stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shared/theme";
import { typo } from "@shared/tokens";
import { RefreshView, TopNavBar } from "@shared/ui";
import { Plus } from "@shared/icons/mono";
import { weekendStudyQueryKeys } from "@entities/weekend-study";
import {
  DEADLINE_CLOSED_MESSAGE,
  WeekendStudyList,
  useWeekendStudyDeadline,
} from "@features/weekend-study";

type WeekendStudyStackParamList = {
  WeekendStudy: undefined;
  WeekendStudyApply: undefined;
};

type WeekendStudyNavigation = StackNavigationProp<
  WeekendStudyStackParamList,
  "WeekendStudy"
>;

const REFRESH_QUERY_KEYS = [
  weekendStudyQueryKeys.myPersonal,
  weekendStudyQueryKeys.myProject,
  weekendStudyQueryKeys.deadline,
] as const;

export const WeekendStudyPage = () => {
  const { colors } = useTheme();
  const navigation = useNavigation<WeekendStudyNavigation>();
  const {
    isOpen,
    isClosed,
    isError,
    refetch: refetchDeadline,
  } = useWeekendStudyDeadline();

  const handleGoBack = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  const handleApply = useCallback(() => {
    navigation.navigate("WeekendStudyApply");
  }, [navigation]);

  const handleRetry = useCallback(() => {
    void refetchDeadline();
  }, [refetchDeadline]);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background.default }]}
      edges={["top", "bottom", "left", "right"]}
    >
      <TopNavBar
        left={<TopNavBar.BackButton onPress={handleGoBack} />}
        right={
          <TopNavBar.IconButton
            icon={<Plus />}
            disabled={!isOpen}
            onPress={handleApply}
          />
        }
      >
        <TopNavBar.Title hasBackButton>주말 자습</TopNavBar.Title>
      </TopNavBar>

      <RefreshView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        queryKeys={REFRESH_QUERY_KEYS}
      >
        {isClosed ? (
          <Text style={[styles.closedNotice, { color: colors.status.error }]}>
            {DEADLINE_CLOSED_MESSAGE}
          </Text>
        ) : null}

        {isError ? (
          <Text style={[styles.closedNotice, { color: colors.status.error }]}>
            신청 가능 시간을 확인하지 못했어요. 아래로 당겨서 새로고침해 주세요.
          </Text>
        ) : null}

        <WeekendStudyList
          isOpen={isOpen}
          onApply={handleApply}
          onRetry={handleRetry}
        />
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
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 12,
  },
  closedNotice: {
    ...typo("Caption2", "Medium"),
  },
});
