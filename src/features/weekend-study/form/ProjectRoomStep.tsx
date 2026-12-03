import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { WEEKEND_STUDY_PERIODS } from "@entities/weekend-study";
import type {
  WeekendStudyRoomPeriod,
  WeekendStudyRoomStatus,
} from "@entities/weekend-study";
import { useTheme } from "@shared/theme";
import type { SegmentedButtonData } from "@shared/ui/buttons/SegmentedButton";
import { shapes, typo } from "@shared/tokens";
import {
  EmptyState,
  FilledButton,
  SegmentedButton,
  Skeleton,
  toast,
} from "@shared/ui";
import { Calendar } from "@shared/icons/mono";
import { FullMoonFace } from "@shared/icons/illustration";
import { useWeekendStudyDeadline } from "../hooks/useWeekendStudyDeadline";
import {
  useWeekendStudyMyPersonal,
  useWeekendStudyMyProject,
} from "../hooks/useWeekendStudyList";
import { useWeekendStudyRoomStatus } from "../hooks/useWeekendStudyRoomStatus";
import { formatDate } from "../lib/date";
import { DEADLINE_CLOSED_MESSAGE, formatDeadlineNotice } from "../lib/deadline";
import { formatPeriodsWithHours } from "../lib/project";

export interface RoomSelection {
  roomId: number;
  roomName: string;
  periods: number[];
}

interface ProjectRoomStepProps {
  date: string;
  selection: RoomSelection | null;
  onChange: (next: RoomSelection | null) => void;
  onNext: () => void;
}

const FLOOR_ALL = "all";

const makeFloorSegments = (floors: number[], active: string): SegmentedButtonData[] => [
  { text: "전체", value: FLOOR_ALL, isActive: active === FLOOR_ALL },
  ...floors.map((floor) => ({
    text: `${floor}층`,
    value: String(floor),
    isActive: active === String(floor),
  })),
];

const nextSelection = (
  current: RoomSelection | null,
  room: WeekendStudyRoomStatus,
  period: number,
): RoomSelection | null => {
  const periods = current?.roomId === room.id ? current.periods : [];
  const sorted = [...periods].sort((a, b) => a - b);

  if (sorted.includes(period)) {
    const isEdge = period === sorted[0] || period === sorted[sorted.length - 1];
    if (!isEdge) return { roomId: room.id, roomName: room.name, periods: [period] };

    const rest = sorted.filter((value) => value !== period);
    return rest.length > 0 ? { roomId: room.id, roomName: room.name, periods: rest } : null;
  }

  const isAdjacent =
    sorted.length > 0 &&
    (period === sorted[0] - 1 || period === sorted[sorted.length - 1] + 1);

  return {
    roomId: room.id,
    roomName: room.name,
    periods: isAdjacent ? [...sorted, period].sort((a, b) => a - b) : [period],
  };
};

const Legend = () => {
  const { colors } = useTheme();
  const items = [
    { label: "예약 가능", style: { backgroundColor: colors.fill.secondary } },
    { label: "예약됨 (다른 팀)", style: { backgroundColor: colors.fill.secondary, opacity: 0.5 } },
    {
      label: "신청함 (내 다른 신청)",
      style: {
        backgroundColor: colors.fill.secondary,
        opacity: 0.5,
        borderWidth: 1,
        borderColor: colors.border.strong,
      },
    },
    { label: "사용 제한", style: { borderWidth: 1, borderColor: colors.text.primary } },
    { label: "내가 선택한 시간", style: { backgroundColor: colors.brand.primary } },
  ];

  return (
    <View style={styles.legend}>
      {items.map((item) => (
        <View key={item.label} style={styles.legendItem}>
          <View style={[styles.legendSwatch, item.style]} />
          <Text style={[styles.legendLabel, { color: colors.text.tertiary }]}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
};

interface CellProps {
  period: WeekendStudyRoomPeriod | undefined;
  applied: boolean;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}

const Cell = ({ period, applied, selected, disabled, onPress }: CellProps) => {
  const { colors } = useTheme();
  const status = period?.status ?? "RESERVED";

  let content: React.ReactNode;
  const boxStyle: Record<string, unknown> = { backgroundColor: colors.fill.secondary };

  if (selected) {
    boxStyle.backgroundColor = colors.brand.primary;
    content = <Text style={[styles.cellText, { color: colors.static.white }]}>선택됨</Text>;
  } else if (applied) {
    boxStyle.opacity = 0.5;
    content = <Text style={[styles.cellMuted, { color: colors.text.placeholder }]}>신청함</Text>;
  } else if (status === "RESERVED") {
    boxStyle.opacity = 0.5;
    content = <Text style={[styles.cellMuted, { color: colors.text.placeholder }]}>예약됨</Text>;
  } else if (status === "BLOCKED") {
    boxStyle.backgroundColor = "transparent";
    content = (
      <>
        <Text style={[styles.cellText, { color: colors.text.primary }]}>사용 제한</Text>
        {period?.reason ? (
          <Text style={[styles.cellReason, { color: colors.text.tertiary }]} numberOfLines={1}>
            {period.reason}
          </Text>
        ) : null}
      </>
    );
  } else {
    content = <Text style={[styles.cellText, { color: colors.text.primary }]}>+ 예약 가능</Text>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: disabled && status === "AVAILABLE" }}
      onPress={onPress}
      style={[styles.cell, boxStyle]}
    >
      {content}
    </Pressable>
  );
};

interface BoardProps {
  rooms: WeekendStudyRoomStatus[];
  appliedHours: ReadonlySet<number>;
  selection: RoomSelection | null;
  disabled: boolean;
  onChange: (next: RoomSelection | null) => void;
}

const Board = ({ rooms, appliedHours, selection, disabled, onChange }: BoardProps) => {
  const { colors } = useTheme();
  const floors = useMemo(
    () => [...new Set(rooms.map((room) => room.floor))].sort((a, b) => a - b),
    [rooms],
  );
  const [chosenFloor, setChosenFloor] = useState(FLOOR_ALL);
  const activeFloor =
    chosenFloor !== FLOOR_ALL && floors.some((floor) => String(floor) === chosenFloor)
      ? chosenFloor
      : FLOOR_ALL;
  const segments = useMemo(() => makeFloorSegments(floors, activeFloor), [floors, activeFloor]);
  const setSegments = useCallback(
    (action: React.SetStateAction<SegmentedButtonData[]>) => {
      const next = typeof action === "function" ? action(segments) : action;
      setChosenFloor(next.find((segment) => segment.isActive)?.value ?? FLOOR_ALL);
    },
    [segments],
  );
  const visibleRooms = useMemo(
    () => (activeFloor === FLOOR_ALL ? rooms : rooms.filter((room) => String(room.floor) === activeFloor)),
    [activeFloor, rooms],
  );

  const handlePress = useCallback(
    (room: WeekendStudyRoomStatus, period: WeekendStudyRoomPeriod | undefined, hour: number) => {
      const status = period?.status ?? "RESERVED";

      if (appliedHours.has(hour) && status === "AVAILABLE") {
        toast.error("이미 신청한 시간입니다.", { position: "bottom" });
        return;
      }
      if (status === "RESERVED") {
        toast.error("이미 예약된 시간입니다.", { position: "bottom" });
        return;
      }
      if (status === "BLOCKED") {
        toast.error(
          `사용할 수 없는 시간입니다${period?.reason ? ` (사유: ${period.reason})` : ""}.`,
          { position: "bottom" },
        );
        return;
      }
      if (disabled) return;

      onChange(nextSelection(selection, room, hour));
    },
    [appliedHours, disabled, onChange, selection],
  );

  return (
    <View style={styles.boardBody}>
      <SegmentedButton data={segments} setData={setSegments} />

      <View style={styles.grid}>
        <View style={styles.gridRow}>
          <Text style={[styles.roomLabel, styles.headerLabel, { color: colors.text.tertiary }]}>실</Text>
          {WEEKEND_STUDY_PERIODS.map((hour) => (
            <Text key={hour} style={[styles.periodHeader, { color: colors.text.tertiary }]}>
              {hour}–{hour + 1}시
            </Text>
          ))}
        </View>

        {visibleRooms.map((room) => (
          <View key={room.id} style={styles.gridRow}>
            <Text style={[styles.roomLabel, { color: colors.text.primary }]} numberOfLines={2}>
              {room.name}
            </Text>
            {WEEKEND_STUDY_PERIODS.map((hour) => {
              const period = room.periods.find((item) => item.period === hour);
              const selected = selection?.roomId === room.id && selection.periods.includes(hour);

              return (
                <Cell
                  key={hour}
                  period={period}
                  applied={appliedHours.has(hour)}
                  selected={selected}
                  disabled={disabled}
                  onPress={() => handlePress(room, period, hour)}
                />
              );
            })}
          </View>
        ))}
      </View>

      <Legend />
    </View>
  );
};

const BoardSkeleton = () => (
  <View style={styles.boardBody}>
    <Skeleton width="100%" height={44} radius={12} />
    <View style={styles.grid}>
      {[0, 1, 2, 3].map((row) => (
        <Skeleton key={row} width="100%" height={40} radius={10} />
      ))}
    </View>
  </View>
);

export const ProjectRoomStep = ({ date, selection, onChange, onNext }: ProjectRoomStepProps) => {
  const { colors } = useTheme();
  const { deadline, isOpen, isClosed } = useWeekendStudyDeadline();
  const query = useWeekendStudyRoomStatus(date);
  const rooms = query.data;
  const { data: myPersonal } = useWeekendStudyMyPersonal();
  const { data: myProject } = useWeekendStudyMyProject();

  const appliedHours = useMemo(() => {
    const hours = new Set<number>();
    for (const item of [...(myPersonal ?? []), ...(myProject ?? [])]) {
      if (item.date === date) item.periods.forEach((hour) => hours.add(hour));
    }
    return hours;
  }, [date, myPersonal, myProject]);

  useEffect(() => {
    if (!selection || !rooms) return;
    const room = rooms.find((item) => item.id === selection.roomId);
    const available = selection.periods.every(
      (hour) =>
        !appliedHours.has(hour) &&
        room?.periods.find((item) => item.period === hour)?.status === "AVAILABLE",
    );
    if (!available) onChange(null);
  }, [rooms, appliedHours]); // eslint-disable-line react-hooks/exhaustive-deps

  const summary = selection
    ? `${selection.roomName} · ${formatPeriodsWithHours(selection.periods)}`
    : "시간표에서 실과 시간을 선택하세요";

  const noticeText = isClosed ? DEADLINE_CLOSED_MESSAGE : isOpen ? formatDeadlineNotice(deadline) : null;

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.text.primary }]}>실 예약 현황</Text>
          <View style={styles.dateRow}>
            <Text style={[styles.date, { color: colors.brand.primary }]}>{formatDate(date)}</Text>
            <Calendar size={18} color={colors.brand.primary} />
          </View>
        </View>

        {noticeText ? (
          <Text
            style={[styles.notice, { color: isClosed ? colors.status.error : colors.text.placeholder }]}
          >
            {noticeText}
          </Text>
        ) : null}

        {rooms === undefined && (query.isPending || query.isFetching) ? <BoardSkeleton /> : null}

        {rooms === undefined && query.isError && !query.isFetching ? (
          <View style={[styles.errorCard, { backgroundColor: colors.background.surface }]}>
            <EmptyState
              icon={<FullMoonFace size={36} />}
              message="실 예약 현황을 불러올 수 없어요."
              cta={
                <FilledButton
                  role="assistive"
                  size="large"
                  display="fill"
                  onPress={() => void query.refetch()}
                >
                  다시 시도
                </FilledButton>
              }
            />
          </View>
        ) : null}

        {rooms && rooms.length === 0 ? (
          <View style={[styles.errorCard, { backgroundColor: colors.background.surface }]}>
            <EmptyState icon={<FullMoonFace size={36} />} message="예약할 수 있는 실이 없어요." />
          </View>
        ) : null}

        {rooms && rooms.length > 0 ? (
          <>
            <Board
              rooms={rooms}
              appliedHours={appliedHours}
              selection={selection}
              disabled={!isOpen}
              onChange={onChange}
            />

            <View style={[styles.summary, { backgroundColor: colors.background.surface }]}>
              <Text style={[styles.summaryLabel, { color: colors.text.tertiary }]}>선택한 실</Text>
              <Text
                style={[
                  styles.summaryValue,
                  { color: selection ? colors.text.primary : colors.text.placeholder },
                ]}
                numberOfLines={1}
              >
                {summary}
              </Text>
            </View>
          </>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <FilledButton
          size="large"
          display="fill"
          disabled={!isOpen || !selection}
          onPress={onNext}
        >
          다음
        </FilledButton>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, gap: 12 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { ...typo("Headline", "Medium") },
  dateRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  date: { ...typo("Body1", "Medium") },
  notice: { ...typo("Caption2", "Regular"), lineHeight: 18 },
  boardBody: { gap: 12 },
  grid: { gap: 8 },
  gridRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  roomLabel: { width: 60, ...typo("Caption1", "SemiBold") },
  headerLabel: { ...typo("Caption2", "Regular") },
  periodHeader: { flex: 1, textAlign: "center", ...typo("Caption2", "Regular") },
  cell: {
    flex: 1,
    minHeight: 40,
    borderRadius: shapes.small,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  cellText: { ...typo("Caption1", "Medium") },
  cellMuted: { ...typo("Caption2", "Regular") },
  cellReason: { ...typo("Caption2", "Regular"), fontSize: 10 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  legendSwatch: { width: 10, height: 10, borderRadius: 3 },
  legendLabel: { ...typo("Caption2", "Regular") },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: shapes.medium,
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  summaryLabel: { ...typo("Body2", "Medium") },
  summaryValue: { ...typo("Body2", "Medium"), flexShrink: 1, textAlign: "right" },
  errorCard: { borderRadius: shapes.large, paddingVertical: 16 },
  footer: { paddingHorizontal: 16, paddingBottom: 12 },
});
