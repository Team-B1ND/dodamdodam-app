import { basicApiHandler } from "@entities/api/common";
import type { ApiResponse } from "@shared/types";
import type {
  WeekendStudyDeadline,
  WeekendStudyPersonal,
  WeekendStudyPersonalRequest,
  WeekendStudyProject,
  WeekendStudyProjectRequest,
  WeekendStudyRoomStatus,
} from "@entities/weekend-study/types";

export const weekendStudyApi = {
  getMyPersonal: () =>
    basicApiHandler.get<ApiResponse<WeekendStudyPersonal[]>>(
      "/weekendstudy/my/personal",
    ),

  getMyProject: () =>
    basicApiHandler.get<ApiResponse<WeekendStudyProject[]>>(
      "/weekendstudy/my/project",
    ),

  getDeadline: () =>
    basicApiHandler.get<ApiResponse<WeekendStudyDeadline | null | undefined>>(
      "/weekendstudy/deadline",
    ),

  createPersonal: (body: WeekendStudyPersonalRequest) =>
    basicApiHandler.post<ApiResponse>("/weekendstudy/personal", body),

  createProject: (body: WeekendStudyProjectRequest) =>
    basicApiHandler.post<ApiResponse>("/weekendstudy/project", body, {
      timeout: 30000,
    }),

  getRoomStatus: (date: string) =>
    basicApiHandler.get<ApiResponse<WeekendStudyRoomStatus[]>>(
      "/weekendstudy/rooms/status",
      { params: { date } },
    ),

  updatePersonal: (id: string, body: WeekendStudyPersonalRequest) =>
    basicApiHandler.patch<ApiResponse>(`/weekendstudy/personal/${id}`, body),

  cancel: (id: string) =>
    basicApiHandler.delete<ApiResponse>(`/weekendstudy/${id}`),
};
