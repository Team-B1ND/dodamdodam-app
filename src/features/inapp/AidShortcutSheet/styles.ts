import { StyleSheet } from "react-native";

const ICON_SIZE = 44;
const BADGE_SIZE = 22;

export const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
  content: {
    paddingTop: 8,
  },
  title: {
    textAlign: "center",
    marginBottom: 20,
  },
  group: {
    borderRadius: 20,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  icon: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    borderRadius: ICON_SIZE / 4,
  },
  badge: {
    position: "absolute",
    right: -5,
    bottom: -5,
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    borderWidth: 2,
    overflow: "hidden",
  },
  badgeIcon: {
    width: "100%",
    height: "100%",
  },
  text: {
    flex: 1,
    gap: 2,
  },
});
