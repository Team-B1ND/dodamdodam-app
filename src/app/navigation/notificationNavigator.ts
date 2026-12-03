import { CommonActions, type NavigationContainerRef } from "@react-navigation/native";
import messaging, { type FirebaseMessagingTypes } from "@react-native-firebase/messaging";
import { notificationApi } from "@entities/notification/api";
import { validateSession } from "@features/auth/session";
import { LANDING_ROUTE } from "@shared/config";
import { DEEP_LINK_PREFIX } from "./deepLinkConfig";
import { getWarmDeepLinkAction, isAuthRoute, resolveDeepLink } from "./deepLinkResolver";
import { pendingDeepLink } from "./pendingDeepLink";

type NavigationRef = React.RefObject<NavigationContainerRef<any> | null>;
type NotificationData = Record<string, string>;

// 서버가 보내는 기존 알림 경로를 deepLinkConfig 경로로 옮긴다.
const LEGACY_PATHS: Record<string, string> = {
  outing: "out-sleeping",
  nightstudy: "night-study",
};

const SPLASH_POLL_MS = 100;
const SPLASH_TIMEOUT_MS = 6000;

async function waitUntilSplashCleared(navigationRef: NavigationRef) {
  const deadline = Date.now() + SPLASH_TIMEOUT_MS;

  while (Date.now() < deadline) {
    const route = navigationRef.current?.getCurrentRoute();
    if (route && route.name !== LANDING_ROUTE) return true;
    await new Promise((resolve) => setTimeout(resolve, SPLASH_POLL_MS));
  }

  return false;
}

const isWebUrl = (url: string) => url.startsWith("https://") || url.startsWith("http://");

// "/outing", "/meal?x=1", "/apps/AbC" 같은 알림 경로를 dodamdodam:// 딥링크로 바꾼다.
// 경로 ID의 대소문자가 깨지지 않도록 첫 세그먼트만 소문자로 정규화해 매핑한다.
const toDeepLinkUrl = (appUrl: string) => {
  const queryIndex = appUrl.indexOf("?");
  const rawPath = queryIndex === -1 ? appUrl : appUrl.slice(0, queryIndex);
  const query = queryIndex === -1 ? undefined : appUrl.slice(queryIndex + 1);

  const trimmedPath = rawPath.replace(/^\/+|\/+$/g, "");
  const slashIndex = trimmedPath.indexOf("/");
  const firstSegment = (slashIndex === -1 ? trimmedPath : trimmedPath.slice(0, slashIndex)).toLowerCase();
  const restPath = slashIndex === -1 ? "" : trimmedPath.slice(slashIndex);

  const mappedFirst = LEGACY_PATHS[firstSegment] ?? firstSegment;
  const mappedPath = `${mappedFirst}${restPath}`;

  return `${DEEP_LINK_PREFIX}${query === undefined ? mappedPath : `${mappedPath}?${query}`}`;
};

const toWebViewUrl = (data: NotificationData) =>
  data.path ? `${data.appUrl.replace(/\/$/, "")}${data.path}` : data.appUrl;

async function handleNotificationNavigation(
  navigationRef: NavigationRef,
  data: NotificationData | undefined,
  coldStart = false,
) {
  const appUrl = data?.appUrl;
  if (!appUrl) return;

  const webView = isWebUrl(appUrl);
  const deepLinkUrl = webView ? null : toDeepLinkUrl(appUrl);
  const deepLinkState = deepLinkUrl ? resolveDeepLink(deepLinkUrl) : undefined;
  if (!webView && !deepLinkState) return;

  const savePendingTarget = () => {
    if (deepLinkUrl) {
      pendingDeepLink.save(deepLinkUrl, data.id);
    } else {
      pendingDeepLink.saveWebView(toWebViewUrl(data), data.appName ?? "", data.id);
    }
  };

  if (coldStart) {
    // 콜드 스타트에서 스플래시가 아직 끝나지 않았으면 Landing이 세션 확인 후 이어서 열도록 보류한다.
    const currentRoute = navigationRef.current?.getCurrentRoute();
    if (!currentRoute || currentRoute.name === LANDING_ROUTE) {
      savePendingTarget();
      return;
    }
  } else if (!(await waitUntilSplashCleared(navigationRef))) {
    return;
  }

  const authenticated = await validateSession();
  const navigation = navigationRef.current;
  if (!navigation) return;

  if (!authenticated) {
    // 딥링크와 웹 알림 모두 로그인 후 이어서 열도록 보류한다.
    savePendingTarget();
    if (!isAuthRoute(navigation.getCurrentRoute())) {
      navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: "Login" }] }));
    }
    return;
  }

  if (data.id) {
    notificationApi.markAsRead(data.id).catch(() => {});
  }

  if (deepLinkState) {
    const rootState = navigation.getRootState();
    if (coldStart && rootState?.routes.length === 1) {
      navigation.resetRoot(deepLinkState);
    } else {
      const action = getWarmDeepLinkAction(deepLinkState, rootState);
      if (action) navigation.dispatch(action);
    }
    return;
  }

  navigation.dispatch(
    CommonActions.navigate("AppWebView", {
      appUrl: toWebViewUrl(data),
      name: data.appName ?? "",
    }),
  );
}

export function setupNotificationNavigation(navigationRef: NavigationRef) {
  messaging().onNotificationOpenedApp((remoteMessage: FirebaseMessagingTypes.RemoteMessage) => {
    handleNotificationNavigation(navigationRef, remoteMessage.data as NotificationData);
  });

  messaging()
    .getInitialNotification()
    .then((remoteMessage: FirebaseMessagingTypes.RemoteMessage | null) => {
      if (remoteMessage) {
        handleNotificationNavigation(navigationRef, remoteMessage.data as NotificationData, true);
      }
    });
}
