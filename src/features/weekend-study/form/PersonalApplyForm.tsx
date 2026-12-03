import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@shared/theme";
import { typo } from "@shared/tokens";
import { FilledButton } from "@shared/ui";
import { useWeekendStudyDeadline } from "../hooks/useWeekendStudyDeadline";
import {
  useWeekendStudyMyPersonal,
  useWeekendStudyMyProject,
} from "../hooks/useWeekendStudyList";
import { useWeekendStudyPersonalApply } from "../hooks/useWeekendStudyPersonalApply";
import { formatDate, getUpcomingSunday } from "../lib/date";
import {
  DEADLINE_CLOSED_MESSAGE,
  formatDeadlineNotice,
} from "../lib/deadline";
import { PersonalPeriodPicker } from "./PersonalPeriodPicker";

const EMPTY_PERIOD_ERROR = "시간을 1개 이상 선택해주세요.";

export interface PersonalApplyFormProps {
  onSuccess: (result: { date: string; periods: number[] }) => void;
}

export const PersonalApplyForm = ({ onSuccess }: PersonalApplyFormProps) => {
  const { colors } = useTheme();
  const targetDate = useMemo(() => getUpcomingSunday(), []);

  const { deadline, isOpen, isClosed } = useWeekendStudyDeadline();
  const personalQuery = useWeekendStudyMyPersonal();
  const projectQuery = useWeekendStudyMyProject();
  const myPersonal = personalQuery.data;
  const myProject = projectQuery.data;
  const { apply, isLoading } = useWeekendStudyPersonalApply();

  const [selectedPeriods, setSelectedPeriods] = useState<number[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const appliedPeriods = useMemo(() => {
    const set = new Set<number>();

    for (const item of myPersonal ?? []) {
      if (item.date === targetDate) {
        for (const period of item.periods) set.add(period);
      }
    }

    for (const item of myProject ?? []) {
      if (item.date === targetDate) {
        for (const period of item.periods) set.add(period);
      }
    }

    return set;
  }, [myPersonal, myProject, targetDate]);

  const isReady = myPersonal !== undefined && myProject !== undefined;
  const loadFailed = !isReady && (personalQuery.isError || projectQuery.isError);
  const canApply = isOpen && isReady;

  const existingPersonal = useMemo(
    () => myPersonal?.find((item) => item.date === targetDate),
    [myPersonal, targetDate],
  );

  const handleRetryLoad = useCallback(() => {
    void personalQuery.refetch();
    void projectQuery.refetch();
  }, [personalQuery, projectQuery]);

  // 409 재조회 등으로 이미 신청된 교시가 갱신되면 선택 목록에서 제외한다.
  useEffect(() => {
    setSelectedPeriods((prev) => {
      const next = prev.filter((period) => !appliedPeriods.has(period));
      return next.length === prev.length ? prev : next;
    });
  }, [appliedPeriods]);

  const handleTogglePeriod = useCallback(
    (period: number) => {
      if (!canApply || appliedPeriods.has(period)) return;

      const next = selectedPeriods.includes(period)
        ? selectedPeriods.filter((p) => p !== period)
        : [...selectedPeriods, period];
      setSelectedPeriods(next);
      if (next.length > 0) setValidationError(null);
    },
    [canApply, appliedPeriods, selectedPeriods],
  );

  const handleSubmit = useCallback(async () => {
    if (!canApply || isLoading) return;

    const periods = selectedPeriods
      .filter((period) => !appliedPeriods.has(period))
      .sort((a, b) => a - b);

    if (periods.length === 0) {
      setValidationError(EMPTY_PERIOD_ERROR);
      return;
    }

    setValidationError(null);
    const succeeded = await apply({ date: targetDate, periods }, existingPersonal);
    if (succeeded) {
      const all = [...new Set([...(existingPersonal?.periods ?? []), ...periods])];
      onSuccess({ date: targetDate, periods: all.sort((a, b) => a - b) });
    }
  }, [
    canApply,
    isLoading,
    selectedPeriods,
    appliedPeriods,
    apply,
    existingPersonal,
    targetDate,
    onSuccess,
  ]);

  const noticeText = isClosed
    ? DEADLINE_CLOSED_MESSAGE
    : isOpen
      ? formatDeadlineNotice(deadline)
      : null;

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {loadFailed ? (
          <View style={styles.loadError}>
            <Text style={[styles.notice, { color: colors.status.error }]}>
              내 신청 내역을 불러오지 못했어요.
            </Text>
            <FilledButton
              role="assistive"
              size="large"
              display="fill"
              onPress={handleRetryLoad}
            >
              다시 시도
            </FilledButton>
          </View>
        ) : null}

        {noticeText ? (
          <Text
            style={[
              styles.notice,
              { color: isClosed ? colors.status.error : colors.text.placeholder },
            ]}
          >
            {noticeText}
          </Text>
        ) : null}

        <View style={styles.dateRow}>
          <Text style={[styles.dateLabel, { color: colors.text.tertiary }]}>
            날짜
          </Text>
          <Text style={[styles.dateValue, { color: colors.brand.primary }]}>
            {formatDate(targetDate)}
          </Text>
        </View>

        <PersonalPeriodPicker
          selectedPeriods={selectedPeriods}
          appliedPeriods={appliedPeriods}
          disabled={!canApply}
          errorMessage={canApply ? validationError : null}
          onToggle={handleTogglePeriod}
        />
      </ScrollView>

      <View style={styles.footer}>
        <FilledButton
          size="large"
          display="fill"
          disabled={!canApply}
          isLoading={isLoading}
          onPress={handleSubmit}
        >
          자습 신청하기
        </FilledButton>
      </View>
    </View>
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
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: 24,
    gap: 20,
  },
  notice: {
    ...typo("Caption2", "Regular"),
    lineHeight: 18,
  },
  loadError: {
    gap: 12,
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  dateLabel: {
    ...typo("Headline", "Medium"),
  },
  dateValue: {
    ...typo("Headline", "Regular"),
  },
  footer: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
});
