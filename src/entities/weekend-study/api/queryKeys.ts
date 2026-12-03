export const weekendStudyQueryKeys = {
  myPersonal: ["weekend-study", "my", "personal"] as const,
  myProject: ["weekend-study", "my", "project"] as const,
  roomStatus: (date: string) => ["weekend-study", "rooms", "status", date] as const,
  deadline: ["weekend-study", "deadline"] as const,
};
