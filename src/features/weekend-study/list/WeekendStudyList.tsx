import React, { useCallback } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useTheme } from "@shared/theme";
import { shapes, typo } from "@shared/tokens";
import { EmptyState, FilledButton, useOverlay } from "@shared/ui";
import { FullMoonFace } from "@shared/icons/illustration";
import { WeekendStudyCard } from "../card/WeekendStudyCard";
import { WeekendStudyCardSkeleton } from "../card/WeekendStudyCardSkeleton";
import {
  useWeekendStudyMyPersonal,
  useWeekendStudyMyProject,
} from "../hooks/useWeekendStudyList";
import { formatDate, toKst, toYmd } from "../lib/date";
import { formatPeriods } from "../lib/period";
import { WeekendStudyCancelDialog } from "./WeekendStudyCancelDialog";

interface WeekendStudyListProps {
  isOpen: boolean;
  onApply: () => void;
  onRetry?: () => void;
}

interface WeekendStudyListErrorProps {
  onRetry: () => void;
}

const WeekendStudyListError = ({ onRetry }: WeekendStudyListErrorProps) => {
  const { colors } = useTheme();

  return (
    <View style={[styles.stateCard, { backgroundColor: colors.background.surface }]}>
      <EmptyState
        icon={<FullMoonFace size={36} />}
        message="신청 내역을 불러올 수 없어요."
        cta={
          <FilledButton role="assistive" size="large" display="fill" onPress={onRetry}>
            다시 시도
          </FilledButton>
        }
      />
    </View>
  );
};

const WeekendStudyListComponent = ({
  isOpen,
  onApply,
  onRetry,
}: WeekendStudyListProps) => {
  const { colors } = useTheme();
  const overlay = useOverlay();
  const personal = useWeekendStudyMyPersonal();
  const project = useWeekendStudyMyProject();
  const isError = personal.isError || project.isError;
  const isFetching = personal.isFetching || project.isFetching;
  const { refetch: refetchPersonal } = personal;
  const { refetch: refetchProject } = project;

  const handleRetry = useCallback(() => {
    void refetchPersonal();
    void refetchProject();
    onRetry?.();
  }, [onRetry, refetchPersonal, refetchProject]);

  const handleOpenCancelDialog = useCallback(
    (id: string, isProject = false) => {
      overlay.open(({ isOpen: dialogOpen, close, exit, setDimClickHandler }) => (
        <WeekendStudyCancelDialog
          id={id}
          isProject={isProject}
          isOpen={dialogOpen}
          close={close}
          exit={exit}
          setDimClickHandler={setDimClickHandler}
        />
      ));
    },
    [overlay],
  );

  const hasData = personal.data !== undefined && project.data !== undefined;

  // 캐시된 목록이 있으면 재조회가 실패해도 목록을 유지한다.
  if (!hasData && (personal.isPending || project.isPending || isFetching)) {
    return <WeekendStudyCardSkeleton />;
  }

  if (!hasData && isError) {
    return <WeekendStudyListError onRetry={handleRetry} />;
  }

  const today = toYmd(toKst(new Date()));

  const items = [
    ...(personal.data ?? []).map((item) => ({ kind: "personal" as const, item })),
    ...(project.data ?? []).map((item) => ({ kind: "project" as const, item })),
  ].sort((a, b) => a.item.date.localeCompare(b.item.date));
  const hasParticipantCard = (project.data ?? []).some((item) => !item.isLeader);

  if (items.length === 0) {
    return (
      <View style={[styles.stateCard, { backgroundColor: colors.background.surface }]}>
        <EmptyState
          icon={<FullMoonFace size={36} />}
          message="아직 신청한 주말 자습이 없어요."
          cta={
            <FilledButton
              role="assistive"
              size="large"
              display="fill"
              disabled={!isOpen}
              onPress={onApply}
            >
              주말 자습 신청하기
            </FilledButton>
          }
        />
      </View>
    );
  }

  return (
    <View style={styles.list}>
      {items.map((entry) =>
        entry.kind === "personal" ? (
          <WeekendStudyCard
            key={entry.item.id}
            title="개별 자습"
            rows={[
              { label: "날짜", value: formatDate(entry.item.date) },
              { label: "시간", value: formatPeriods(entry.item.periods) },
            ]}
            onDelete={
              isOpen && entry.item.date >= today
                ? () => handleOpenCancelDialog(entry.item.id)
                : undefined
            }
          />
        ) : (
          <WeekendStudyCard
            key={entry.item.id}
            title={entry.item.name}
            subtitle={`실 대여 · ${entry.item.isLeader ? "대표" : "참여"}`}
            rows={[
              { label: "날짜", value: formatDate(entry.item.date) },
              { label: "희망 실", value: entry.item.room?.name ?? "-" },
              { label: "시간", value: formatPeriods(entry.item.periods) },
            ]}
            onDelete={
              isOpen && entry.item.isLeader && entry.item.date >= today
                ? () => handleOpenCancelDialog(entry.item.id, true)
                : undefined
            }
          />
        ),
      )}
      {hasParticipantCard ? (
        <Text style={[styles.note, { color: colors.text.placeholder }]}>
          실 대여 취소는 대표자만 할 수 있어요.
        </Text>
      ) : null}
    </View>
  );
};

export const WeekendStudyList = Object.assign(WeekendStudyListComponent, {
  Skeleton: WeekendStudyCardSkeleton,
  Error: WeekendStudyListError,
});

const styles = StyleSheet.create({
  stateCard: {
    padding: 16,
    borderRadius: shapes.large,
  },
  list: {
    gap: 12,
  },
  note: {
    ...typo("Caption1", "Medium"),
  },
});
