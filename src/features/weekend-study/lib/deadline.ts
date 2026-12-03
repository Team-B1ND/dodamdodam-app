import { toKst } from "./date";
import type {
  DayOfWeek,
  WeekendStudyDeadline,
  WeekendStudyTime,
} from "@entities/weekend-study/types";

export const DEADLINE_CLOSED_MESSAGE =
  "신청이 마감되었습니다. 변경은 관리자에게 문의하세요.";

const DEFAULT_DEADLINE_DAY_LABEL = "당일";
const DEFAULT_DEADLINE_TIME = "17:00";

const DAY_OF_WEEK_VALUE: Record<DayOfWeek, number> = {
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
  SUNDAY: 7,
};

const DAY_OF_WEEK_LABEL: Record<DayOfWeek, string> = {
  MONDAY: "월요일",
  TUESDAY: "화요일",
  WEDNESDAY: "수요일",
  THURSDAY: "목요일",
  FRIDAY: "금요일",
  SATURDAY: "토요일",
  SUNDAY: "당일",
};

export interface NormalizedDeadlineTime {
  hour: number;
  minute: number;
  second: number;
}

const clampTimePart = (value: number, max: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(Math.trunc(value), 0), max);
};

/** "HH:mm:ss" 문자열 또는 { hour, minute, second? } 객체를 시·분·초로 정규화한다. */
export const normalizeDeadlineTime = (
  time: WeekendStudyTime | null | undefined,
): NormalizedDeadlineTime => {
  if (typeof time === "string") {
    const [hours = 0, minutes = 0, seconds = 0] = time
      .trim()
      .split(":")
      .map(Number);
    return {
      hour: clampTimePart(hours, 23),
      minute: clampTimePart(minutes, 59),
      second: clampTimePart(seconds, 59),
    };
  }

  if (time && typeof time === "object") {
    return {
      hour: clampTimePart(Number(time.hour), 23),
      minute: clampTimePart(Number(time.minute), 59),
      second: clampTimePart(Number(time.second ?? 0), 59),
    };
  }

  return { hour: 0, minute: 0, second: 0 };
};

const parseTimeToSeconds = (time: WeekendStudyTime): number => {
  const { hour, minute, second } = normalizeDeadlineTime(time);
  return hour * 3600 + minute * 60 + second;
};

const getIsoDayOfWeek = (date: Date): number => {
  const day = date.getDay();
  return day === 0 ? 7 : day;
};

/**
 * 서버 WeekendStudyDeadlineService.isWithinRange와 동일한 신청 기간 판정.
 * 마감 설정이 없으면 제한 없이 신청 가능한 것으로 본다.
 */
export const isWithinDeadline = (
  deadline: WeekendStudyDeadline | null | undefined,
  now = new Date(),
): boolean => {
  if (!deadline) return true;

  const kst = toKst(now);
  const currentDayValue = getIsoDayOfWeek(kst);
  const startDayValue = DAY_OF_WEEK_VALUE[deadline.startDayOfWeek];
  const endDayValue = DAY_OF_WEEK_VALUE[deadline.endDayOfWeek];
  if (!startDayValue || !endDayValue) return true;

  const currentSeconds =
    kst.getHours() * 3600 + kst.getMinutes() * 60 + kst.getSeconds();
  const startSeconds = parseTimeToSeconds(deadline.startTime);
  const endSeconds = parseTimeToSeconds(deadline.endTime);

  const isBeforeStart =
    currentDayValue < startDayValue ||
    (currentDayValue === startDayValue && currentSeconds < startSeconds);
  const isAfterEnd =
    currentDayValue > endDayValue ||
    (currentDayValue === endDayValue && currentSeconds >= endSeconds);

  if (startDayValue <= endDayValue) {
    if (isBeforeStart) return false;
    if (isAfterEnd) return false;
    return true;
  }

  // 주를 넘어가는 범위(예: 일요일 시작 ~ 금요일 마감)
  if (isAfterEnd && isBeforeStart) return false;
  return true;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

/** 다음 신청 기간 시작·마감 경계까지 남은 ms를 반환한다. */
export const getMsUntilNextDeadlineTransition = (
  deadline: WeekendStudyDeadline,
  now = new Date(),
): number => {
  const startDayValue = DAY_OF_WEEK_VALUE[deadline.startDayOfWeek];
  const endDayValue = DAY_OF_WEEK_VALUE[deadline.endDayOfWeek];
  if (!startDayValue || !endDayValue) return WEEK_MS;

  const kst = toKst(now);
  const currentMs =
    (getIsoDayOfWeek(kst) - 1) * DAY_MS +
    (kst.getHours() * 3600 + kst.getMinutes() * 60 + kst.getSeconds()) * 1000 +
    kst.getMilliseconds();

  const startMs =
    (startDayValue - 1) * DAY_MS + parseTimeToSeconds(deadline.startTime) * 1000;
  const endMs =
    (endDayValue - 1) * DAY_MS + parseTimeToSeconds(deadline.endTime) * 1000;

  const msUntil = (targetMs: number) => {
    const diff = targetMs - currentMs;
    return diff > 0 ? diff : diff + WEEK_MS;
  };

  return Math.min(msUntil(startMs), msUntil(endMs)) + 50;
};

/** "17:00:00" 또는 { hour: 17, minute: 0 } → "17:00" */
export const formatDeadlineTime = (time: WeekendStudyTime): string => {
  const { hour, minute } = normalizeDeadlineTime(time);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
};

export const formatDeadlineNotice = (
  deadline?: WeekendStudyDeadline | null,
): string => {
  const dayLabel = deadline
    ? (DAY_OF_WEEK_LABEL[deadline.endDayOfWeek] ?? DEFAULT_DEADLINE_DAY_LABEL)
    : DEFAULT_DEADLINE_DAY_LABEL;
  const time = deadline
    ? formatDeadlineTime(deadline.endTime)
    : DEFAULT_DEADLINE_TIME;
  return `주의: 신청은 ${dayLabel} ${time}에 마감됩니다.\n${time} 이후 변경은 관리자에게 문의하세요.`;
};
