import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "@shared/theme";
import { typo } from "@shared/tokens";
import { formatDate } from "../lib/date";

export const DateRow = ({ date }: { date: string }) => {
  const { colors } = useTheme();

  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: colors.text.tertiary }]}>날짜</Text>
      <Text style={[styles.value, { color: colors.brand.primary }]}>{formatDate(date)}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  label: { ...typo("Headline", "Medium") },
  value: { ...typo("Headline", "Regular") },
});
