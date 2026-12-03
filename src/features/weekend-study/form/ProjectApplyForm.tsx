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
import { People, XmarkCircle } from "@shared/icons/mono";
import {
  MemberAvatar,
  StudentAddSheet,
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

export const ProjectApplyForm = ({ date, selection, onSuccess }: ProjectApplyFormProps) => {
  const { colors } = useTheme();
  const studentSheetRef = useRef<BottomSheetModal>(null);
  const teamSheetRef = useRef<BottomSheetModal>(null);

  const meQuery = useQuery({ queryKey: userQueryKeys.me, queryFn: fetchMe });
  const me = meQuery.data;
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
        {!me && meQuery.isError ? (
          <View style={styles.loadError}>
            <Text style={[styles.errorText, { color: colors.status.error }]}>
              내 정보를 불러오지 못했어요.
            </Text>
            <FilledButton
              role="assistive"
              size="large"
              display="fill"
              onPress={() => void meQuery.refetch()}
            >
              다시 시도
            </FilledButton>
          </View>
        ) : null}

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
              학생추가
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
                <MemberAvatar
                  key={member.id}
                  member={member}
                  onRemove={() => project.removeTeamMember(team.id, member.id)}
                />
              ))}
            </ScrollView>
          </View>
        ))}

        {me || individualMembers.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.individualScroll}
            contentContainerStyle={styles.individualList}
          >
            {me ? (
              <View style={styles.leaderItem}>
                <MemberAvatar
                  member={{
                    id: me.publicId,
                    name: me.name,
                    grade: me.student?.grade ?? 0,
                    room: me.student?.room ?? 0,
                    number: me.student?.number ?? 0,
                    profileImage: me.profileImage,
                    isSelf: true,
                  }}
                />
                <Text style={[styles.leaderLabel, { color: colors.brand.primary }]}>대표</Text>
              </View>
            ) : null}
            {individualMembers.map((member) => (
              <MemberAvatar
                key={member.id}
                member={member}
                onRemove={() => project.removeMember(member.id)}
              />
            ))}
          </ScrollView>
        ) : null}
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
  loadError: { gap: 12 },
  errorText: { ...typo("Caption1", "Medium") },
  infoRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  infoLabel: { ...typo("Body1", "Regular") },
  infoValue: { ...typo("Body1", "Medium") },
  sectionTitle: { ...typo("Body1", "SemiBold"), marginTop: 8 },
  actionRow: { flexDirection: "row", gap: 20 },
  action: { flex: 1 },
  teamPanel: {
    minHeight: 104,
    borderRadius: shapes.medium,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 8,
  },
  teamHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  teamTitle: { flexDirection: "row", alignItems: "center", gap: 2 },
  teamLabel: { ...typo("Caption2", "Regular") },
  chips: { gap: 16, paddingTop: 6, paddingHorizontal: 4 },
  individualScroll: { flexGrow: 0 },
  individualList: { gap: 12, paddingTop: 6, paddingHorizontal: 4 },
  leaderItem: { alignItems: "center" },
  leaderLabel: { ...typo("Caption2", "Medium") },
  footer: { paddingHorizontal: 16, paddingBottom: 12 },
});
