import { ExpoConfig, ConfigContext } from "expo/config";
// 버전은 package.json을 단일 출처로 삼는다.
import { version } from "./package.json";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "도담도담",
  slug: "dodamdodam-app",
  scheme: "dodamdodam",
  version,
  icon: "./assets/icon.png",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  plugins: [
    "@react-native-firebase/app",
    "@react-native-firebase/messaging",
    "./plugins/withModularHeaders",
    "./plugins/withNativeModules",
    "./plugins/withWidgetExtension",
    [
      "react-native-nfc-manager",
      { nfcPermission: "NFC 태그를 읽기 위해 권한이 필요해요." },
    ],
  ],
  ios: {
    ...config.ios,
    bundleIdentifier: "com.b1nd.dodam.student",
    googleServicesFile: "./src/shared/config/GoogleService-Info.plist",
    entitlements: {
      "com.apple.developer.nfc.readersession.formats": ["TAG"],
    },
    config: {
      usesNonExemptEncryption: false,
    },
    infoPlist: {
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: true,
      },
      NFCReaderUsageDescription: "NFC 태그를 읽기 위해 권한이 필요해요.",
    },
  },
  android: {
    ...config.android,
    package: "com.b1nd.dodam.student",
    googleServicesFile: "./src/shared/config/google-services.json",
    permissions: [
      "android.permission.POST_NOTIFICATIONS",
      "android.permission.NFC",
    ],
  },
});
