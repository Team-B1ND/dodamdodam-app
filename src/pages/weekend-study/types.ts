export interface WeekendStudyApplyDoneParams {
  date: string;
  periods: number[];
  project?: {
    name: string;
    roomName: string;
    memberCount: number;
  };
}
