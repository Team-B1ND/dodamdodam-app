import type { NavigatorScreenParams } from "@react-navigation/native";

export type MainTabParamList = {
  OutSleeping: undefined;
  NightStudy: undefined;
  Home: undefined;
  Aid: undefined;
  More: undefined;
};

export type RootStackParamList = {
  Landing: undefined;
  Login: undefined;
  LoginForm: undefined;
  Main: NavigatorScreenParams<MainTabParamList>;
  LinkedTabs: NavigatorScreenParams<MainTabParamList>;
  Meal: undefined;
  AppIn: undefined;
  AidWidgetSettings: undefined;
  AidEntry: {
    appId: string;
  };
  Settings: undefined;
  EditProfile: undefined;
  Notification: undefined;
  SelectRole: undefined;
  EnterName: {
    role: string;
  };
  CreateAccount: undefined;
  ChangePassword: undefined;
  ResetPassword: undefined;
  OutSleepingApply: undefined;
  NightStudyApply: {
    tab?: "personal" | "project";
  };
  WeekendStudy: undefined;
  WeekendStudyApply: undefined;
  TeamList: undefined;
  TeamDetail: {
    teamId: string;
  };
  TeamCreate: undefined;
  TeamEdit: {
    teamId: string;
  };
  AppWebView: {
    appUrl: string;
    name: string;
    aidAppId?: string;
  };
  InAppLaunch: {
    appId: string;
  };
};
