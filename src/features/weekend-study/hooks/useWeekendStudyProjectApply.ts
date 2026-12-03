import { useCallback } from "react";
import axios from "axios";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  weekendStudyApi,
  weekendStudyQueryKeys,
  type WeekendStudyProjectRequest,
} from "@entities/weekend-study";
import { toast } from "@shared/ui";
import { getWeekendStudyErrorMessage } from "../lib/error";

const STALE_ROOM_CODES = new Set([
  "ROOM_ALREADY_RESERVED",
  "PERIOD_OVERLAPPED",
  "PROJECT_ROOM_BLOCKED",
  "PROJECT_ROOM_DISABLED",
]);

export const useWeekendStudyProjectApply = () => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (request: WeekendStudyProjectRequest) =>
      weekendStudyApi.createProject(request),
    onSuccess: (_data, request) => {
      void queryClient.invalidateQueries({ queryKey: weekendStudyQueryKeys.myProject });
      void queryClient.invalidateQueries({
        queryKey: weekendStudyQueryKeys.roomStatus(request.date),
      });
      toast.success("실 대여 신청이 완료되었어요.", { position: "top" });
    },
    onError: (error, request) => {
      const code = axios.isAxiosError(error) ? error.response?.data?.code : undefined;
      const message =
        code === "PERIOD_OVERLAPPED" && request.members.length > 0
          ? "참여 인원 중 같은 시간에 이미 신청한 학생이 있어요. 인원을 확인해 주세요."
          : getWeekendStudyErrorMessage(error, "실 대여 신청에 실패했어요.");
      if (message) toast.error(message, { position: "top" });

      if (!axios.isAxiosError(error)) return;

      if (!error.response || STALE_ROOM_CODES.has(code)) {
        void queryClient.invalidateQueries({
          queryKey: weekendStudyQueryKeys.roomStatus(request.date),
        });
        void queryClient.invalidateQueries({ queryKey: weekendStudyQueryKeys.myProject });
        void queryClient.invalidateQueries({ queryKey: weekendStudyQueryKeys.myPersonal });
      } else if (code === "NOT_APPLICATION_TIME") {
        void queryClient.invalidateQueries({ queryKey: weekendStudyQueryKeys.deadline });
      }
    },
  });

  const apply = useCallback(
    async (request: WeekendStudyProjectRequest): Promise<boolean> => {
      if (mutation.isPending) return false;

      try {
        await mutation.mutateAsync(request);
        return true;
      } catch {
        return false;
      }
    },
    [mutation],
  );

  return { apply, isLoading: mutation.isPending };
};
