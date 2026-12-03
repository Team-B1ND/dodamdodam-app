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
    },
    onError: (error, request) => {
      const message = getWeekendStudyErrorMessage(error, "실 대여 신청에 실패했어요.");
      if (message) toast.error(message, { position: "top" });

      if (!axios.isAxiosError(error)) return;
      const code = error.response?.data?.code;

      if (STALE_ROOM_CODES.has(code)) {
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
