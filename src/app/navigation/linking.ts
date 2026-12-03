import type { LinkingOptions, NavigationState } from "@react-navigation/native";
import * as Linking from "expo-linking";
import { validateSession } from "@features/auth/session";
import { LANDING_ROUTE } from "@shared/config";
import { aidLauncherReturnUrl, deepLinkConfig, deepLinkPrefixes } from "./deepLinkConfig";
import { getDeepLinkStateFromPath, getWarmDeepLinkAction, isAidRoute, resolveDeepLink } from "./deepLinkResolver";
import type { RootStackParamList } from "./navigationTypes";
import { pendingDeepLink } from "./pendingDeepLink";

interface CreateLinkingOptions {
  onAuthenticationRequired: () => void;
  getRootState: () => NavigationState | undefined;
}

export const createLinking = ({
  onAuthenticationRequired,
  getRootState,
}: CreateLinkingOptions): LinkingOptions<RootStackParamList> => ({
  prefixes: deepLinkPrefixes,
  config: deepLinkConfig,
  getStateFromPath: path => getDeepLinkStateFromPath(path),
  // The linking type lists common actions, but the root stack also handles REPLACE.
  getActionFromState: state => getWarmDeepLinkAction(state, getRootState()) as
    ReturnType<NonNullable<LinkingOptions<RootStackParamList>["getActionFromState"]>>,

  // 콜드 스타트 딥링크가 Landing의 인증 확인을 건너뛰지 않도록 보류한다.
  getInitialURL: async () => {
    const url = await Linking.getInitialURL();

    if (url && resolveDeepLink(url) && !pendingDeepLink.hasPending()) {
      pendingDeepLink.save(url);
    }

    return null;
  },

  subscribe: listener => {
    let active = true;
    let latestRequest = 0;

    const subscription = Linking.addEventListener("url", async ({ url }) => {
      if (!resolveDeepLink(url)) return;

      const request = ++latestRequest;
      const rootState = getRootState();
      // 시작 화면이 인증 후 스택을 초기화할 때 최신 링크를 함께 처리한다.
      if (!rootState || rootState.routes[rootState.index]?.name === LANDING_ROUTE) {
        pendingDeepLink.save(url);
        return;
      }

      // 런처 아이콘 재진입은 미니앱이 떠 있을 때만 AID 목록으로 돌리고, 그 외에는 보던 화면을 유지한다.
      if (url === aidLauncherReturnUrl && !isAidRoute(rootState.routes[rootState.index])) return;

      const authenticated = await validateSession();
      if (!active || request !== latestRequest) return;

      if (authenticated) {
        pendingDeepLink.clear();
        listener(url);
        return;
      }

      pendingDeepLink.save(url);
      onAuthenticationRequired();
    });

    return () => {
      active = false;
      subscription.remove();
    };
  },
});
