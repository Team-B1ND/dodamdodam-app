import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BackHandler, StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { StackNavigationProp } from "@react-navigation/stack";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  PersonalApplyForm,
  ProjectApplyForm,
  ProjectRoomStep,
  getUpcomingSunday,
  type ProjectApplyResult,
  type RoomSelection,
} from "@features/weekend-study";
import { useTheme } from "@shared/theme";
import type { SegmentedButtonData } from "@shared/ui/buttons/SegmentedButton";
import { SegmentedButton, TopNavBar } from "@shared/ui";
import type { WeekendStudyApplyDoneParams } from "./types";

type WeekendStudyApplyStackParamList = {
  WeekendStudyApply: undefined;
  WeekendStudyApplyDone: WeekendStudyApplyDoneParams;
};

type WeekendStudyApplyNavigation = StackNavigationProp<
  WeekendStudyApplyStackParamList,
  "WeekendStudyApply"
>;

const INITIAL_SEGMENTS: SegmentedButtonData[] = [
  { text: "개별 자습", value: "personal", isActive: true },
  { text: "실 대여", value: "project", isActive: false },
];

export const WeekendStudyApplyPage = () => {
  const { colors } = useTheme();
  const navigation = useNavigation<WeekendStudyApplyNavigation>();

  const [segments, setSegments] = useState(INITIAL_SEGMENTS);
  const [step, setStep] = useState<"room" | "form">("room");
  const [selection, setSelection] = useState<RoomSelection | null>(null);
  const [confirmed, setConfirmed] = useState<RoomSelection | null>(null);
  const targetDate = useMemo(() => getUpcomingSunday(), []);

  const activeTab = segments.find((segment) => segment.isActive)?.value ?? "personal";
  const inForm = activeTab === "project" && step === "form" && confirmed !== null;

  const handleBack = useCallback(() => {
    if (inForm) {
      setStep("room");
      return;
    }
    navigation.goBack();
  }, [inForm, navigation]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!inForm) return false;
      setStep("room");
      return true;
    });
    return () => subscription.remove();
  }, [inForm]);

  const handlePersonalSuccess = useCallback(
    (result: WeekendStudyApplyDoneParams) => {
      navigation.replace("WeekendStudyApplyDone", result);
    },
    [navigation],
  );

  const handleProjectSuccess = useCallback(
    (result: ProjectApplyResult) => {
      navigation.replace("WeekendStudyApplyDone", {
        date: result.date,
        periods: result.periods,
        project: {
          name: result.projectName,
          roomName: result.roomName,
          memberCount: result.memberCount,
        },
      });
    },
    [navigation],
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background.default }]}
      edges={["top", "bottom", "left", "right"]}
    >
      <TopNavBar left={<TopNavBar.BackButton onPress={handleBack} />}>
        <TopNavBar.Title hasBackButton>
          {inForm ? "실 대여 신청" : "주말 자습 신청하기"}
        </TopNavBar.Title>
      </TopNavBar>

      {confirmed ? (
        <View style={inForm ? styles.fill : styles.hidden}>
          <ProjectApplyForm
            date={targetDate}
            selection={confirmed}
            onSuccess={handleProjectSuccess}
          />
        </View>
      ) : null}

      {!inForm ? (
        <>
          <View style={styles.segment}>
            <SegmentedButton data={segments} setData={setSegments} />
          </View>

          {activeTab === "personal" ? (
            <PersonalApplyForm onSuccess={handlePersonalSuccess} />
          ) : (
            <ProjectRoomStep
              date={targetDate}
              selection={selection}
              onChange={setSelection}
              onNext={() => {
                setConfirmed(selection);
                setStep("form");
              }}
            />
          )}
        </>
      ) : null}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  segment: { paddingHorizontal: 16, paddingTop: 12 },
  fill: { flex: 1 },
  hidden: { display: "none" },
});
