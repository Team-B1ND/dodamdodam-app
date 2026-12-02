import React, { useCallback, useRef } from "react";
import { Alert, Image, NativeModules, Platform, Pressable, Text, View, useColorScheme } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useTheme } from "@shared/theme";
import { typo } from "@shared/tokens";
import { EmptyState } from "@shared/ui";
import { Globe } from "@shared/icons/illustration";
import { getInAppRoute } from "../inAppLauncher";
import { useInAppsSuspense } from "../useInApps";
import { InAppGridSkeleton } from "./InAppGridSkeleton";
import { styles } from "./styles";
import type { InApp } from "@entities/inapp/types";

interface InAppGridProps {
  onEndReachedRef?: React.RefObject<(() => void) | null>;
}

const aidShortcut: { requestPin(appId: string, name: string, iconUrl: string): Promise<boolean> } | undefined =
  Platform.OS === "android" ? NativeModules.AidShortcut : undefined;
const addToHomeScreen = "홈 화면에 추가";

const InAppGridComponent = ({ onEndReachedRef }: InAppGridProps) => {
  const { apps, loadingMore, fetchMore } = useInAppsSuspense();
  const { colors } = useTheme();
  const colorScheme = useColorScheme();
  const navigation = useNavigation<any>();
  const isDark = colorScheme === "dark";
  const requestingShortcut = useRef(false);

  if (onEndReachedRef) {
    onEndReachedRef.current = fetchMore;
  }

  const handlePress = useCallback(async (app: InApp) => {
    const route = await getInAppRoute(app);
    navigation.navigate(route.name, route.params);
  }, [navigation]);

  const showShortcutAction = (app: InApp) => {
    if (!aidShortcut || requestingShortcut.current) return;

    Alert.alert(app.name, undefined, [
      { text: "취소", style: "cancel" },
      {
        text: addToHomeScreen,
        onPress: async () => {
          if (requestingShortcut.current) return;
          requestingShortcut.current = true;
          try {
            const requested = await aidShortcut.requestPin(app.appId, app.name, app.iconUrl);
            if (!requested) Alert.alert("현재 홈 화면에서는 바로가기를 추가할 수 없어요.");
          } catch {
            Alert.alert("바로가기를 추가하지 못했어요.", "잠시 후 다시 시도해 주세요.");
          } finally {
            requestingShortcut.current = false;
          }
        },
      },
    ], { cancelable: true });
  };

  if (apps.length === 0) {
    return (
      <EmptyState icon={<Globe size={36} />} message={"아직 사용할 수 있는\n미니앱이 없어요."} />
    );
  }

  return (
    <>
      <View style={styles.grid}>
        {apps.map((app) => (
          <Pressable
            key={app.appId}
            style={styles.cell}
            accessibilityRole="button"
            accessibilityActions={aidShortcut && [{ name: "addToHomeScreen", label: addToHomeScreen }]}
            onAccessibilityAction={aidShortcut ? ({ nativeEvent }) => {
              if (nativeEvent.actionName === "addToHomeScreen") showShortcutAction(app);
            } : undefined}
            onPress={() => handlePress(app)}
            onLongPress={aidShortcut ? () => showShortcutAction(app) : undefined}
          >
            <Image
              source={{ uri: isDark && app.darkIconUrl ? app.darkIconUrl : app.iconUrl }}
              style={styles.icon}
            />
            <Text
              numberOfLines={2}
              style={[typo("Caption2", "Medium"), styles.name, { color: colors.text.primary }]}
            >
              {app.name}
            </Text>
          </Pressable>
        ))}
      </View>
      {loadingMore && <InAppGridSkeleton />}
    </>
  );
};

export const InAppGrid = Object.assign(React.memo(InAppGridComponent), {
  Skeleton: InAppGridSkeleton,
});
