import { useCallback } from "react";
import * as Haptics from "expo-haptics";

export type HapticType =
  | "light"
  | "medium"
  | "heavy"
  | "soft"
  | "rigid"
  | "selection"
  | "success"
  | "warning"
  | "error";

const IMPACT_MAP: Record<string, Haptics.ImpactFeedbackStyle> = {
  light: Haptics.ImpactFeedbackStyle.Light,
  medium: Haptics.ImpactFeedbackStyle.Medium,
  heavy: Haptics.ImpactFeedbackStyle.Heavy,
  soft: Haptics.ImpactFeedbackStyle.Soft,
  rigid: Haptics.ImpactFeedbackStyle.Rigid,
};

const NOTIFICATION_MAP: Record<string, Haptics.NotificationFeedbackType> = {
  success: Haptics.NotificationFeedbackType.Success,
  warning: Haptics.NotificationFeedbackType.Warning,
  error: Haptics.NotificationFeedbackType.Error,
};

export const triggerHaptic = async (type: HapticType = "light") => {
  if (type === "selection") await Haptics.selectionAsync();
  else if (IMPACT_MAP[type] !== undefined) await Haptics.impactAsync(IMPACT_MAP[type]);
  else if (NOTIFICATION_MAP[type] !== undefined) await Haptics.notificationAsync(NOTIFICATION_MAP[type]);
  else return false;
  return true;
};

export const useHaptic = (type: HapticType = "light") =>
  useCallback(() => {
    triggerHaptic(type).catch(() => {});
  }, [type]);
