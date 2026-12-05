import React from "react";
import { createStackNavigator } from "@react-navigation/stack";
import { BottomTabNavigator, LinkedTabNavigator } from "./BottomTabNavigator";
import { iosSlideTransition } from "./iosSlideTransition";
import { LandingPage } from "@pages/landing";
import { LoginPage } from "@pages/login";
import { LoginFormPage } from "@pages/login-form";
import { AppInInfoPage } from "@pages/appIn";
import { AidWidgetSettingPage } from "@pages/aid-widget-setting";
import { SettingsPage } from "@pages/settings";
import { EditProfilePage } from "@pages/edit-profile";
import { NotificationPage } from "@pages/notification";
import { SelectRolePage } from "@pages/select-role";
import { EnterNamePage } from "@pages/enter-name";
import { CreateAccountPage } from "@pages/create-account";
import { LANDING_ROUTE } from "@shared/config";
import { useTheme } from "@shared/theme";
import { useUnfoldedLeftPadding } from "@shared/hooks";
import { AppWebViewPage } from "@pages/app-webview";
import { AidEntryPage } from "@pages/aid-entry/AidEntryPage";
import { InAppLaunchPage } from "@pages/inapp-launch";
import { MealPage } from "@pages/meal";
import { OutSleepingApplyPage } from "@pages/out-sleeping";
import { NightStudyApplyPage } from "@pages/night-study";
import {
  WeekendStudyPage,
  WeekendStudyApplyPage,
} from "@pages/weekend-study";
import { TeamListPage, TeamDetailPage, TeamEditPage } from "@pages/team";
import { ChangePasswordPage } from "@pages/change-password";
import { ResetPasswordPage } from "@pages/reset-password";
import { TeamCreatePage } from "@pages/team/TeamCreatePage";
import type { RootStackParamList } from "./navigationTypes";


const Stack = createStackNavigator<RootStackParamList>();

export const RootStackNavigator = () => {
  const { colors } = useTheme();
  const leftPadding = useUnfoldedLeftPadding();

  return (
    <Stack.Navigator
      initialRouteName={LANDING_ROUTE}
      screenOptions={{
        ...iosSlideTransition,
        headerShown: false,
        cardStyle: leftPadding
          ? { paddingLeft: leftPadding, backgroundColor: colors.background.default }
          : undefined,
      }}
    >
      <Stack.Screen
        name={LANDING_ROUTE}
        component={LandingPage}
        options={{ gestureEnabled: false, cardStyleInterpolator: () => ({}), cardStyle: undefined }}
      />
      <Stack.Screen
        name="Login"
        component={LoginPage}
        options={{ gestureEnabled: false, cardStyleInterpolator: () => ({}), cardStyle: undefined }}
      />
      <Stack.Screen name="LoginForm" component={LoginFormPage} />
      <Stack.Screen name="Main" component={BottomTabNavigator} />
      <Stack.Screen name="LinkedTabs" component={LinkedTabNavigator} />
      <Stack.Screen name="Meal" component={MealPage} />
      <Stack.Screen name="AppIn" component={AppInInfoPage} />
      {/* 로딩 후 바로 목적지로 replace되는 화면이라 진입 애니메이션을 생략해 슬라이드가 한 번만 보이게 한다. */}
      <Stack.Screen name="AidEntry" component={AidEntryPage} options={{ animation: "none" }} />
      <Stack.Screen name="AidWidgetSettings" component={AidWidgetSettingPage} />
      <Stack.Screen name="Settings" component={SettingsPage} />
      <Stack.Screen name="EditProfile" component={EditProfilePage} />
      <Stack.Screen name="Notification" component={NotificationPage} />
      <Stack.Screen name="SelectRole" component={SelectRolePage} />
      <Stack.Screen name="EnterName" component={EnterNamePage} />
      <Stack.Screen name="CreateAccount" component={CreateAccountPage} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordPage} />
      <Stack.Screen name="ResetPassword" component={ResetPasswordPage} />
      <Stack.Screen name="OutSleepingApply" component={OutSleepingApplyPage} />
      <Stack.Screen name="NightStudyApply" component={NightStudyApplyPage} />
      <Stack.Screen name="WeekendStudy" component={WeekendStudyPage} />
      <Stack.Screen name="WeekendStudyApply" component={WeekendStudyApplyPage} />
      <Stack.Screen name="TeamList" component={TeamListPage} />
      <Stack.Screen name="TeamDetail" component={TeamDetailPage} />
      <Stack.Screen name="TeamCreate" component={TeamCreatePage} />
      <Stack.Screen name="TeamEdit" component={TeamEditPage} />
      <Stack.Screen
        name="AppWebView"
        component={AppWebViewPage}
        options={{ gestureEnabled: false }}
      />
      <Stack.Screen name="InAppLaunch" component={InAppLaunchPage} options={{ animation: "none" }} />
    </Stack.Navigator>
  );
};
