import React, { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View, useColorScheme } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { StackScreenProps } from "@react-navigation/stack";
import type { RootStackParamList } from "@app/navigation/navigationTypes";
import { getAllActiveInApps } from "@entities/inapp/api/activeApps";
import { Checkmark } from "@shared/icons/mono";
import {
  getAidWidgetSettings,
  saveAidAppsToWidget,
  saveAidWidgetSelection,
  type AidWidgetApp,
} from "@shared/lib/widget/aidWidget";
import { useTheme } from "@shared/theme";
import { typo } from "@shared/tokens";
import { FilledButton, TextButton, TopNavBar } from "@shared/ui";

type Props = StackScreenProps<RootStackParamList, "AidWidgetSettings">;

export const AidWidgetSettingsPage = ({ navigation }: Props) => {
  const { colors } = useTheme();
  const dark = useColorScheme() === "dark";
  const [apps, setApps] = useState<AidWidgetApp[] | null>(null);
  const [selected, setSelected] = useState(() => new Set<string>());
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const allSelected = apps?.every(app => selected.has(app.appId)) ?? false;

  useEffect(() => {
    let active = true;
    const load = async () => {
      let settings = await getAidWidgetSettings();
      if (settings.apps.length === 0 && active) {
        const freshApps = await getAllActiveInApps();
        if (!active) return;
        await saveAidAppsToWidget(freshApps);
        settings = await getAidWidgetSettings();
      }

      if (active) {
        setApps(settings.apps);
        setSelected(new Set(settings.selectedAppIds ?? settings.apps.map(app => app.appId)));
      }
    };
    void load().catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [attempt]);

  const toggle = (appId: string) => {
    setSelected(previous => {
      const next = new Set(previous);
      if (next.has(appId)) next.delete(appId);
      else next.add(appId);
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    setSaveError(false);
    try {
      await saveAidWidgetSelection([...selected]);
      if (navigation.isFocused()) navigation.goBack();
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background.default }]}>
      <TopNavBar left={<TopNavBar.BackButton onPress={() => navigation.goBack()} />}>
        <TopNavBar.Title hasBackButton>위젯 설정</TopNavBar.Title>
      </TopNavBar>
      {loadError || apps?.length === 0 ? (
        <View style={styles.status}>
          <Text style={[typo("Body1", "Medium"), { color: colors.text.primary }]}>
            {loadError ? "미니앱 목록을 불러오지 못했어요." : "선택할 수 있는 미니앱이 없어요."}
          </Text>
          <FilledButton onPress={() => {
            setApps(null);
            setLoadError(false);
            setAttempt(value => value + 1);
          }}>다시 시도</FilledButton>
        </View>
      ) : apps === null ? (
        <View style={styles.status}>
          <ActivityIndicator accessibilityLabel="미니앱 목록 불러오는 중" color={colors.brand.primary} />
        </View>
      ) : (
        <>
          <FlatList
            data={apps}
            extraData={selected}
            keyExtractor={app => app.appId}
            contentContainerStyle={styles.list}
            ListHeaderComponent={
              <>
                <Text style={[typo("Body2", "Medium"), styles.hint, { color: colors.text.secondary }]}>
                  홈 화면 목록 위젯에 표시할 미니앱을 선택해 주세요.
                </Text>
                <TextButton
                  size="large"
                  buttonCustomStyle={styles.selectAll}
                  disabled={saving}
                  onPress={() => setSelected(new Set(allSelected ? [] : apps.map(app => app.appId)))}
                >
                  {allSelected ? "전체 해제" : "전체 선택"}
                </TextButton>
              </>
            }
            renderItem={({ item }) => {
              const checked = selected.has(item.appId);
              const icon = (dark && item.darkIconUrl) || item.iconUrl;
              return (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={item.name}
                  accessibilityState={{ checked, disabled: saving }}
                  disabled={saving}
                  onPress={() => toggle(item.appId)}
                  style={({ pressed }) => [
                    styles.row,
                    { backgroundColor: pressed ? colors.fill.secondary : "transparent" },
                  ]}
                >
                  <Image
                    source={icon ? { uri: icon } : undefined}
                    style={[styles.icon, { backgroundColor: colors.fill.secondary }]}
                  />
                  <View style={styles.appText}>
                    <Text style={[typo("Body1", "Bold"), { color: colors.text.primary }]}>{item.name}</Text>
                    {item.subtitle ? (
                      <Text numberOfLines={1} style={[typo("Caption2", "Medium"), { color: colors.text.secondary }]}>
                        {item.subtitle}
                      </Text>
                    ) : null}
                  </View>
                  <View style={[
                    styles.checkbox,
                    { backgroundColor: checked ? colors.brand.primary : "transparent", borderColor: checked ? colors.brand.primary : colors.border.normal },
                  ]}>
                    {checked ? <Checkmark size={16} color="#FFFFFF" /> : null}
                  </View>
                </Pressable>
              );
            }}
          />
          <View style={styles.footer}>
            {saveError ? (
              <Text accessibilityLiveRegion="polite" style={[typo("Body2", "Medium"), { color: colors.status.error }]}>
                저장하지 못했어요. 다시 시도해 주세요.
              </Text>
            ) : null}
            <FilledButton size="large" display="fill" disabled={saving} isLoading={saving} onPress={save}>
              저장
            </FilledButton>
          </View>
        </>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  status: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, paddingHorizontal: 16 },
  list: { paddingHorizontal: 16, paddingVertical: 12 },
  hint: { paddingHorizontal: 4 },
  selectAll: { alignSelf: "flex-end" },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, padding: 8, borderRadius: 12 },
  icon: { width: 44, height: 44, borderRadius: 12 },
  appText: { flex: 1, gap: 2 },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  footer: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
});
