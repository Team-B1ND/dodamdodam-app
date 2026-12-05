import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@shared/theme";
import { typo } from "@shared/tokens";
import { XmarkCircle } from "@shared/icons/mono";
import type { StudentMember } from "../hooks/useNightStudyForm";
import { StudentAvatar } from "./StudentAvatar";

interface MemberAvatarProps {
  member: StudentMember;
  onRemove?: () => void;
}

export const MemberAvatar = ({ member, onRemove }: MemberAvatarProps) => {
  const { colors } = useTheme();

  return (
    <View style={styles.memberItem}>
      <View>
        <StudentAvatar size={38} profileImage={member.profileImage} />
        {onRemove && (
          <Pressable hitSlop={6} style={styles.removeButton} onPress={onRemove}>
            <XmarkCircle size={16} color={colors.text.tertiary} />
          </Pressable>
        )}
      </View>
      <Text numberOfLines={1} style={[styles.memberName, { color: colors.text.secondary }]}>
        {member.name}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  memberItem: {
    alignItems: "center",
    gap: 4,
    width: 48,
  },
  removeButton: {
    position: "absolute",
    right: -5,
    top: -5,
  },
  memberName: {
    ...typo("Caption1", "Bold"),
    textAlign: "center",
  },
});
