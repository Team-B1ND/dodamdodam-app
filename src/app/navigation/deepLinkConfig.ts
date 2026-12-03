import type { LinkingOptions } from "@react-navigation/native";
import * as Linking from "expo-linking";
import { Platform } from "react-native";
import type { RootStackParamList } from "./navigationTypes";

export const DEEP_LINK_PREFIX = "dodamdodam://";
export const deepLinkPrefixes = [Linking.createURL("/"), DEEP_LINK_PREFIX];
export const aidTabPath = "aid";
export const aidServicePath = "apps";
// Android가 AID 바로가기로 열린 뒤 런처 아이콘으로 재진입할 때 보내는 링크 (MainActivity.onNewIntent)
export const aidLauncherReturnUrl = `${DEEP_LINK_PREFIX}${aidTabPath}?source=launcher`;

const aidServiceScreen = Platform.OS === "android" ? "AidEntry" : "InAppLaunch";

export const deepLinkConfig = {
  screens: {
    Main: {
      path: "",
      screens: {
        Home: "home",
        OutSleeping: "out-sleeping",
        NightStudy: "night-study",
        Aid: aidTabPath,
        More: "more",
      },
    },

    Meal: "meal",
    Notification: "notifications",
    OutSleepingApply: "out-sleeping/apply",
    [aidServiceScreen]: `${aidServicePath}/:appId`,
    ...(Platform.OS === "android" ? { AidWidgetSettings: "aid-widget-settings" } : {}),

    NightStudyApply: {
      path: "night-study/apply",
      parse: {
        tab: (value: string) => value === "project" ? "project" : "personal",
      },
    },
  },
} satisfies NonNullable<LinkingOptions<RootStackParamList>["config"]>;
