import React, { createContext, forwardRef, useCallback, useContext, useImperativeHandle, useMemo, useRef, useState } from "react";
import { BackHandler, Image, NativeModules, Platform, Pressable, Text, View, useColorScheme, type NativeEventSubscription } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@shared/theme";
import { useHaptic } from "@shared/hooks";
import { typo } from "@shared/tokens";
import { BottomSheet, toast, type BottomSheetRef } from "@shared/ui";
import { ChevronRight } from "@shared/icons/mono";
import { styles } from "./styles";
import type { InApp } from "@entities/inapp/types";

const aidShortcut: { requestPin(appId: string, name: string, iconUrl: string): Promise<boolean> } | undefined =
  Platform.OS === "android" ? NativeModules.AidShortcut : undefined;
const dodamIcon = require("../../../../assets/icon.png");

export const supportsAidShortcut = aidShortcut !== undefined;
export const addToHomeScreen = "홈 화면에 추가";

export interface AidShortcutSheetControls {
  open: (app: InApp) => void;
  close: () => void;
}

const AidShortcutSheetContext = createContext<AidShortcutSheetControls | null>(null);

/** 바로가기 시트를 열고 닫는다. 바로가기를 지원하지 않거나 Provider 밖이면 null. */
export const useAidShortcutSheet = () => useContext(AidShortcutSheetContext);

// 공용 BottomSheet는 모달이 아니라 부모 안에 그려진다. 하단 탭바는 화면 위에 absolute로 떠 있어서
// 페이지 안에 두면 탭바에 가려지므로, 탭 네비게이터를 감싸 탭바 위까지 덮게 한다.
export const AidShortcutSheetProvider = ({ children }: { children: React.ReactNode }) => {
  const sheet = useRef<AidShortcutSheetControls>(null);
  const controls = useMemo<AidShortcutSheetControls>(() => ({
    open: (app) => sheet.current?.open(app),
    close: () => sheet.current?.close(),
  }), []);

  if (!supportsAidShortcut) return <>{children}</>;

  return (
    <AidShortcutSheetContext.Provider value={controls}>
      <View style={styles.host}>
        {children}
        <AidShortcutSheet ref={sheet} />
      </View>
    </AidShortcutSheetContext.Provider>
  );
};

// 내용 높이가 앱과 상관없이 같아서, 앱이 없을 때도 같은 구조를 그려 두면 처음 열 때도 높이가 맞는다.
const AidShortcutSheet = forwardRef<AidShortcutSheetControls>(
  (_, ref) => {
    const { colors } = useTheme();
    const { bottom } = useSafeAreaInsets();
    const isDark = useColorScheme() === "dark";
    const haptic = useHaptic("medium");
    const sheet = useRef<BottomSheetRef>(null);
    const isOpen = useRef(false);
    const back = useRef<NativeEventSubscription | null>(null);
    const requesting = useRef(false);
    const [app, setApp] = useState<InApp | null>(null);

    const handleClosed = useCallback(() => {
      isOpen.current = false;
      back.current?.remove();
      back.current = null;
    }, []);

    const close = useCallback(() => {
      if (!isOpen.current) return;
      handleClosed();
      sheet.current?.close();
    }, [handleClosed]);

    useImperativeHandle(ref, () => ({
      open: (next) => {
        if (!aidShortcut || requesting.current || isOpen.current) return;
        isOpen.current = true;
        haptic();
        setApp(next);
        // 열려 있는 동안만 뒤로가기를 가로채 시트를 닫는다.
        back.current = BackHandler.addEventListener("hardwareBackPress", () => {
          close();
          return true;
        });
        sheet.current?.open();
      },
      close,
    }), [close, haptic]);

    const requestShortcut = async () => {
      if (!aidShortcut || !app || requesting.current) return;
      requesting.current = true;
      close();
      try {
        const requested = await aidShortcut.requestPin(app.appId, app.name, app.iconUrl ?? "");
        if (!requested) toast.warning("현재 홈 화면에서는 바로가기를 추가할 수 없어요.");
      } catch {
        toast.error("바로가기를 추가하지 못했어요. 잠시 후 다시 시도해 주세요.");
      } finally {
        requesting.current = false;
      }
    };

    const iconUrl = app && (isDark && app.darkIconUrl ? app.darkIconUrl : app.iconUrl);

    return (
      <BottomSheet ref={sheet} enableDynamicSizing onClose={handleClosed}>
        <View style={[styles.content, { paddingBottom: bottom }]}>
          <Text accessibilityRole="header" style={[typo("Headline", "Medium"), styles.title, { color: colors.text.primary }]}>
            {addToHomeScreen}
          </Text>
          <View style={[styles.group, { backgroundColor: colors.fill.primary }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={app ? `${app.name} 바로가기 만들기` : "바로가기 만들기"}
              accessibilityHint="바로가기는 도담도담에서 열려요"
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.fill.hover }]}
              onPress={requestShortcut}
            >
              <View>
                <Image
                  source={iconUrl ? { uri: iconUrl } : undefined}
                  style={[styles.icon, { backgroundColor: colors.fill.secondary }]}
                />
                <View style={[styles.badge, { borderColor: colors.fill.primary }]}>
                  <Image source={dodamIcon} style={styles.badgeIcon} />
                </View>
              </View>
              <View style={styles.text}>
                <Text numberOfLines={1} style={[typo("Body1", "Medium"), { color: colors.text.primary }]}>
                  바로가기 만들기
                </Text>
                <Text numberOfLines={1} style={[typo("Label", "Regular"), { color: colors.text.tertiary }]}>
                  바로가기는 도담도담에서 열려요
                </Text>
              </View>
              <ChevronRight size={16} color={colors.text.placeholder} />
            </Pressable>
          </View>
        </View>
      </BottomSheet>
    );
  },
);
