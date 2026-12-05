const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/load-typescript.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));
function bridge(location) {
  const handlers = {}, pushes = {};
  const bridgeInstances = [];
  const navigationListeners = {};
  let appStateListener;
  let focused = true;
  let backCalls = 0;
  const navigation = {
    isFocused: () => focused,
    canGoBack: () => true,
    goBack: () => { backCalls++; },
    addListener: (event, listener) => {
      navigationListeners[event] = listener;
      return () => { delete navigationListeners[event]; };
    },
  };
  const { useAppBridge } = load('src/features/app-webview/useAppBridge.ts', {
    react: { useRef: current => ({ current }), useCallback: callback => callback, useEffect: () => {} },
    '@react-navigation/native': { useNavigation: () => navigation, useIsFocused: navigation.isFocused },
    'react-native': {
      BackHandler: {},
      AppState: {
        currentState: 'active',
        addEventListener: (_, listener) => {
          appStateListener = listener;
          return { remove: () => { appStateListener = undefined; } };
        },
      },
    },
    '@b1nd/aid-kit/bridge-kit/app': {
      Actions: new Proxy({}, { get: (_, name) => name }),
      Errors: { UNKNOWN: 'UNKNOWN', PREMISSION_DENIED: 'PERMISSION_DENIED' },
      BridgeCore: class {
        messages = [];
        constructor() { bridgeInstances.push(this); }
        mount(a, f) { handlers[a] = f; }
        mountPush(a, f) { pushes[a] = f; }
        receive(_, request) { this.messages.push(request); }
      },
      useBridgeUi: () => ({}),
    },
    'expo-location': { Accuracy: { High: 1 }, ...location },
    'expo-image-picker': {}, 'expo-document-picker': {}, 'expo-file-system/legacy': {}, 'expo-sharing': {},
    '@shared/hooks': { triggerHaptic: async () => true },
    './screens/NfcRead': { useNfcRead: () => ({}) },
  });
  const firstWebView = useAppBridge().webViewProps;
  return {
    handlers,
    pushes,
    get backCalls() { return backCalls; },
    bridgeInstances,
    firstWebView,
    reopenWebView: () => useAppBridge().webViewProps,
    emitAppState: state => appStateListener?.(state),
    setFocused: next => {
      focused = next;
      navigationListeners[next ? 'focus' : 'blur']?.();
    },
  };
}
test('reopening an AID WebView starts a separate bridge session', () => {
  const fixture = bridge({});
  const first = fixture.firstWebView;
  first.ref({});
  first.onMessage({ nativeEvent: { data: JSON.stringify({ type: 'NAVIGATION_POP' }) } });
  first.ref(null);
  const next = fixture.reopenWebView();
  next.ref({});
  next.onMessage({ nativeEvent: { data: JSON.stringify({ type: 'SYNC' }) } });
  assert.deepEqual(fixture.bridgeInstances.map(instance => instance.messages), [
    [{ type: 'NAVIGATION_POP' }], [{ type: 'SYNC' }],
  ]);
});
test('a WebView can close only once and only while focused', async () => {
  const fixture = bridge({});
  fixture.setFocused(false);
  await fixture.handlers.NAVIGATION_POP();
  assert.equal(fixture.backCalls, 0);
  fixture.setFocused(true);
  await fixture.handlers.NAVIGATION_POP();
  await fixture.handlers.NAVIGATION_POP();
  assert.equal(fixture.backCalls, 1);
});
test('a disabled location service returns a bridge error instead of rejecting', async () => {
  const { handlers } = bridge({
    requestForegroundPermissionsAsync: async () => ({ status: 'granted' }),
    getCurrentPositionAsync: async options => {
      assert.equal(options.mayShowUserSettingsDialog, false);
      throw new Error('Location settings unavailable');
    },
  });
  assert.equal(await handlers.GPS_GET(), 'UNKNOWN');
});
test('starting a location push does not prompt for permission and handles settings failures', async () => {
  let permissionRequests = 0;
  const { pushes } = bridge({
    requestForegroundPermissionsAsync: async () => { permissionRequests++; },
    getForegroundPermissionsAsync: async () => ({ status: 'granted' }),
    watchPositionAsync: async options => {
      assert.equal(options.mayShowUserSettingsDialog, false);
      throw new Error('Location settings unavailable');
    },
  });
  const stop = pushes.GPS_GET(() => assert.fail('No location to send'));
  await flush();
  stop();
  assert.equal(permissionRequests, 0);
});
test('a location subscription resolving after navigation away is removed and cannot send', async () => {
  let resolveWatch, callback, removals = 0;
  const { pushes } = bridge({
    getForegroundPermissionsAsync: async () => ({ status: 'granted' }),
    watchPositionAsync: (_, send) => {
      callback = send;
      return new Promise(resolve => { resolveWatch = resolve; });
    },
  });
  const stop = pushes.GPS_GET(() => assert.fail('Unmounted service received location'));
  await flush();
  stop();
  resolveWatch({ remove: () => { removals++; } });
  await flush();
  callback({});
  assert.equal(removals, 1);
});

test('an explicit permission grant starts the existing location push even during its first permission check', async () => {
  let finishFirstCheck, requests = 0, checks = 0, watches = 0;
  const { handlers, pushes } = bridge({
    requestForegroundPermissionsAsync: async () => {
      requests++;
      return { status: 'granted' };
    },
    getForegroundPermissionsAsync: async () => {
      if (++checks === 1) return new Promise(resolve => { finishFirstCheck = resolve; });
      return { status: 'granted' };
    },
    getCurrentPositionAsync: async () => ({ coords: {}, timestamp: 1 }),
    watchPositionAsync: async () => { watches++; return { remove() {} }; },
  });
  const stop = pushes.GPS_GET(() => {});
  assert.equal(requests, 0);

  assert.equal((await handlers.GPS_GET()).timestamp, 1);
  finishFirstCheck({ status: 'denied' });
  await flush();
  assert.equal(requests, 1);
  assert.equal(watches, 1);
  stop();
});

test('location push checks permission on return from settings and stops on blur', async () => {
  let status = 'denied';
  let watches = 0, removals = 0;
  const fixture = bridge({
    getForegroundPermissionsAsync: async () => ({ status }),
    watchPositionAsync: async () => {
      watches++;
      return { remove: () => { removals++; } };
    },
  });
  const stop = fixture.pushes.GPS_GET(() => {});
  await flush();
  assert.equal(watches, 0);

  fixture.emitAppState('background');
  status = 'granted';
  fixture.emitAppState('active');
  await flush();
  assert.equal(watches, 1);

  fixture.setFocused(false);
  assert.equal(removals, 1);
  fixture.emitAppState('active');
  await flush();
  assert.equal(watches, 1);

  fixture.setFocused(true);
  await flush();
  assert.equal(watches, 2);
  stop();
  assert.equal(removals, 2);
});
