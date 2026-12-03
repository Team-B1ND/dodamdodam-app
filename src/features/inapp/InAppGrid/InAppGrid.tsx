import React, { useCallback, useRef } from "react";
import { BackHandler, Image, NativeModules, Platform, Pressable, Text, View, useColorScheme } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { BottomSheetBackdrop, BottomSheetModal, BottomSheetView, type BottomSheetBackdropProps } from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@shared/theme";
import { typo } from "@shared/tokens";
import { EmptyState, FilledButton, TextButton, toast } from "@shared/ui";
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

const ShortcutSheetBackdrop = (props: BottomSheetBackdropProps) => (
  <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.4} pressBehavior="close" />
);

const InAppGridComponent = ({ onEndReachedRef }: InAppGridProps) => {
  const { apps, loadingMore, fetchMore } = useInAppsSuspense();
  const { colors } = useTheme();
  const colorScheme = useColorScheme();
  const navigation = useNavigation<any>();
  const { bottom } = useSafeAreaInsets();
  const isDark = colorScheme === "dark";
  const shortcutSheet = useRef<BottomSheetModal<InApp>>(null);
  const shortcutSheetOpen = useRef(false);
  const requestingShortcut = useRef(false);

  if (onEndReachedRef) {
    onEndReachedRef.current = fetchMore;
  }

  const handlePress = useCallback(async (app: InApp) => {
    const route = await getInAppRoute(app);
    navigation.navigate(route.name, route.params);
  }, [navigation]);

  useFocusEffect(useCallback(() => {
    if (!aidShortcut) return;

    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!shortcutSheetOpen.current) return false;
      shortcutSheet.current?.dismiss();
      return true;
    });
    return () => {
      back.remove();
      shortcutSheet.current?.dismiss();
      shortcutSheetOpen.current = false;
    };
  }, []));

  const showShortcutAction = (app: InApp) => {
    if (requestingShortcut.current || shortcutSheetOpen.current || !shortcutSheet.current) return;
    shortcutSheetOpen.current = true;
    shortcutSheet.current.present(app);
  };

  const requestShortcut = async (app: InApp) => {
    if (!aidShortcut || requestingShortcut.current) return;
    requestingShortcut.current = true;
    shortcutSheet.current?.dismiss();
    try {
      const requested = await aidShortcut.requestPin(app.appId, app.name, app.iconUrl);
      if (!requested) toast.warning("현재 홈 화면에서는 바로가기를 추가할 수 없어요.");
    } catch {
      toast.error("바로가기를 추가하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      requestingShortcut.current = false;
    }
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
      {aidShortcut && (
        <BottomSheetModal<InApp>
          ref={shortcutSheet}
          enableDynamicSizing
          enablePanDownToClose
          backdropComponent={ShortcutSheetBackdrop}
          backgroundStyle={{ backgroundColor: colors.background.surface }}
          handleIndicatorStyle={{ backgroundColor: colors.fill.secondary }}
          onDismiss={() => { shortcutSheetOpen.current = false; }}
        >
          {({ data: app }) => app ? (
            <BottomSheetView style={[styles.shortcutSheet, { paddingBottom: bottom + 12 }]}>
              <Text accessibilityRole="header" style={[typo("Heading2", "Bold"), { color: colors.text.primary }]}>
                {app.name}
              </Text>
              <View style={styles.shortcutActions}>
                <TextButton size="large" buttonCustomStyle={styles.shortcutAction} onPress={() => shortcutSheet.current?.dismiss()}>
                  취소
                </TextButton>
                <FilledButton size="large" buttonCustomStyle={styles.shortcutAction} onPress={() => requestShortcut(app)}>
                  {addToHomeScreen}
                </FilledButton>
              </View>
            </BottomSheetView>
          ) : null}
        </BottomSheetModal>
      )}
    </>
  );
};

export const InAppGrid = Object.assign(React.memo(InAppGridComponent), {
  Skeleton: InAppGridSkeleton,
});
