import { formatPeriods } from "./period";

export const PROJECT_NAME_MAX = 20;
export const PROJECT_DESCRIPTION_MIN = 10;
export const PROJECT_DESCRIPTION_MAX = 250;

export const isValidProjectName = (name: string) => {
  const length = name.trim().length;
  return length > 0 && length <= PROJECT_NAME_MAX;
};

export const isValidProjectDescription = (description: string) => {
  const length = description.trim().length;
  return length >= PROJECT_DESCRIPTION_MIN && length <= PROJECT_DESCRIPTION_MAX;
};

export const formatPeriodsWithHours = (periods: number[]): string =>
  `${formatPeriods(periods)} (${periods.length}시간)`;
