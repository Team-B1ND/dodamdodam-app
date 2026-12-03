import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useQuery } from "@tanstack/react-query";
import { userApi } from "@entities/user/api";
import { userQueryKeys } from "@entities/user/api/queryKeys";
import type { User } from "@entities/user/types";
import { useTheme } from "@shared/theme";
import { shapes, typo } from "@shared/tokens";
import { FilledButton, TextField } from "@shared/ui";
import { Checkmark, People, XmarkCircle } from "@shared/icons/mono";
import {
  StudentAddSheet,
  StudentAvatar,
  TeamAddSheet,
  useNightStudyForm,
  type StudentMember,
} from "@features/night-study";
import { useWeekendStudyProjectApply } from "../hooks/useWeekendStudyProjectApply";
import { formatDate } from "../lib/date";
import {
  PROJECT_DESCRIPTION_MAX,
  PROJECT_DESCRIPTION_MIN,
  PROJECT_NAME_MAX,
  formatPeriodsWithHours,
  isValidProjectDescription,
  isValidProjectName,
} from "../lib/project";
import type { RoomSelection } from "./ProjectRoomStep";

export interface ProjectApplyResult {
  date: string;
  periods: number[];
  projectName: string;
  roomName: string;
  memberCount: number;
}

interface ProjectApplyFormProps {
  date: string;
  selection: RoomSelection;
  onSuccess: (result: ProjectApplyResult) => void;
}

const fetchMe = async (): Promise<User> => {
  const { data } = await userApi.getMe();
  return data.data;
};

const InfoRow = ({ label, value }: { label: string; value: string }) => {
  const { colors } = useTheme();

  return (
    <View style={styles.infoRow}>
      <Text style={[styles.infoLabel, { color: colors.text.primary }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: colors.text.primary }]}>{value}</Text>
    </View>
  );
};

const MemberChip = ({ member, onRemove }: { member: StudentMember; onRemove: () => void }) => {
  const { colors } = useTheme();

  return (
    <View style={styles.chip}>
      <StudentAvatar size={38} profileImage={member.profileImage} />
      <Pressable hitSlop={8} onPress={onRemove} style={styles.chipRemove}>
        <XmarkCircle size={16} color={colors.text.placeholder} />
      </Pressable>
      <Text style={[styles.chipName, { color: colors.text.primary }]} numberOfLines={1}>
        {member.name}
      </Text>
    </View>
  );
};

export const ProjectApplyForm = ({ date, selection, onSuccess }: ProjectApplyFormProps) => {
  const { colors } = useTheme();
  const studentSheetRef = useRef<BottomSheetModal>(null);
  const teamSheetRef = useRef<BottomSheetModal>(null);

  const { data: me } = useQuery({ queryKey: userQueryKeys.me, queryFn: fetchMe });
  // 심야자습의 인원·팀 선택 상태와 시트를 그대로 쓴다.
  const { project } = useNightStudyForm();
  const { apply, isLoading } = useWeekendStudyProjectApply();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const teamMemberIds = useMemo(
    () => project.teams.flatMap((team) => team.members.map((member) => member.id)),
    [project.teams],
  );

  // 대표를 뺀 참여자. 개별로 고른 인원과 팀 인원이 겹치면 한 번만 센다.
  const others = useMemo(() => {
    const all = [...project.members, ...project.teams.flatMap((team) => team.members)];
    return all.filter(
      (member, index) =>
        member.id !== me?.publicId && all.findIndex((candidate) => candidate.id === member.id) === index,
    );
  }, [project.members, project.teams, me?.publicId]);

  const nameInvalid = name.length > 0 && !isValidProjectName(name);
  const descriptionInvalid = description.length > 0 && !isValidProjectDescription(description);
  const canSubmit =
    !!me && isValidProjectName(name) && isValidProjectDescription(description) && !isLoading;

  const handleSubmit = useCallback(async () => {
    if (!canSubmit || !me) return;

    const succeeded = await apply({
      name: name.trim(),
      description: description.trim(),
      date,
      periods: selection.periods,
      members: others.map((member) => member.id),
      roomId: selection.roomId,
    });

    if (succeeded) {
      onSuccess({
        date,
        periods: selection.periods,
        projectName: name.trim(),
        roomName: selection.roomName,
        memberCount: others.length + 1,
      });
    }
  }, [apply, canSubmit, date, description, me, name, onSuccess, others, selection]);

  const individualMembers = project.members.filter(
    (member) => member.id !== me?.publicId && !teamMemberIds.includes(member.id),
  );

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.info}>
          <InfoRow label="실" value={selection.roomName} />
          <InfoRow label="날짜" value={formatDate(date)} />
          <InfoRow label="시간" value={formatPeriodsWithHours(selection.periods)} />
        </View>

        <Text style={[styles.sectionTitle, { color: colors.text.primary }]}>실 대여 정보</Text>

        <TextField
          label="프로젝트명"
          value={name}
          onChangeText={setName}
          isError={nameInvalid}
          supportingText={`${PROJECT_NAME_MAX}자 이내로 작성해주세요.`}
        />
        <TextField
          label="프로젝트 개요"
          value={description}
          onChangeText={setDescription}
          isError={descriptionInvalid}
          supportingText={`${PROJECT_DESCRIPTION_MIN}~${PROJECT_DESCRIPTION_MAX}자 이내로 작성해주세요.`}
        />

        <Text style={[styles.sectionTitle, { color: colors.text.primary }]}>
          참여 인원 {others.length + 1}명
        </Text>

        <View style={styles.actionRow}>
          <View style={styles.action}>
            <FilledButton
              size="large"
              display="fill"
              role="primary"
              onPress={() => studentSheetRef.current?.present()}
            >
              인원 추가
            </FilledButton>
          </View>
          <View style={styles.action}>
            <FilledButton
              size="large"
              display="fill"
              role="primary"
              onPress={() => teamSheetRef.current?.present()}
            >
              팀 추가
            </FilledButton>
          </View>
        </View>

        {project.teams.map((team) => (
          <View
            key={team.id}
            style={[styles.teamPanel, { backgroundColor: colors.background.surface }]}
          >
            <View style={styles.teamHeader}>
              <View style={styles.teamTitle}>
                <People size={17} color={colors.text.placeholder} />
                <Text style={[styles.teamLabel, { color: colors.text.placeholder }]}>
                  {team.name} 팀 - {team.members.length}명
                </Text>
              </View>
              <Pressable hitSlop={8} onPress={() => project.removeTeam(team.id)}>
                <XmarkCircle size={16} color={colors.text.placeholder} />
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {team.members.map((member) => (
                <MemberChip
                  key={member.id}
                  member={member}
                  onRemove={() => project.removeTeamMember(team.id, member.id)}
                />
              ))}
            </ScrollView>
          </View>
        ))}

        <View style={styles.memberList}>
          {me ? (
            <View style={styles.memberRow}>
              <StudentAvatar size={24} profileImage={me.profileImage} />
              <Text style={[styles.memberName, { color: colors.text.primary }]}>{me.name} (대표)</Text>
              <Checkmark size={16} color={colors.brand.primary} />
            </View>
          ) : null}
          {individualMembers.map((member) => (
            <View key={member.id} style={styles.memberRow}>
              <StudentAvatar size={24} profileImage={member.profileImage} />
              <Text style={[styles.memberName, { color: colors.text.primary }]}>{member.name}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <FilledButton
          size="large"
          display="fill"
          disabled={!canSubmit}
          isLoading={isLoading}
          onPress={handleSubmit}
        >
          대여 신청하기
        </FilledButton>
      </View>

      <StudentAddSheet
        sheetRef={studentSheetRef}
        selected={project.members}
        excludedIds={teamMemberIds}
        onConfirm={(members) => {
          project.members.forEach((member) => project.removeMember(member.id));
          members.forEach((member) => project.addMember(member));
        }}
      />
      <TeamAddSheet
        sheetRef={teamSheetRef}
        selectedTeamIds={project.teams.map((team) => team.id)}
        onConfirm={(teams) => {
          const ids = new Set(teams.flatMap((team) => team.members.map((member) => member.id)));
          project.members
            .filter((member) => ids.has(member.id))
            .forEach((member) => project.removeMember(member.id));
          project.teams.forEach((team) => project.removeTeam(team.id));
          teams.forEach((team) => project.addTeam(team));
        }}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, gap: 12 },
  info: { gap: 12 },
  infoRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  infoLabel: { ...typo("Body1", "Regular") },
  infoValue: { ...typo("Body1", "Medium") },
  sectionTitle: { ...typo("Body1", "SemiBold"), marginTop: 8 },
  actionRow: { flexDirection: "row", gap: 20 },
  action: { flex: 1 },
  teamPanel: { borderRadius: shapes.medium, paddingHorizontal: 8, paddingVertical: 4, gap: 8 },
  teamHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  teamTitle: { flexDirection: "row", alignItems: "center", gap: 2 },
  teamLabel: { ...typo("Caption1", "Medium") },
  chips: { gap: 12, paddingBottom: 8 },
  chip: { width: 48, alignItems: "center", gap: 4 },
  chipRemove: { position: "absolute", top: -4, right: -2 },
  chipName: { ...typo("Caption1", "Medium") },
  memberList: { gap: 12 },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  memberName: { ...typo("Body2", "Medium"), flex: 1 },
  footer: { paddingHorizontal: 16, paddingBottom: 12 },
});
