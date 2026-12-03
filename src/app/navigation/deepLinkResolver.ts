import { CommonActions, StackActions, getStateFromPath, type NavigationState, type Route } from "@react-navigation/native";
import { aidServicePath, aidTabPath, deepLinkConfig, deepLinkPrefixes } from "./deepLinkConfig";
import type { MainTabParamList, RootStackParamList } from "./navigationTypes";

type DeepLinkState = NonNullable<ReturnType<typeof getStateFromPath>>;

// 스택 화면에서 뒤로 가면 연결된 탭을 연다.
const PARENT_TABS: Partial<Record<keyof RootStackParamList, keyof MainTabParamList>> = {
  Meal: "Home",
  Notification: "Home",
  OutSleepingApply: "OutSleeping",
  NightStudyApply: "NightStudy",
  AidEntry: "Aid",
  AidWidgetSettings: "Aid",
  InAppLaunch: "Aid",
};

type AnyRoute = Pick<Route<string>, "name" | "params">;

const AUTH_ROUTES = new Set<keyof RootStackParamList>([
  "Login",
  "LoginForm",
  "SelectRole",
  "EnterName",
  "CreateAccount",
  "ResetPassword",
]);

// 로그인·회원가입·비밀번호 재설정 등 비인증 흐름 화면
export const isAuthRoute = (route?: Pick<Route<string>, "name">) =>
  Boolean(route && AUTH_ROUTES.has(route.name as keyof RootStackParamList));

// 미니앱 소개 또는 미니앱 웹뷰
const isAidServiceRoute = (route?: AnyRoute) => route?.name === "AppIn" || (route?.name === "AppWebView" &&
  Boolean((route.params as RootStackParamList["AppWebView"] | undefined)?.aidAppId));

// 미니앱 진입 대기 화면
const isAidEntryRoute = (route?: AnyRoute) => route?.name === "AidEntry" || route?.name === "InAppLaunch";

// 미니앱을 여는 중이거나 열려 있는 화면
export const isAidRoute = (route?: AnyRoute) => isAidEntryRoute(route) || isAidServiceRoute(route);

const withParentTab = (state: DeepLinkState): DeepLinkState => {
  if (state.routes.length !== 1) return state;

  const [route] = state.routes;
  const parentTab = PARENT_TABS[route.name as keyof RootStackParamList];
  if (!parentTab) return state;

  return {
    index: 1,
    routes: [{ name: "Main", state: { routes: [{ name: parentTab }] } }, route],
  };
};

export function getDeepLinkStateFromPath(path: string) {
  const [rawPath, query] = path.split("?", 2);
  const trimmedPath = rawPath.replace(/^\/+|\/+$/g, "");
  const [firstSegment] = trimmedPath.split("/", 1);
  const root = firstSegment.toLowerCase();
  let routePath = trimmedPath.toLowerCase();
  if (!routePath) return undefined;

  try {
    if (root === aidServicePath || routePath.startsWith(`${aidTabPath}/`)) {
      if (trimmedPath === firstSegment) return undefined;
      const appId = decodeURIComponent(trimmedPath.slice(firstSegment.length + 1));
      if (!appId || appId.length > 200 || /[\s/\\?#\u0000-\u001f\u007f]/.test(appId)) {
        return undefined;
      }

      // AID 서비스는 경로 ID만으로 조회하고 쿼리 파라미터는 무시한다.
      routePath = `${aidServicePath}/${encodeURIComponent(appId)}`;
    } else if (routePath === deepLinkConfig.screens.NightStudyApply.path) {
      const tab = new URLSearchParams(query).get("tab") ?? "";
      routePath += `?tab=${encodeURIComponent(tab)}`;
    }

    const state = getStateFromPath(routePath, deepLinkConfig);
    return state ? withParentTab(state) : undefined;
  } catch {
    return undefined;
  }
}

export function resolveDeepLink(url: string) {
  const prefix = deepLinkPrefixes.find(candidate => url.startsWith(candidate));
  return prefix ? getDeepLinkStateFromPath(url.slice(prefix.length)) ?? null : null;
}

export function getWarmDeepLinkAction(state: DeepLinkState, rootState?: NavigationState) {
  // 실행 중에는 콜드 스타트용 부모 탭을 생략하고 현재 스택 위에서 목적지만 연다.
  const route = state.routes[state.index ?? state.routes.length - 1];
  if (!route) return undefined;
  const current = rootState?.routes[rootState.index];
  if (isAidEntryRoute(route) && isAidServiceRoute(current)) {
    return StackActions.replace(route.name, route.params);
  }
  const nested = route.state;
  const tab = nested?.routes[nested.index ?? nested.routes.length - 1];
  if (route.name === "Main" && tab?.name === "Aid" && isAidRoute(current)) {
    return StackActions.popTo("Main", { screen: "Aid" });
  }
  // Main 위에 열린 화면이 있으면 별도 탭으로 열어 뒤로 갈 때 해당 화면을 보존한다.
  const coveredMain = route.name === "Main" && rootState &&
    rootState.routes[rootState.index]?.name !== "Main" &&
    rootState.routes.some(screen => screen.name === "Main");

  return CommonActions.navigate({
    name: coveredMain ? "LinkedTabs" : route.name,
    path: route.path,
    params: tab ? { ...route.params, screen: tab.name, params: tab.params } : route.params,
    // 이미 열린 LinkedTabs가 다른 화면에 가려져 있으면 탭 네비게이터를 새로 쌓지 않고 그 화면으로 돌아간다.
    pop: Boolean(coveredMain),
  });
}
