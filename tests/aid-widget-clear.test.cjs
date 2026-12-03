const assert = require("node:assert/strict");
const { test } = require("node:test");
const loadTypeScript = require("./helpers/load-typescript.cjs");

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test("clearWidgetData clears iOS widget storage, SecureStore selection, and registered cache cleaner", async () => {
  const events = [];
  const inAppWidget = loadTypeScript("src/shared/lib/widget/inAppWidget.ts", {
    "react-native": {
      NativeModules: {
        RNInAppWidgetModule: {
          clearInApps: () => { events.push("ios:clearInApps"); },
          saveInApps: json => { events.push(`ios:saveInApps:${json}`); },
        },
      },
      Platform: { OS: "ios" },
    },
  });
  const aidWidget = loadTypeScript("src/shared/lib/widget/aidWidget.ts", {
    "react-native": { NativeModules: {}, Platform: { OS: "ios" } },
  });
  const { clearWidgetData, setWidgetCacheCleaner } = loadTypeScript("src/shared/lib/widget/clearWidgetData.ts", {
    "expo-secure-store": {
      deleteItemAsync: async key => { events.push(`secureStore:delete:${key}`); },
    },
    "./aidWidget": aidWidget,
    "./inAppWidget": inAppWidget,
  });

  setWidgetCacheCleaner(async () => { events.push("cache:clear"); });
  await clearWidgetData();

  assert.deepEqual(events, [
    "cache:clear",
    "ios:clearInApps",
    "secureStore:delete:inapp_widget_selected_ids",
  ]);
});

test("clearWidgetData falls back to saving an empty list when iOS clearInApps is unavailable", async () => {
  const calls = [];
  const inAppWidget = loadTypeScript("src/shared/lib/widget/inAppWidget.ts", {
    "react-native": {
      NativeModules: {
        RNInAppWidgetModule: {
          saveInApps: json => { calls.push(json); },
        },
      },
      Platform: { OS: "ios" },
    },
  });
  const aidWidget = loadTypeScript("src/shared/lib/widget/aidWidget.ts", {
    "react-native": { NativeModules: {}, Platform: { OS: "ios" } },
  });
  const { clearWidgetData } = loadTypeScript("src/shared/lib/widget/clearWidgetData.ts", {
    "expo-secure-store": { deleteItemAsync: async () => {} },
    "./aidWidget": aidWidget,
    "./inAppWidget": inAppWidget,
  });

  await clearWidgetData();
  assert.deepEqual(calls, ["[]"]);
});

test("clearWidgetData clears Android AID widget apps and selection and tolerates partial failures", async () => {
  const events = [];
  const inAppWidget = loadTypeScript("src/shared/lib/widget/inAppWidget.ts", {
    "react-native": { NativeModules: {}, Platform: { OS: "android" } },
  });
  const aidWidget = loadTypeScript("src/shared/lib/widget/aidWidget.ts", {
    "react-native": {
      NativeModules: {
        AidWidget: {
          updateApps: async json => {
            events.push(`android:updateApps:${json}`);
            throw new Error("simulated failure");
          },
          setSelectedApps: async json => {
            events.push(`android:setSelectedApps:${json}`);
          },
        },
      },
      Platform: { OS: "android" },
    },
  });
  const { clearWidgetData } = loadTypeScript("src/shared/lib/widget/clearWidgetData.ts", {
    "expo-secure-store": {
      deleteItemAsync: async key => { events.push(`secureStore:delete:${key}`); },
    },
    "./aidWidget": aidWidget,
    "./inAppWidget": inAppWidget,
  });

  await clearWidgetData();
  assert.deepEqual(events, [
    "android:updateApps:[]",
    "secureStore:delete:inapp_widget_selected_ids",
    "android:setSelectedApps:[]",
  ]);
});

test("widgetSelectionStorage.clear deletes the SecureStore selection key", async () => {
  const deleted = [];
  const { widgetSelectionStorage } = loadTypeScript("src/entities/inapp/storage/widgetSelectionStorage.ts", {
    "expo-secure-store": {
      getItemAsync: async () => null,
      setItemAsync: async () => {},
      deleteItemAsync: async key => { deleted.push(key); },
    },
  });

  await widgetSelectionStorage.clear();
  assert.deepEqual(deleted, ["inapp_widget_selected_ids"]);
});

test("clearing widget data invalidates an in-flight iOS sync and removes React Query widget caches", async () => {
  const selectionGate = deferred();
  const saved = [];
  const cancelled = [];
  const removed = [];
  const inAppWidget = loadTypeScript("src/shared/lib/widget/inAppWidget.ts", {
    "react-native": {
      NativeModules: {
        RNInAppWidgetModule: {
          saveInApps: json => { saved.push(JSON.parse(json)); },
          clearInApps: () => { saved.push("CLEARED"); },
        },
      },
      Platform: { OS: "ios" },
    },
  });
  const aidWidget = loadTypeScript("src/shared/lib/widget/aidWidget.ts", {
    "react-native": { NativeModules: {}, Platform: { OS: "ios" } },
  });
  const { clearWidgetData } = loadTypeScript("src/shared/lib/widget/clearWidgetData.ts", {
    "expo-secure-store": { deleteItemAsync: async () => {} },
    "./aidWidget": aidWidget,
    "./inAppWidget": inAppWidget,
  });
  const queryClient = {
    cancelQueries: async ({ queryKey }) => { cancelled.push(queryKey); },
    removeQueries: ({ queryKey }) => { removed.push(queryKey); },
  };
  const { useInAppWidgetSync, syncInAppWidget } = loadTypeScript("src/features/inapp/useInAppWidgetSync.ts", {
    react: {
      useCallback: fn => fn,
      useEffect: effect => { effect(); },
    },
    "react-native": { Platform: { OS: "ios" } },
    "@react-navigation/native": { useFocusEffect: () => {} },
    "@tanstack/react-query": {
      useQuery: () => {},
      useQueryClient: () => queryClient,
    },
    "@entities/inapp/api": { inappApi: {} },
    "@entities/inapp/api/queryKeys": {
      inappQueryKeys: {
        activeApps: ["inapp", "active"],
        widgetApps: ["inapp", "widget"],
        widgetSelection: ["inapp", "widget-selection"],
      },
    },
    "@entities/inapp/storage/widgetSelectionStorage": {
      widgetSelectionStorage: {
        getSelection: () => selectionGate.promise,
      },
    },
    "@entities/inapp/widgetSelection": loadTypeScript("src/entities/inapp/widgetSelection.ts"),
    "@shared/lib/widget/inAppWidget": inAppWidget,
  });

  useInAppWidgetSync();
  const inFlightSync = syncInAppWidget([
    { appId: "A", name: "App A", subtitle: null, description: "", iconUrl: null, darkIconUrl: null, appUrl: "https://a.example" },
  ]);

  await clearWidgetData();
  selectionGate.resolve({ appIds: ["A"], includeNewApps: false });
  await inFlightSync;

  assert.deepEqual(saved, ["CLEARED"]);
  assert.deepEqual(cancelled, [
    ["inapp", "widget"],
    ["inapp", "widget-selection"],
    ["inapp", "active"],
  ]);
  assert.deepEqual(removed, [
    ["inapp", "widget"],
    ["inapp", "widget-selection"],
    ["inapp", "active"],
  ]);
});

test("useLogout clears tokens, resets navigation, clears queryClient, and clears widget data", async () => {
  const events = [];
  const { useLogout } = loadTypeScript("src/features/auth/hooks/useLogout.ts", {
    react: { useCallback: fn => fn },
    "@react-navigation/native": {
      CommonActions: { reset: payload => ({ type: "RESET", payload }) },
      useNavigation: () => ({ dispatch: action => { events.push(`nav:${action.payload.routes[0].name}`); } }),
    },
    "@tanstack/react-query": {
      useQueryClient: () => ({
        cancelQueries: async () => { events.push("query:cancel"); },
        clear: () => { events.push("query:clear"); },
      }),
    },
    "@entities/api/common": {
      tokenStorage: { clear: async () => { events.push("token:clear"); } },
    },
    "@shared/lib/notification": {
      unregisterPushToken: () => { events.push("push:unregister"); },
    },
    "@shared/lib/widget/clearWidgetData": {
      clearWidgetData: async () => { events.push("widget:clear"); },
    },
  });

  const logout = useLogout();
  await logout();

  assert.deepEqual(events, [
    "push:unregister",
    "token:clear",
    "nav:Login",
    "query:cancel",
    "query:clear",
    "widget:clear",
  ]);
});

test("session expiry in basicApiHandler clears tokens, invokes handler, and clears widget data", async () => {
  const events = [];
  let responseErrorHandler;
  const fakeAxios = {
    create: () => ({
      interceptors: {
        request: { use: () => {} },
        response: { use: (_, onError) => { responseErrorHandler = onError; } },
      },
    }),
    isAxiosError: () => false,
    post: async () => { throw new Error("unexpected refresh"); },
  };

  const { setSessionExpiredHandler } = loadTypeScript("src/entities/api/common/basicApiHandler.ts", {
    axios: { default: fakeAxios },
    "@shared/config": { env: { API_BASE_URL: "https://api.example" } },
    "./tokenStorage": {
      tokenStorage: {
        getRefreshToken: async () => null,
        clear: async () => { events.push("token:clear"); },
      },
    },
    "@shared/lib/notification": {
      unregisterPushToken: () => { events.push("push:unregister"); },
    },
    "@shared/lib/widget/clearWidgetData": {
      clearWidgetData: async () => { events.push("widget:clear"); },
    },
    "@shared/ui/toast/toastManager": {
      toast: { warning: () => {}, error: () => {} },
    },
  });

  setSessionExpiredHandler(() => { events.push("session:expired"); });

  await assert.rejects(
    responseErrorHandler({ config: {}, response: { status: 401 } }),
  );

  assert.deepEqual(events, [
    "token:clear",
    "session:expired",
    "widget:clear",
    "push:unregister",
  ]);
});
