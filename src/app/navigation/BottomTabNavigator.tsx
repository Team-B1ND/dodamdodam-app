import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Home, Grid, DoorOpen, MoonPlus, Menu } from "@shared/icons/mono";
import { BottomTabBar } from "@widgets/bottom-tab-bar";
import { useTabBarPosition } from "@shared/hooks";
import { HomePage } from "@pages/home";
import { AidPage } from "@pages/aid";
import { OutSleepingPage } from "@pages/out-sleeping";
import { NightStudyPage } from "@pages/night-study";
import { MorePage } from "@pages/more";
import { MainTabParamList } from "./navigationTypes";
import { useAidWidgetSync } from "@features/inapp/useAidWidgetSync";
import { AidShortcutSheetProvider } from "@features/inapp";

const Tab = createBottomTabNavigator<MainTabParamList>();

const BottomTabs = ({ backBehavior }: { backBehavior?: "none" }) => {
  const position = useTabBarPosition();

  return (
    <AidShortcutSheetProvider>
      <Tab.Navigator
        initialRouteName="Home"
        backBehavior={backBehavior}
        tabBar={(props) => <BottomTabBar {...props} position={position} />}
        screenOptions={{
          headerShown: false,
          animation: "none",
          tabBarPosition: position,
        }}
      >
        <Tab.Screen
          name="OutSleeping"
          component={OutSleepingPage}
          options={{
            tabBarIcon: ({ color, size }) => (
              <DoorOpen size={size} color={color} />
            ),
          }}
        />
        <Tab.Screen
          name="NightStudy"
          component={NightStudyPage}
          options={{
            tabBarIcon: ({ color, size }) => (
              <MoonPlus size={size} color={color} />
            ),
          }}
        />
        <Tab.Screen
          name="Home"
          component={HomePage}
          options={{
            tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
          }}
        />
        <Tab.Screen
          name="Aid"
          component={AidPage}
          options={{
            tabBarIcon: ({ color, size }) => (
              <Grid size={size} color={color} />
            ),
          }}
        />
        <Tab.Screen
          name="More"
          component={MorePage}
          options={{
            tabBarIcon: ({ color, size }) => <Menu size={size} color={color} />,
          }}
        />
      </Tab.Navigator>
    </AidShortcutSheetProvider>
  );
};

export const BottomTabNavigator = () => {
  useAidWidgetSync();
  return <BottomTabs />;
};

export const LinkedTabNavigator = () => <BottomTabs backBehavior="none" />;
