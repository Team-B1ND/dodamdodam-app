import { useQuery } from "@tanstack/react-query";
import { weekendStudyApi } from "@entities/weekend-study/api";
import { weekendStudyQueryKeys } from "@entities/weekend-study/api/queryKeys";
import type { WeekendStudyRoomStatus } from "@entities/weekend-study/types";
import { shouldRetryWeekendStudyQuery } from "../lib/error";

const fetchRoomStatus = async (date: string): Promise<WeekendStudyRoomStatus[]> => {
  const { data } = await weekendStudyApi.getRoomStatus(date);
  return data?.data ?? [];
};

export const useWeekendStudyRoomStatus = (date: string) =>
  useQuery({
    queryKey: weekendStudyQueryKeys.roomStatus(date),
    queryFn: () => fetchRoomStatus(date),
    retry: shouldRetryWeekendStudyQuery,
  });
