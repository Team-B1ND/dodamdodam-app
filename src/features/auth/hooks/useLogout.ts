import { useCallback } from "react";
import { CommonActions, useNavigation } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import { tokenStorage } from "@entities/api/common";
import { unregisterPushToken } from "@shared/lib/notification";
import { clearWidgetData } from "@shared/lib/widget/clearWidgetData";

export const useLogout = () => {
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();

  return useCallback(async () => {
    unregisterPushToken();
    await tokenStorage.clear().catch(() => {});
    navigation.dispatch(
      CommonActions.reset({ index: 0, routes: [{ name: "Login" }] }),
    );
    await queryClient.cancelQueries().catch(() => {});
    queryClient.clear();
    await clearWidgetData().catch(() => {});
  }, [navigation, queryClient]);
};
