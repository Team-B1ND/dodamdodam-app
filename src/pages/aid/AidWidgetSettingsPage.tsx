import React, { useEffect, useRef, useState } from "react";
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
import { FilledButton, TopNavBar } from "@shared/ui";

type Props = StackScreenProps<RootStackParamList, "AidWidgetSettings">;

export const AidWidgetSettingsPage = ({ navigation }: Props) => {
  const { colors } = useTheme();
  const dark = useColorScheme() === "dark";
  const [apps, setApps] = useState<AidWidgetApp[] | null>(null);
  const [selected, setSelected] = useState(() => new Set<string>());
  const initialSelectedIds = useRef<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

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
        const initialSelection = new Set(settings.selectedAppIds ?? settings.apps.map(app => app.appId));
        initialSelectedIds.current = [...initialSelection];
        setApps(settings.apps);
        setSelected(initialSelection);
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
      await saveAidWidgetSelection([...selected], initialSelectedIds.current);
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
              <Text style={[typo("Caption1", "Medium"), styles.hint, { color: colors.text.tertiary }]}>
                위젯에 보여줄 앱을 골라주세요. 고른 순서대로 표시되며, 선택한 앱이 없으면 전체 앱을 보여줘요.
              </Text>
            }
            renderItem={({ item, index }) => {
              const checked = selected.has(item.appId);
              const icon = (dark && item.darkIconUrl) || item.iconUrl;
              return (
                <View style={[
                  styles.cardItem,
                  { backgroundColor: colors.background.surface },
                  index === 0 && styles.cardTop,
                  index === apps.length - 1 && styles.cardBottom,
                ]}>
                  {index > 0 && <View style={[styles.divider, { backgroundColor: colors.border.subtle }]} />}
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel={item.name}
                    accessibilityHint={item.subtitle || undefined}
                    accessibilityState={{ checked, disabled: saving }}
                    disabled={saving}
                    onPress={() => toggle(item.appId)}
                    style={({ pressed }) => [
                      styles.row,
                      pressed && { backgroundColor: colors.fill.hover },
                    ]}
                  >
                    <Image
                      source={icon ? { uri: icon } : undefined}
                      style={[styles.icon, { backgroundColor: dark ? colors.border.normal : colors.fill.secondary }]}
                    />
                    <View style={styles.appText}>
                      <Text style={[typo("Body1", "Bold"), { color: colors.text.primary }]}>{item.name}</Text>
                      {item.subtitle ? (
                        <Text numberOfLines={1} style={[typo("Caption1", "Medium"), { color: colors.text.tertiary }]}>
                          {item.subtitle}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.checkSlot}>
                      <View style={[
                        styles.checkbox,
                        checked
                          ? { backgroundColor: colors.brand.primary, borderColor: colors.brand.primary }
                          : { borderColor: colors.border.strong },
                      ]}>
                        {checked && <Checkmark size={14} color={colors.static.white} />}
                      </View>
                    </View>
                  </Pressable>
                </View>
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
  list: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 12 },
  hint: { marginBottom: 12 },
  cardItem: { overflow: "hidden" },
  cardTop: { borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingTop: 4 },
  cardBottom: { borderBottomLeftRadius: 18, borderBottomRightRadius: 18, paddingBottom: 4 },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 16 },
  row: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  icon: { width: 44, height: 44, borderRadius: 14 },
  appText: { flex: 1, gap: 4 },
  checkSlot: { width: 40, alignItems: "center" },
  checkbox: { width: 18, height: 18, borderRadius: 4, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  footer: { gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
});
