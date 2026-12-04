const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const { test } = require("node:test");
const loadTypeScript = require("./helpers/load-typescript.cjs");

const requireFromNavigation = createRequire(require.resolve("@react-navigation/native/package.json"));
const { CommonActions, StackActions, StackRouter, TabRouter, getStateFromPath } = requireFromNavigation("@react-navigation/core");

function loadNavigation(platform, globals) {
  const config = loadTypeScript("src/app/navigation/deepLinkConfig.ts", {
    "expo-linking": { createURL: () => "exp://local.example/--/" },
    "react-native": { Platform: { OS: platform } },
  });
  const resolver = loadTypeScript("src/app/navigation/deepLinkResolver.ts", {
    "@react-navigation/native": { CommonActions, StackActions, getStateFromPath },
    "./deepLinkConfig": config,
  }, globals);
  return { config, resolver };
}

const { config, resolver } = loadNavigation("android");
const { resolveDeepLink } = resolver;

function stackDestination(state) {
  const { path, ...route } = state.routes[1];
  return route;
}

function loadPendingNavigation(navigation = { config, resolver }) {
  return loadTypeScript("src/app/navigation/pendingDeepLink.ts", {
    "./deepLinkConfig": navigation.config,
    "./deepLinkResolver": navigation.resolver,
  });
}

function createLinkingFixture({
  initialUrl = null,
  validate = async () => true,
  getRootState = () => ({ index: 0, routes: [{ name: "Main" }] }),
} = {}) {
  let eventListener;
  let removed = 0;
  let authenticationRequests = 0;
  let validationRequests = 0;
  const { pendingDeepLink, resolvePendingNavigation } = loadPendingNavigation();
  const { createLinking } = loadTypeScript("src/app/navigation/linking.ts", {
    "expo-linking": {
      getInitialURL: async () => initialUrl,
      addEventListener: (event, listener) => {
        assert.equal(event, "url");
        eventListener = listener;
        return { remove: () => { removed += 1; } };
      },
    },
    "@features/auth/session": {
      validateSession: () => {
        validationRequests += 1;
        return validate();
      },
    },
    "@shared/config": { LANDING_ROUTE: "Landing" },
    "./deepLinkConfig": config,
    "./deepLinkResolver": resolver,
    "./pendingDeepLink": { pendingDeepLink },
  });
  return {
    linking: createLinking({
      getRootState,
      onAuthenticationRequired: () => { authenticationRequests += 1; },
    }),
    pendingDeepLink,
    resolvePendingNavigation,
    deliver: url => eventListener({ url }),
    get removed() { return removed; },
    get authenticationRequests() { return authenticationRequests; },
    get validationRequests() { return validationRequests; },
  };
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test("existing tabs and application routes keep their destinations", () => {
  for (const [path, screen] of Object.entries({
    home: "Home", "out-sleeping": "OutSleeping",
    "night-study": "NightStudy", more: "More", aid: "Aid",
  })) {
    const [route] = resolveDeepLink(`dodamdodam://${path}`).routes;
    assert.equal(route.name, "Main");
    assert.equal(route.state.routes[0].name, screen);
  }
  for (const [path, screen] of [["MEAL/", "Meal"], ["notifications", "Notification"]]) {
    const state = resolveDeepLink(`dodamdodam://${path}`);
    assert.equal(state.index, 1);
    assert.equal(state.routes[0].state.routes[0].name, "Home");
    assert.deepEqual(stackDestination(state), { name: screen });
  }
  assert.deepEqual(stackDestination(resolveDeepLink("dodamdodam://out-sleeping/apply")), {
    name: "OutSleepingApply",
  });
  for (const [query, tab] of [["project", "project"], ["personal", "personal"], ["invalid", "personal"], ["", "personal"]]) {
    assert.deepEqual(stackDestination(resolveDeepLink(`dodamdodam://night-study/apply?tab=${query}`)), {
      name: "NightStudyApply", params: { tab },
    });
  }
});

test("AID links preserve service ID case, decode once, and keep the AID tab as the back destination", () => {
  const expected = {
    index: 1, routes: [
      { name: "Main", state: { routes: [{ name: "Aid" }] } },
      { name: "AidEntry", params: { appId: "Service-ABC_123" }, path: "apps/Service-ABC_123" },
    ],
  };
  assert.deepEqual(resolveDeepLink("dodamdodam://apps/Service%2DABC_123"), expected);
  assert.deepEqual(resolveDeepLink("exp://local.example/--/apps/Service-ABC_123"), expected);
  assert.equal(stackDestination(resolveDeepLink("dodamdodam://apps/Service%252FId")).params.appId, "Service%2FId");
});

test("AID links cannot supply a WebView URL or override the path ID via query parameters", () => {
  const state = resolveDeepLink("dodamdodam://apps/TrustedId?appId=OtherId&appUrl=https%3A%2F%2Funtrusted.example&name=Fake");
  assert.deepEqual(stackDestination(state), { name: "AidEntry", params: { appId: "TrustedId" } });
});

test("foreign schemes and malformed AID destinations are ignored", () => {
  for (const url of [
    "https://untrusted.example/aid/App", "other://apps/App", "dodamdodam://unknown",
    "dodamdodam://constructor", "dodamdodam://__proto__", "dodamdodam://toString",
    "dodamdodam://apps", "dodamdodam://apps/", "dodamdodam://apps/App/Other",
    "dodamdodam://apps/App%2FOther", "dodamdodam://apps/App%5COther",
    "dodamdodam://apps/%", "dodamdodam://apps/%GG", "dodamdodam://apps/%E0%A4%A",
    "dodamdodam://apps/App%20Name", "dodamdodam://apps/App%00", "dodamdodam://apps/App%7F",
    "dodamdodam://apps/App%3Fquery", "dodamdodam://apps/App%23fragment",
    `dodamdodam://apps/${"a".repeat(201)}`,
  ]) assert.equal(resolveDeepLink(url), null, url);
});

test("cold start holds a recognized link until the authentication flow resumes it", async () => {
  const url = "dodamdodam://apps/ColdStart";
  const fixture = createLinkingFixture({ initialUrl: url });
  assert.equal(await fixture.linking.getInitialURL(), null);
  assert.deepEqual(fixture.pendingDeepLink.peek(), { type: "deepLink", url, notificationId: undefined });
  assert.equal(fixture.validationRequests, 0);
  assert.deepEqual(stackDestination(fixture.resolvePendingNavigation(fixture.pendingDeepLink.consume()).state), {
    name: "AidEntry", params: { appId: "ColdStart" },
  });
  assert.equal(fixture.pendingDeepLink.hasPending(), false);
});

test("unknown cold-start links do not become pending authentication destinations", async () => {
  const fixture = createLinkingFixture({ initialUrl: "https://untrusted.example/aid/Id" });
  assert.equal(await fixture.linking.getInitialURL(), null);
  assert.equal(fixture.pendingDeepLink.peek(), null);
});

test("a shortcut delivered during startup stays pending for Landing and takes precedence over the initial link", async () => {
  for (const rootState of [undefined, { index: 0, routes: [{ name: "Landing" }] }]) {
    const fixture = createLinkingFixture({
      initialUrl: "dodamdodam://apps/Older",
      getRootState: () => rootState,
    });
    const emitted = [];
    fixture.linking.subscribe(url => emitted.push(url));

    await fixture.deliver("dodamdodam://apps/Shortcut");
    assert.equal(await fixture.linking.getInitialURL(), null);
    assert.deepEqual(emitted, []);
    assert.equal(fixture.validationRequests, 0);
    assert.equal(fixture.authenticationRequests, 0);
    assert.deepEqual(stackDestination(fixture.resolvePendingNavigation(fixture.pendingDeepLink.consume()).state), {
      name: "AidEntry", params: { appId: "Shortcut" },
    });
  }
});

test("warm AID links keep one Main route and back returns to the open form", () => {
  let rootState;
  const fixture = createLinkingFixture({ getRootState: () => rootState });
  const coldState = resolveDeepLink("dodamdodam://apps/Mixed%2DCase");
  assert.equal(coldState.routes[0].state.routes[0].name, "Aid");
  assert.deepEqual(stackDestination(coldState), {
    name: "AidEntry", params: { appId: "Mixed-Case" },
  });
  assert.equal(fixture.linking.getStateFromPath("apps/%"), undefined);

  const router = StackRouter({ initialRouteName: "Main" });
  const options = {
    routeNames: ["Main", "LinkedTabs", "OutSleepingApply", "AidEntry"],
    routeParamList: {},
    routeGetIdList: {},
  };
  const home = router.getInitialState(options);
  const form = router.getStateForAction(home, CommonActions.navigate("OutSleepingApply"), options);
  const open = (stack, path) => {
    rootState = stack;
    const state = fixture.linking.getStateFromPath(path);
    return router.getStateForAction(stack, fixture.linking.getActionFromState(state), options);
  };

  const linkedFromMain = open(home, "aid");
  assert.equal(linkedFromMain.routes.length, 1);
  assert.equal(linkedFromMain.routes[0].key, home.routes[0].key);

  for (const [path, destination, params] of [
    ["apps/Mixed%2DCase", "AidEntry", { appId: "Mixed-Case" }],
    ["aid", "LinkedTabs", { screen: "Aid", params: undefined }],
  ]) {
    const opened = open(form, path);
    assert.deepEqual(opened.routes.slice(0, -1), form.routes);
    assert.equal(opened.routes.at(-1).name, destination);
    assert.deepEqual(opened.routes.at(-1).params, params);
    assert.equal(opened.routes.filter(route => route.name === "Main").length, 1);

    const repeated = open(opened, path);
    assert.equal(repeated.routes.length, opened.routes.length);
    assert.equal(repeated.routes.at(-1).key, opened.routes.at(-1).key);
    assert.deepEqual(router.getStateForAction(repeated, CommonActions.goBack(), options), form);
  }

  const linked = open(form, "aid");
  const covered = router.getStateForAction(linked, CommonActions.navigate("AidEntry", { appId: "Other" }), options);
  const relinked = open(covered, "home");
  assert.deepEqual(relinked.routes.map(route => route.name), ["Main", "OutSleepingApply", "LinkedTabs"]);
  assert.equal(relinked.routes.at(-1).key, linked.routes.at(-1).key);
  assert.deepEqual(relinked.routes.at(-1).params, { screen: "Home", params: undefined });

  const tabOptions = { ...options, routeNames: ["Home", "Aid"] };
  const linkedTabRouter = TabRouter({ initialRouteName: "Aid", backBehavior: "none" });
  const tabState = linkedTabRouter.getInitialState(tabOptions);
  assert.equal(linkedTabRouter.getStateForAction(tabState, CommonActions.goBack(), tabOptions), null);
});

test("an AID shortcut replaces an open mini-app or its intro on Android and iOS, while preserving an unrelated WebView", () => {
  for (const [platform, entryScreen] of [["android", "AidEntry"], ["ios", "InAppLaunch"]]) {
    const { resolver: platformResolver } = loadNavigation(platform);
    const router = StackRouter({ initialRouteName: "Main" });
    const options = { routeNames: ["Main", "AppIn", "AppWebView", entryScreen], routeParamList: {}, routeGetIdList: {} };
    const home = router.getInitialState(options);
    const link = platformResolver.resolveDeepLink("dodamdodam://apps/Second");
    for (const action of [CommonActions.navigate("AppIn"), CommonActions.navigate("AppWebView", { aidAppId: "First" })]) {
      const current = router.getStateForAction(home, action, options);
      const opened = router.getStateForAction(current, platformResolver.getWarmDeepLinkAction(link, current), options);
      assert.deepEqual(opened.routes.map(route => route.name), ["Main", entryScreen], platform);
      assert.equal(opened.routes[1].params.appId, "Second");
      assert.deepEqual(router.getStateForAction(opened, CommonActions.goBack(), options), home);
    }
    const web = router.getStateForAction(home, CommonActions.navigate("AppWebView"), options);
    const opened = router.getStateForAction(web, platformResolver.getWarmDeepLinkAction(link, web), options);
    assert.deepEqual(opened.routes.map(route => route.name), ["Main", "AppWebView", entryScreen], platform);

    assert.equal(platformResolver.isAidRoute({ name: entryScreen, params: { appId: "First" } }), true);
    for (const action of [
      CommonActions.navigate("AppWebView", { aidAppId: "First" }),
      CommonActions.navigate(entryScreen, { appId: "First" }),
    ]) {
      const active = router.getStateForAction(home, action, options);
      const returnToAid = platformResolver.getWarmDeepLinkAction(platformResolver.resolveDeepLink("dodamdodam://aid"), active);
      const list = router.getStateForAction(active, returnToAid, options);
      assert.deepEqual(list.routes.map(route => route.name), ["Main"], platform);
      assert.deepEqual(list.routes[0].params, { screen: "Aid" });
    }
  }
});

test("opened notifications navigate on the current stack and initial notifications keep the parent tab", async () => {
  for (const coldStart of [false, true]) {
    const actions = [];
    const resets = [];
    let openNotification;
    const message = { data: { appUrl: coldStart ? "/apps/Mixed-Case" : "/aid" } };
    const { setupNotificationNavigation } = loadTypeScript("src/app/navigation/notificationNavigator.ts", {
      "@react-navigation/native": { CommonActions },
      "@react-native-firebase/messaging": { default: () => ({
        onNotificationOpenedApp: listener => { openNotification = listener; },
        getInitialNotification: async () => coldStart ? message : null,
      }) },
      "@entities/notification/api": { notificationApi: {} },
      "@features/auth/session": { validateSession: async () => true },
      "@shared/config": { LANDING_ROUTE: "Landing" },
      "./deepLinkConfig": config,
      "./deepLinkResolver": resolver,
      "./pendingDeepLink": {},
    });
    const rootState = coldStart
      ? { index: 0, routes: [{ name: "Main" }] }
      : { index: 1, routes: [{ name: "Main" }, { name: "OutSleepingApply" }] };
    setupNotificationNavigation({ current: {
      getCurrentRoute: () => ({ name: "Home" }),
      getRootState: () => rootState,
      dispatch: action => actions.push(action),
      resetRoot: state => resets.push(state),
    } });
    if (!coldStart) openNotification(message);
    await new Promise(resolve => setImmediate(resolve));

    assert.deepEqual(resets, coldStart ? [resolveDeepLink("dodamdodam://apps/Mixed-Case")] : []);
    assert.deepEqual(actions, coldStart ? [] : [
      CommonActions.navigate({ name: "LinkedTabs", params: { screen: "Aid", params: undefined }, path: undefined, pop: true }),
    ]);
  }
});

function createNotificationFixture({
  initialMessage = null,
  authenticated = true,
  getCurrentRoute = () => ({ name: "Home" }),
  rootState = { index: 0, routes: [{ name: "Main" }] },
  navigationReady = true,
} = {}) {
  const actions = [];
  const resets = [];
  const readIds = [];
  let validationRequests = 0;
  let openNotification;
  const { pendingDeepLink, resolvePendingNavigation } = loadPendingNavigation();
  const { setupNotificationNavigation } = loadTypeScript("src/app/navigation/notificationNavigator.ts", {
    "@react-navigation/native": { CommonActions },
    "@react-native-firebase/messaging": {
      default: () => ({
        onNotificationOpenedApp: listener => { openNotification = listener; },
        getInitialNotification: async () => initialMessage,
      }),
    },
    "@entities/notification/api": {
      notificationApi: { markAsRead: async id => { readIds.push(id); } },
    },
    "@features/auth/session": {
      validateSession: async () => {
        validationRequests += 1;
        return authenticated;
      },
    },
    "@shared/config": { LANDING_ROUTE: "Landing" },
    "./deepLinkConfig": config,
    "./deepLinkResolver": resolver,
    "./pendingDeepLink": { pendingDeepLink },
  });
  const navigationRef = {
    current: navigationReady ? {
      getCurrentRoute,
      getRootState: () => rootState,
      dispatch: action => actions.push(action),
      resetRoot: state => resets.push(state),
    } : null,
  };
  setupNotificationNavigation(navigationRef);
  return {
    actions,
    resets,
    readIds,
    pendingDeepLink,
    resolvePendingNavigation,
    open: message => openNotification(message),
    flush: () => new Promise(resolve => setImmediate(resolve)),
    get validationRequests() { return validationRequests; },
  };
}

test("cold-start notifications are saved to pendingDeepLink while Landing is active or navigation is not ready", async () => {
  for (const [navigationReady, route] of [[false, undefined], [true, undefined], [true, { name: "Landing" }]]) {
    const deepLink = createNotificationFixture({
      initialMessage: { data: { appUrl: "/apps/Mixed-Case", id: "notif-1" } },
      navigationReady,
      getCurrentRoute: () => route,
    });
    await deepLink.flush();
    assert.deepEqual(deepLink.pendingDeepLink.peek(), {
      type: "deepLink",
      url: "dodamdodam://apps/Mixed-Case",
      notificationId: "notif-1",
    });
    assert.equal(deepLink.validationRequests, 0);
    assert.deepEqual(deepLink.readIds, []);
    assert.deepEqual(deepLink.actions, []);
    assert.deepEqual(deepLink.resets, []);

    const web = createNotificationFixture({
      initialMessage: { data: { appUrl: "https://services.example/", path: "/notice", appName: "Notice", id: "notif-2" } },
      navigationReady,
      getCurrentRoute: () => route,
    });
    await web.flush();
    assert.deepEqual(web.pendingDeepLink.peek(), {
      type: "webView",
      appUrl: "https://services.example/notice",
      name: "Notice",
      notificationId: "notif-2",
    });
    assert.equal(web.validationRequests, 0);
    assert.deepEqual(web.readIds, []);
  }
});

test("unauthenticated notifications keep the current auth screen instead of resetting input, and reset other screens", async () => {
  const authRoutes = ["Login", "LoginForm", "SelectRole", "EnterName", "CreateAccount", "ResetPassword"];
  for (const name of authRoutes) {
    assert.equal(resolver.isAuthRoute({ name }), true, name);
    const fixture = createNotificationFixture({
      authenticated: false,
      getCurrentRoute: () => ({ name }),
    });
    fixture.open({ data: { appUrl: "/meal", id: "unauth-1" } });
    await fixture.flush();
    assert.deepEqual(fixture.pendingDeepLink.peek(), {
      type: "deepLink",
      url: "dodamdodam://meal",
      notificationId: "unauth-1",
    });
    assert.deepEqual(fixture.actions, [], name);
    assert.deepEqual(fixture.readIds, []);
  }

  for (const name of ["Home", "Meal", "ChangePassword"]) {
    assert.equal(resolver.isAuthRoute({ name }), false, name);
    const fixture = createNotificationFixture({
      authenticated: false,
      getCurrentRoute: () => ({ name }),
    });
    fixture.open({ data: { appUrl: "https://services.example/notice", appName: "Notice", id: "unauth-2" } });
    await fixture.flush();
    assert.deepEqual(fixture.pendingDeepLink.peek(), {
      type: "webView",
      appUrl: "https://services.example/notice",
      name: "Notice",
      notificationId: "unauth-2",
    });
    assert.deepEqual(fixture.actions, [
      CommonActions.reset({ index: 0, routes: [{ name: "Login" }] }),
    ], name);
    assert.deepEqual(fixture.readIds, []);
  }
  assert.equal(resolver.isAuthRoute(undefined), false);
});

test("Landing validates the session in parallel with the 2s splash timer", async () => {
  const runLanding = () => {
    const validation = deferred();
    let validationStarted = false;
    let scheduledDelay;
    let triggerTimer;
    let cleared = false;
    let cleanup;
    const actions = [];
    const readIds = [];
    const { pendingDeepLink, resolvePendingNavigation } = loadPendingNavigation();
    const { LandingPage } = loadTypeScript("src/pages/landing/LandingPage.tsx", {
      react: {
        default: {},
        useEffect: effect => { cleanup = effect(); },
      },
      "react/jsx-runtime": { jsx: () => null, jsxs: () => null },
      "react-native": { StyleSheet: { create: styles => styles }, View: "View" },
      "react-native-safe-area-context": { useSafeAreaInsets: () => ({ bottom: 0 }) },
      "@react-navigation/native": {
        CommonActions,
        useNavigation: () => ({ dispatch: action => actions.push(action) }),
      },
      "@shared/theme": {
        useTheme: () => ({ colors: { background: { default: "#fff" }, brand: { primary: "#000" } } }),
      },
      "@shared/ui/topNavBar/AppLogo": { AppLogo: "AppLogo" },
      "@shared/icons/logo": { B1NDLogo: "B1NDLogo" },
      "@entities/notification/api": { notificationApi: { markAsRead: async id => { readIds.push(id); } } },
      "@features/auth/session": {
        validateSession: () => {
          validationStarted = true;
          return validation.promise;
        },
      },
      "@shared/lib/notification": { registerPushToken: () => {} },
      "@app/navigation/pendingDeepLink": { pendingDeepLink, resolvePendingNavigation },
    }, {
      setTimeout: (fn, delay) => {
        scheduledDelay = delay;
        triggerTimer = fn;
        return 1;
      },
      clearTimeout: () => { cleared = true; },
    });

    LandingPage();
    return {
      validation,
      pendingDeepLink,
      actions,
      readIds,
      get validationStarted() { return validationStarted; },
      get scheduledDelay() { return scheduledDelay; },
      get cleared() { return cleared; },
      fireTimer: () => triggerTimer(),
      unmount: () => cleanup(),
      flush: () => new Promise(resolve => setImmediate(resolve)),
    };
  };

  // Fast validation still waits for the 2s splash timer.
  const fast = runLanding();
  assert.equal(fast.validationStarted, true);
  assert.equal(fast.scheduledDelay, 2000);
  fast.validation.resolve(true);
  await fast.flush();
  assert.deepEqual(fast.actions, []);
  fast.pendingDeepLink.save("dodamdodam://meal", "landing-notif");
  fast.fireTimer();
  await fast.flush();
  assert.equal(fast.actions.length, 1);
  assert.deepEqual(fast.readIds, ["landing-notif"]);
  assert.equal(fast.pendingDeepLink.hasPending(), false);

  // Slow validation navigates immediately once done after the 2s timer has already elapsed.
  const slow = runLanding();
  assert.equal(slow.validationStarted, true);
  slow.fireTimer();
  await slow.flush();
  assert.deepEqual(slow.actions, []);
  slow.validation.resolve(false);
  await slow.flush();
  assert.equal(slow.actions.length, 1);
  assert.equal(slow.actions[0].type, "RESET");
  assert.deepEqual(Array.from(slow.actions[0].payload.routes, route => route.name), ["Login"]);

  // Unmounting cancels pending navigation and clears the timer.
  const cancelled = runLanding();
  cancelled.unmount();
  assert.equal(cancelled.cleared, true);
  cancelled.validation.resolve(true);
  cancelled.fireTimer();
  await cancelled.flush();
  assert.deepEqual(cancelled.actions, []);
});

test("notifications with unresolvable paths still mark as read once authenticated, and never before login", async () => {
  for (const data of [{ appUrl: "/unknown", id: "unknown-1" }, { id: "no-url-1" }]) {
    const warm = createNotificationFixture({ authenticated: true });
    warm.open({ data });
    await warm.flush();
    assert.deepEqual(warm.readIds, [data.id]);
    assert.deepEqual(warm.actions, []);
    assert.deepEqual(warm.resets, []);
    assert.equal(warm.pendingDeepLink.peek(), null);

    const cold = createNotificationFixture({
      initialMessage: { data },
      authenticated: true,
      getCurrentRoute: () => ({ name: "Landing" }),
    });
    await cold.flush();
    assert.deepEqual(cold.readIds, [data.id]);
    assert.deepEqual(cold.actions, []);
    assert.equal(cold.pendingDeepLink.peek(), null);

    const unauthenticated = createNotificationFixture({ authenticated: false });
    unauthenticated.open({ data });
    await unauthenticated.flush();
    assert.deepEqual(unauthenticated.readIds, []);
    assert.deepEqual(unauthenticated.actions, []);
    assert.equal(unauthenticated.pendingDeepLink.peek(), null);
  }

  const withoutId = createNotificationFixture({ authenticated: true });
  withoutId.open({ data: { appUrl: "/unknown" } });
  await withoutId.flush();
  assert.equal(withoutId.validationRequests, 0);
  assert.deepEqual(withoutId.readIds, []);
  assert.deepEqual(withoutId.actions, []);
});

test("authenticated warm entry emits the recognized link", async () => {
  const fixture = createLinkingFixture();
  const emitted = [];
  const unsubscribe = fixture.linking.subscribe(url => emitted.push(url));
  await fixture.deliver("dodamdodam://apps/LoggedIn");
  assert.deepEqual(emitted, ["dodamdodam://apps/LoggedIn"]);
  assert.equal(fixture.authenticationRequests, 0);
  assert.equal(fixture.pendingDeepLink.peek(), null);
  unsubscribe();
  assert.equal(fixture.removed, 1);
});

test("launcher re-entry returns to the AID list only while a mini app is still on screen", async () => {
  const returnUrl = config.aidLauncherReturnUrl;
  assert.equal(returnUrl, "dodamdodam://aid?source=launcher");
  assert.equal(resolveDeepLink(returnUrl).routes[0].state.routes[0].name, "Aid");

  for (const current of [
    { name: "AppWebView", params: { aidAppId: "First" } },
    { name: "AppIn", params: { appId: "First" } },
    { name: "AidEntry", params: { appId: "First" } },
  ]) {
    const fixture = createLinkingFixture({ getRootState: () => ({ index: 1, routes: [{ name: "Main" }, current] }) });
    const emitted = [];
    fixture.linking.subscribe(url => emitted.push(url));
    await fixture.deliver(returnUrl);
    assert.deepEqual(emitted, [returnUrl], current.name);
  }

  for (const routes of [
    [{ name: "Main" }],
    [{ name: "Main" }, { name: "Meal" }],
    [{ name: "Main" }, { name: "AppWebView", params: { appUrl: "https://example.com", name: "Web" } }],
  ]) {
    const fixture = createLinkingFixture({ getRootState: () => ({ index: routes.length - 1, routes }) });
    const emitted = [];
    fixture.linking.subscribe(url => emitted.push(url));
    await fixture.deliver(returnUrl);
    assert.deepEqual(emitted, [], routes.at(-1).name);
    assert.equal(fixture.validationRequests, 0);
  }

  const fixture = createLinkingFixture({ getRootState: () => ({ index: 1, routes: [{ name: "Main" }, { name: "Meal" }] }) });
  const emitted = [];
  fixture.linking.subscribe(url => emitted.push(url));
  await fixture.deliver("dodamdodam://aid");
  assert.deepEqual(emitted, ["dodamdodam://aid"]);
});

test("unauthenticated warm entry preserves the target and requests login", async () => {
  const fixture = createLinkingFixture({ validate: async () => false });
  const emitted = [];
  fixture.linking.subscribe(url => emitted.push(url));
  await fixture.deliver("dodamdodam://apps/AfterLogin");
  assert.deepEqual(emitted, []);
  assert.equal(fixture.authenticationRequests, 1);
  assert.equal(fixture.pendingDeepLink.peek()?.url, "dodamdodam://apps/AfterLogin");
});

test("an authenticated newer link clears a previous login destination", async () => {
  let authenticated = false;
  const fixture = createLinkingFixture({ validate: async () => authenticated });
  const emitted = [];
  fixture.linking.subscribe(url => emitted.push(url));
  await fixture.deliver("dodamdodam://apps/Previous");
  assert.equal(fixture.pendingDeepLink.peek()?.url, "dodamdodam://apps/Previous");
  authenticated = true;
  await fixture.deliver("dodamdodam://apps/Current");
  assert.deepEqual(emitted, ["dodamdodam://apps/Current"]);
  assert.equal(fixture.pendingDeepLink.peek(), null);
});

test("session expiry preserves the current AID service for login on Android and iOS", () => {
  for (const [platform, name] of [["android", "AidEntry"], ["ios", "InAppLaunch"]]) {
    const { pendingDeepLink, resolvePendingNavigation } = loadPendingNavigation(loadNavigation(platform));
    pendingDeepLink.saveAidEntry({ name, params: { appId: "Mixed+Case" } });
    assert.equal(pendingDeepLink.peek()?.url, "dodamdodam://apps/Mixed%2BCase");

    pendingDeepLink.saveAidEntry({ name: "Login", params: { appId: "Unrelated" } });
    pendingDeepLink.saveAidEntry(undefined);
    pendingDeepLink.saveAidEntry({ name, params: { appId: null } });

    assert.deepEqual(stackDestination(resolvePendingNavigation(pendingDeepLink.consume()).state), {
      name, params: { appId: "Mixed+Case" },
    });
  }
});

test("login continuation preserves the notification ID for native and web destinations", () => {
  const { pendingDeepLink, resolvePendingNavigation } = loadPendingNavigation();
  pendingDeepLink.save("dodamdodam://apps/NotificationABC", "native-notification");
  const native = resolvePendingNavigation(pendingDeepLink.consume());
  assert.equal(native.notificationId, "native-notification");
  assert.deepEqual(stackDestination(native.state), {
    name: "AidEntry", params: { appId: "NotificationABC" },
  });

  const appUrl = "https://services.example/notification";
  pendingDeepLink.saveWebView(appUrl, "Service", "web-notification");
  const web = resolvePendingNavigation(pendingDeepLink.consume());
  assert.equal(web.notificationId, "web-notification");
  assert.deepEqual(stackDestination(web.state), {
    name: "AppWebView", params: { appUrl, name: "Service" },
  });
});

test("unrecognized warm links do not trigger authentication or navigation", async () => {
  const fixture = createLinkingFixture();
  const emitted = [];
  fixture.linking.subscribe(url => emitted.push(url));
  await fixture.deliver("dodamdodam://apps/%");
  assert.deepEqual(emitted, []);
  assert.equal(fixture.validationRequests, 0);
});

test("the newest warm link wins when authentication checks finish out of order", async () => {
  const older = deferred();
  const newer = deferred();
  const validations = [older.promise, newer.promise];
  const fixture = createLinkingFixture({ validate: () => validations.shift() });
  const emitted = [];
  fixture.linking.subscribe(url => emitted.push(url));
  const first = fixture.deliver("dodamdodam://apps/Older");
  const second = fixture.deliver("dodamdodam://apps/Newer");
  newer.resolve(true);
  await second;
  older.resolve(false);
  await first;
  assert.deepEqual(emitted, ["dodamdodam://apps/Newer"]);
  assert.equal(fixture.authenticationRequests, 0);
  assert.equal(fixture.pendingDeepLink.peek(), null);
});

test("unsubscribing cancels an in-flight authentication result", async () => {
  const authentication = deferred();
  const fixture = createLinkingFixture({ validate: () => authentication.promise });
  const emitted = [];
  const unsubscribe = fixture.linking.subscribe(url => emitted.push(url));
  const delivery = fixture.deliver("dodamdodam://apps/Cancelled");
  unsubscribe();
  authentication.resolve(false);
  await delivery;
  assert.deepEqual(emitted, []);
  assert.equal(fixture.authenticationRequests, 0);
  assert.equal(fixture.pendingDeepLink.peek(), null);
});

function loadActiveApps(getActiveApps, globals) {
  return loadTypeScript("src/entities/inapp/api/activeApps.ts", {
    "./index": { inappApi: { getActiveApps } },
  }, globals);
}
const app = (appId, appUrl = `https://services.example/${appId}`) => ({
  appId, appUrl, name: `Service ${appId}`, subtitle: "", description: "", iconUrl: "", darkIconUrl: null,
});
const page = (content, hasNext = false) => ({ data: { data: { content, hasNext } } });

test("active-app catalog follows pagination and excludes non-web or credential-bearing destinations", async () => {
  const calls = [];
  const pages = [page([app("First"), app("Unsafe", "javascript:alert(1)")], true), page([
    app("Second"), app("Credentials", "https://user:password@services.example"),
  ])];
  const { getAllActiveInApps } = loadActiveApps(async (index, size) => {
    calls.push([index, size]);
    return pages[index];
  });
  assert.deepEqual((await getAllActiveInApps()).map(item => item.appId), ["First", "Second"]);
  assert.deepEqual(calls, [[0, 10], [1, 10]]);
});

test("AID service lookup fetches current server data and stops at the matching page", async () => {
  let latestUrl = "https://services.example/old";
  const calls = [];
  const { getActiveInApp } = loadActiveApps(async index => {
    calls.push(index);
    return index === 0 ? page([app("Other")], true) : page([app("Target", latestUrl)], true);
  });
  assert.equal((await getActiveInApp("Target")).appUrl, latestUrl);
  latestUrl = "https://services.example/current";
  assert.equal((await getActiveInApp("Target")).appUrl, latestUrl);
  assert.deepEqual(calls, [0, 1, 0, 1]);
});

test("missing or unsafe services are unavailable rather than launched from stale data", async () => {
  const { getActiveInApp } = loadActiveApps(async () => page([app("Unsafe", "file:///private/data")]));
  assert.equal(await getActiveInApp("Removed"), null);
  assert.equal(await getActiveInApp("Unsafe"), null);
});

test("case-insensitive service lookup accepts only a unique fallback and prefers an exact match across pages", async () => {
  const pages = [
    page([app("Abc"), app("Solo"), app("Invalid", "file:///private/data")], true),
    page([app("ABC"), app("Solo")]),
  ];
  const { getActiveInApp } = loadActiveApps(async index => pages[index]);

  assert.equal((await getActiveInApp("ABC")).appId, "ABC");
  assert.equal(await getActiveInApp("abc"), null);
  assert.equal((await getActiveInApp("sOlo")).appId, "Solo");
  assert.equal(await getActiveInApp("invalid"), null);
});

test("native active-app validation accepts uppercase HTTPS and @ outside the URL authority", async () => {
  const entries = [
    app("Uppercase", "HTTPS://SERVICES.EXAMPLE/Path?Mode=Compact"),
    app("Path", "https://services.example/@member"),
    app("Query", "https://services.example/path?email=demo@example.test"),
    app("Fragment", "https://services.example/path#@profile"),
  ];
  const { getAllActiveInApps, getActiveInApp } = loadActiveApps(
    async () => page(entries), require("./helpers/load-react-native-url.cjs"),
  );
  assert.deepEqual(Array.from(await getAllActiveInApps(), item => item.appId), ["Uppercase", "Path", "Query", "Fragment"]);
  assert.equal((await getActiveInApp("Uppercase")).appUrl, entries[0].appUrl);
});

test("native active-app validation rejects authority credentials, backslashes and control characters", async () => {
  const entries = [
    app("Password", "https://user:fixture@services.example/path"),
    app("Username", "https://user@services.example/path"),
    app("AuthoritySlash", "https://services.example\\@untrusted.example/path"),
    app("PathSlash", "https://services.example/path\\other"),
    app("Newline", "https://services.example/\npath"),
    app("Tab", "https://services.example/\tpath"),
    app("Null", "https://services.example/\u0000path"),
    app("Delete", "https://services.example/\u007fpath"),
    app("Opaque", "javascript:alert(1)"),
    app("EmptyHost", "https:///path"),
  ];
  const { getAllActiveInApps } = loadActiveApps(
    async () => page(entries), require("./helpers/load-react-native-url.cjs"),
  );
  assert.equal((await getAllActiveInApps()).length, 0);
});

test("broken pagination and connection failures remain retryable errors", async () => {
  const empty = loadActiveApps(async () => page([], true));
  await assert.rejects(empty.getAllActiveInApps());
  let calls = 0;
  const repeated = loadActiveApps(async () => { calls += 1; return page([app("Repeated")], true); });
  await assert.rejects(repeated.getAllActiveInApps());
  assert.equal(calls, 2);
  const offline = loadActiveApps(async () => { throw new Error("offline fixture"); });
  await assert.rejects(offline.getActiveInApp("Target"), /offline fixture/);
});

const uriBuilder = loadTypeScript("src/features/app-webview/buildAppWebViewUri.ts");

test("service URI context belongs in the query before an existing fragment", () => {
  const uri = uriBuilder.buildAppWebViewUri("https://services.example/app?mode=compact#details", {
    top: 24, bottom: 16, token: "fixture +/&=?#value",
  });
  const parsed = new URL(uri);
  assert.equal(parsed.pathname, "/app");
  assert.equal(parsed.hash, "#details");
  assert.equal(parsed.searchParams.get("mode"), "compact");
  assert.equal(parsed.searchParams.get("top"), "24");
  assert.equal(parsed.searchParams.get("bottom"), "16");
  assert.equal(parsed.searchParams.get("token"), "fixture +/&=?#value");
});

test("service URI replaces stale context parameters and represents a missing token as empty", () => {
  const parsed = new URL(uriBuilder.buildAppWebViewUri(
    "https://services.example/app?top=old&top=duplicate&bottom=old&token=stale&mode=compact",
    { top: 0, bottom: 10, token: null },
  ));
  assert.deepEqual(parsed.searchParams.getAll("top"), ["0"]);
  assert.deepEqual(parsed.searchParams.getAll("bottom"), ["10"]);
  assert.deepEqual(parsed.searchParams.getAll("token"), [""]);
  assert.equal(parsed.searchParams.get("mode"), "compact");
});

test("service URI does not depend on the platform URL implementation or rewrite signed query values", () => {
  class UnsupportedURL {
    constructor() { throw new Error("Platform URL mutation is unsupported"); }
  }
  const { buildAppWebViewUri } = loadTypeScript("src/features/app-webview/buildAppWebViewUri.ts", {}, {
    URL: UnsupportedURL, URLSearchParams: UnsupportedURL,
  });
  assert.equal(buildAppWebViewUri(
    "https://services.example/app?signature=a%20b%2fc&flag&to%70=old&bottom=old&token=stale#section?view=detail",
    { top: 20, bottom: 10, token: "fixture +/#" },
  ), "https://services.example/app?signature=a%20b%2fc&flag&top=20&bottom=10&token=fixture%20%2B%2F%23#section?view=detail");
});

test("service URI query/hash behavior also holds with the installed React Native URL polyfills", () => {
  const nativeUrl = require("./helpers/load-react-native-url.cjs");
  const { buildAppWebViewUri } = loadTypeScript("src/features/app-webview/buildAppWebViewUri.ts", {}, nativeUrl);
  const parsed = new URL(buildAppWebViewUri(
    "https://services.example/app?mode=compact&token=old#details",
    { top: 24, bottom: 16, token: "fixture +value" },
  ));
  assert.deepEqual(parsed.searchParams.getAll("token"), ["fixture +value"]);
  assert.equal(parsed.searchParams.get("mode"), "compact");
  assert.equal(parsed.hash, "#details");
});

test("malformed query encoding cannot crash the native deep-link parser", () => {
  const { resolver: nativeResolver } = loadNavigation("android", require("./helpers/load-react-native-url.cjs"));
  assert.doesNotThrow(() => nativeResolver.resolveDeepLink("dodamdodam://night-study/apply?tab=%"));
  assert.doesNotThrow(() => nativeResolver.resolveDeepLink("dodamdodam://apps/ValidId?unused=%"));
});

test("widget synchronization sends display metadata without launch URLs or authentication context", async () => {
  const saved = [];
  const { saveAidAppsToWidget } = loadTypeScript("src/shared/lib/widget/aidWidget.ts", {
    "react-native": {
      NativeModules: { AidWidget: { updateApps: async json => { saved.push(JSON.parse(json)); } } },
      Platform: { OS: "android" },
    },
  });
  await saveAidAppsToWidget([{
    ...app("Selected"),
    subtitle: "Service description",
    iconUrl: "https://assets.example/icon.png",
    darkIconUrl: "https://assets.example/icon-dark.png",
  }]);
  assert.deepEqual(saved, [[{
    appId: "Selected",
    name: "Service Selected",
    subtitle: "Service description",
    iconUrl: "https://assets.example/icon.png",
    darkIconUrl: "https://assets.example/icon-dark.png",
  }]]);
});

// A single-state/effect harness runs the actual hook across render/effect boundaries.
function createUriHookFixture() {
  let route = { params: { appUrl: "https://services.example/first", name: "First" } };
  let insets = { top: 20, bottom: 12 };
  let initialized = false;
  let state;
  let dependencies;
  let pendingEffect;
  let cleanup;
  const tokenRequests = [];
  const { useAppWebViewUri } = loadTypeScript("src/features/app-webview/useAppWebViewUri.ts", {
    react: {
      useState: initial => {
        if (!initialized) { state = initial; initialized = true; }
        return [state, next => { state = next; }];
      },
      useEffect: (effect, nextDependencies) => {
        if (!dependencies || nextDependencies.some((value, index) => !Object.is(value, dependencies[index]))) {
          dependencies = nextDependencies;
          pendingEffect = effect;
        }
      },
    },
    "@react-navigation/native": { useRoute: () => route },
    "react-native-safe-area-context": { useSafeAreaInsets: () => insets },
    "@entities/api/common/tokenStorage": {
      tokenStorage: { getAccessToken: () => {
        const request = deferred();
        tokenRequests.push(request);
        return request.promise;
      } },
    },
    "./buildAppWebViewUri": uriBuilder,
  });
  return {
    render: () => useAppWebViewUri().uri,
    flushEffects: () => {
      if (!pendingEffect) return;
      cleanup?.();
      const effect = pendingEffect;
      pendingEffect = undefined;
      cleanup = effect();
    },
    changeService: appUrl => { route = { params: { appUrl, name: "Changed" } }; },
    changeInsets: next => { insets = next; },
    tokenRequests,
  };
}

test("WebView hides the old service URI immediately when destination or insets change", async () => {
  const fixture = createUriHookFixture();
  assert.equal(fixture.render(), "");
  fixture.flushEffects();
  fixture.tokenRequests[0].resolve("fixture-first");
  await Promise.resolve();
  assert.equal(new URL(fixture.render()).pathname, "/first");
  fixture.changeService("https://services.example/second");
  assert.equal(fixture.render(), "");
  fixture.flushEffects();
  fixture.tokenRequests[1].resolve("fixture-second");
  await Promise.resolve();
  assert.equal(new URL(fixture.render()).pathname, "/second");
  fixture.changeInsets({ top: 30, bottom: 12 });
  assert.equal(fixture.render(), "");
});

test("a late token lookup for the previous service cannot replace the current service URI", async () => {
  const fixture = createUriHookFixture();
  fixture.render();
  fixture.flushEffects();
  fixture.changeService("https://services.example/second");
  fixture.render();
  fixture.flushEffects();
  fixture.tokenRequests[1].resolve("fixture-current");
  await Promise.resolve();
  const currentUri = fixture.render();
  assert.equal(new URL(currentUri).pathname, "/second");
  fixture.tokenRequests[0].resolve("fixture-obsolete");
  await Promise.resolve();
  assert.equal(fixture.render(), currentUri);
});


test("Android supports both service link formats and gives the short aid path to the AID tab", () => {
  const fixture = createLinkingFixture();
  assert.equal(fixture.linking.config.screens.AidEntry, "apps/:appId");
  for (const id of ["Service-ID", "Mixed%2BCase", "service-123"]) {
    assert.deepEqual(resolveDeepLink(`dodamdodam://aid/${id}`), resolveDeepLink(`dodamdodam://apps/${id}`));
    assert.deepEqual(fixture.linking.getStateFromPath(`aid/${id}`), fixture.linking.getStateFromPath(`apps/${id}`));
  }
  for (const path of ["%", "App%2FOther", "App/Other"]) {
    assert.equal(resolveDeepLink(`dodamdodam://aid/${path}`), null);
    assert.equal(resolveDeepLink(`dodamdodam://apps/${path}`), null);
  }
});

test("iOS keeps the existing mini-app launch screen behind the same public link", () => {
  const { resolver } = loadNavigation("ios");
  const state = resolver.resolveDeepLink("dodamdodam://apps/Mixed%2BCase?appId=Other");
  assert.equal(state.routes[0].state.routes[0].name, "Aid");
  assert.deepEqual(stackDestination(state), {
    name: "InAppLaunch", params: { appId: "Mixed+Case" },
  });
});

test("iOS mini-app launch rejects an unsafe appUrl and opens validated apps", async () => {
  const activeApps = loadActiveApps(async () => page([
    app("Unsafe", "https://user:password@services.example/app"),
    app("Valid", "https://services.example/valid"),
  ]));
  const launcher = loadTypeScript("src/features/inapp/inAppLauncher.ts", {
    "@entities/inapp/storage/skipStorage": { skipStorage: { isSkipped: async () => true } },
  });

  const launch = async appId => {
    const events = [];
    const { InAppLaunchPage } = loadTypeScript("src/pages/inapp-launch/InAppLaunchPage.tsx", {
      react: { useCallback: callback => callback },
      "react/jsx-runtime": { jsx: () => null },
      "react-native": { ActivityIndicator: "ActivityIndicator", View: "View" },
      "@react-navigation/native": {
        useFocusEffect: effect => { effect(); },
        useNavigation: () => ({
          goBack: () => { events.push(["goBack"]); },
          replace: (name, params) => { events.push(["replace", name, params.appUrl]); },
        }),
        useRoute: () => ({ params: { appId } }),
      },
      "@entities/inapp/api/activeApps": activeApps,
      "@features/inapp": launcher,
      "@shared/theme": { useTheme: () => ({ colors: { background: { default: "#fff" }, brand: { primary: "#000" } } }) },
      "@shared/ui": { toast: { error: message => { events.push(["error", message]); } } },
    });

    InAppLaunchPage();
    await new Promise(resolve => setImmediate(resolve));
    return events;
  };

  assert.deepEqual(await launch("Unsafe"), [["error", "미니앱을 열 수 없어요"], ["goBack"]]);
  assert.deepEqual(await launch("valid"), [["replace", "AppWebView", "https://services.example/valid"]]);
});

test("the widget settings link opens above the AID tab on Android only", () => {
  const url = "dodamdodam://aid-widget-settings";
  const state = resolveDeepLink(url);
  assert.equal(state.routes[0].state.routes[0].name, "Aid");
  assert.equal(stackDestination(state).name, "AidWidgetSettings");
  assert.equal(loadNavigation("ios").resolver.resolveDeepLink(url), null);
});

const widgetSelection = loadTypeScript("src/entities/inapp/widgetSelection.ts");

test("all apps opt into new additions in catalogue order without changing the saved order", () => {
  const { createWidgetSelection, getSelectedWidgetAppIds } = widgetSelection;
  const existing = [app("First"), app("Second")];
  const expanded = [app("Newest"), ...existing];
  const initialIds = ["Second", "First"];

  const partial = createWidgetSelection(initialIds, existing, false);
  assert.equal(partial.includeNewApps, false);
  assert.deepEqual(getSelectedWidgetAppIds(expanded, partial), initialIds);
  const full = createWidgetSelection(initialIds, existing);
  assert.equal(full.includeNewApps, true);
  assert.deepEqual(getSelectedWidgetAppIds(expanded, full), [...initialIds, "Newest"]);
  assert.equal(createWidgetSelection(["First"], existing).includeNewApps, false);
  assert.equal(createWidgetSelection([], existing).includeNewApps, false);
});

test("Android bridge saves the full-selection mode even when the app order stayed the same", async () => {
  const writes = [];
  const { getAidWidgetSettings, saveAidWidgetSelection, supportsAidWidgetSettings } =
    loadTypeScript("src/shared/lib/widget/aidWidget.ts", {
      "react-native": {
        NativeModules: { AidWidget: {
          getSettings: async () => JSON.stringify({ apps: [], selectedAppIds: null }),
          setSelectedApps: async json => { writes.push(JSON.parse(json)); },
        } },
        Platform: { OS: "android" },
      },
    });
  assert.equal(supportsAidWidgetSettings, true);
  assert.equal((await getAidWidgetSettings()).selectedAppIds, null);
  const empty = { appIds: [], includeNewApps: false };
  const legacy = { appIds: ["FirstApp", "SecondApp"], includeNewApps: false };
  await saveAidWidgetSelection(empty, empty);
  await saveAidWidgetSelection({ ...legacy }, legacy);
  assert.deepEqual(writes, []);

  const full = { ...legacy, includeNewApps: true };
  await saveAidWidgetSelection(full, legacy);
  await saveAidWidgetSelection({ appIds: ["SecondApp"], includeNewApps: false }, full);
  await saveAidWidgetSelection(empty, legacy);
  assert.deepEqual(writes, [full, ["SecondApp"], []]);
});

test("iOS keeps older saved arrays and can round-trip the full-selection mode", async () => {
  let saved = JSON.stringify(["Second", "First"]);
  const { widgetSelectionStorage: storage } = loadTypeScript("src/entities/inapp/storage/widgetSelectionStorage.ts", {
    "expo-secure-store": {
      getItemAsync: async () => saved,
      setItemAsync: async (_, value) => { saved = value; },
    },
  });
  const legacy = await storage.getSelection();
  assert.deepEqual(legacy, { appIds: ["Second", "First"], includeNewApps: false });
  const full = { ...legacy, includeNewApps: true };
  await storage.setSelection(full);
  assert.deepEqual(await storage.getSelection(), full);
  await storage.setSelection({ appIds: [], includeNewApps: false });
  assert.deepEqual(JSON.parse(saved), []);
});

test("iOS widget sync looks past the saved IDs for new apps when all are selected", async () => {
  const requests = [];
  const writes = [];
  const pages = [page([app("First"), app("Second")], true), page([app("New")])];
  const { syncInAppWidgetFromQuery } = loadTypeScript("src/features/inapp/useInAppWidgetSync.ts", {
    react: {},
    "react-native": {},
    "@react-navigation/native": {},
    "@tanstack/react-query": {},
    "@entities/inapp/api": { inappApi: { getActiveApps: async index => {
      requests.push(index);
      return pages[index];
    } } },
    "@entities/inapp/api/queryKeys": { inappQueryKeys: { widgetApps: ["apps"] } },
    "@entities/inapp/storage/widgetSelectionStorage": {},
    "@entities/inapp/widgetSelection": widgetSelection,
    "@shared/lib/widget/inAppWidget": { saveInAppsToWidget: apps => writes.push(apps.map(item => item.appId)) },
  });
  await syncInAppWidgetFromQuery({
    cancelQueries: async () => {},
    fetchQuery: ({ queryFn }) => queryFn({ signal: new AbortController().signal }),
  }, { appIds: ["Second", "First"], includeNewApps: true });
  assert.deepEqual(requests, [0, 1]);
  assert.deepEqual(writes, [["Second", "First", "New"]]);
});

test("foreground widget sync reuses a recent successful update and retries a failed save", async () => {
  const firstSave = deferred();
  let now = 0;
  let fetches = 0;
  let saves = 0;
  let foreground;
  let cleanup;
  const { useAidWidgetSync } = loadTypeScript("src/features/inapp/useAidWidgetSync.ts", {
    react: { useEffect: effect => { cleanup = effect(); } },
    "react-native": {
      AppState: { addEventListener: (_, listener) => {
        foreground = () => listener("active");
        return { remove() {} };
      } },
    },
    "@entities/inapp/api/activeApps": {
      getAllActiveInApps: async () => { fetches++; return []; },
    },
    "@shared/lib/widget/aidWidget": {
      supportsAidWidget: true,
      saveAidAppsToWidget: async () => {
        saves++;
        if (saves === 1) await firstSave.promise;
        if (saves === 2) throw new Error("Widget save failed");
      },
    },
  }, { performance: { now: () => now } });
  const settle = () => new Promise(resolve => setImmediate(resolve));

  useAidWidgetSync();
  foreground();
  await settle();
  assert.equal(fetches, 1);

  now = 1000;
  firstSave.resolve();
  await settle();

  now = 300999;
  foreground();
  await settle();
  assert.equal(fetches, 1);

  now = 301000;
  foreground();
  await settle();
  assert.equal(fetches, 2);

  foreground();
  await settle();
  assert.equal(fetches, 3);
  assert.equal(saves, 3);
  cleanup();
});
