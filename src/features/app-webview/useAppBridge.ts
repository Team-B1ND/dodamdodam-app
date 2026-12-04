import { useCallback, useEffect, useRef } from "react";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import { AppState, BackHandler } from "react-native";
import { Actions, BridgeCore, Errors, Response, useBridgeUi } from "@b1nd/aid-kit/bridge-kit/app";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import type { WebView, WebViewMessageEvent } from "react-native-webview";
import type { HapticRequest } from "@b1nd/aid-kit/bridge-kit/app";
import { triggerHaptic } from "@shared/hooks";
import { useNfcRead } from "./screens/NfcRead";

const toBridgeLocation = ({ coords, timestamp }: Location.LocationObject) => ({
	coords: {
		latitude: coords.latitude,
		longitude: coords.longitude,
		altitude: coords.altitude,
		accuracy: coords.accuracy,
		altitudeAccuracy: coords.altitudeAccuracy,
		heading: coords.heading,
		speed: coords.speed,
	},
	timestamp,
});

export const useAppBridge = () => {
	const navigation = useNavigation();
	const focused = useIsFocused();
	const bridge = useRef<BridgeCore | null>(null);
	const core = bridge.current ?? (bridge.current = new BridgeCore());
	const webView = useRef<WebView | null>(null);
	const { open } = useBridgeUi();
	const { scan: scanNfc, NfcSheet } = useNfcRead();
	const retryLocationPush = useRef<(() => void) | null>(null);
	const closing = useRef(false);
	const setWebView = useCallback((node: WebView | null) => {
		webView.current = node;
	}, []);
	useEffect(() => {
		if (!focused) return;
		const cleanups = core.startPush((action, data) => {
			if (webView.current && !closing.current) {
				core.send(webView.current, Response(action, action, true, data));
			}
		});
		return () => cleanups.forEach(cleanup => cleanup());
	}, [core, focused]);

	const webViewProps = {
		ref: setWebView,
		onMessage: (event: WebViewMessageEvent) => {
			if (!webView.current || !navigation.isFocused() || closing.current) return;
			let request;
			try {
				request = JSON.parse(event.nativeEvent.data);
			} catch {
				return;
			}
			void core.receive(webView.current, request);
		},
	};

	// 닫힌 웹뷰의 브릿지 요청과 응답을 다음 미니앱에 전달하지 않는다.
	if (!focused) return { webViewProps, NfcSheet };

	// SYNC/ACK는 BridgeCore가 직접 처리하고 콜백을 호출하지 않는다. 다만 등록돼 있지 않으면
	// NOT_SUPPORT(data: undefined)로 응답하고, 웹이 그걸 Object.values로 까다가 터져 화면이 비었다.
	core.mount(Actions.SYNC, async () => null);
	core.mount(Actions.ACK, async () => null);

	core.mount(Actions.NAVIGATION_POP, async () => {
		if (closing.current || !navigation.isFocused() || !navigation.canGoBack()) return null;
		closing.current = true;
		navigation.goBack();
		return null;
	});

	core.mountPush(Actions.NAVIGATION_POP, (send) => {
		const handler = BackHandler.addEventListener("hardwareBackPress", () => {
			if (!navigation.isFocused()) return false;
			send({});
			return true;
		});
		return () => handler.remove();
	});

	core.mount(Actions.QR_SCAN, async () => {
		return await open(Actions.QR_SCAN);
	});

	core.mount(Actions.GPS_GET, async () => {
		const { status } = await Location.requestForegroundPermissionsAsync().catch(() => ({ status: null }));
		if (status !== "granted") return Errors.PREMISSION_DENIED as any;
		retryLocationPush.current?.();

		const location = await Location.getCurrentPositionAsync({
			accuracy: Location.Accuracy.High,
			mayShowUserSettingsDialog: false,
		}).catch(() => null);
		if (!location) return Errors.UNKNOWN as any;

		return toBridgeLocation(location);
	});

	core.mountPush(Actions.GPS_GET, (send) => {
		let subscription: Location.LocationSubscription | null = null;
		let active = true;
		let foreground = AppState.currentState === null || AppState.currentState === "active";
		let starting = false;
		let retryPending = false;
		const canWatch = () => active && foreground && navigation.isFocused();

		const stopWatching = () => {
			subscription?.remove();
			subscription = null;
		};

		const refresh = async () => {
			if (!canWatch() || subscription) return;
			if (starting) {
				retryPending = true;
				return;
			}

			starting = true;
			try {
				const { status } = await Location.getForegroundPermissionsAsync();
				if (!canWatch() || status !== "granted") return;

				const watcher = await Location.watchPositionAsync(
					{ accuracy: Location.Accuracy.High, distanceInterval: 5, mayShowUserSettingsDialog: false },
					(location) => {
						if (canWatch()) send(toBridgeLocation(location));
					},
				);
				if (canWatch()) subscription = watcher;
				else watcher.remove();
			} catch {
				// 위치 서비스를 사용할 수 없으면 다음 권한 확인을 기다린다.
			} finally {
				starting = false;
				if (retryPending) {
					retryPending = false;
					void refresh();
				}
			}
		};

		const retry = () => { void refresh(); };
		retryLocationPush.current = retry;
		const appState = AppState.addEventListener("change", state => {
			foreground = state === "active";
			if (foreground) retry();
			else stopWatching();
		});
		const removeFocusListener = navigation.addListener("focus", retry);
		const removeBlurListener = navigation.addListener("blur", stopWatching);
		retry();

		return () => {
			active = false;
			retryLocationPush.current = null;
			appState.remove();
			removeFocusListener();
			removeBlurListener();
			stopWatching();
		};
	});

	core.mount(Actions.NFC_READ, async () => {
		const result = await scanNfc();
		return result ?? Errors.CANCELLED;
	});

	core.mountPush(Actions.NFC_READ, (send) => {
		return () => {};
	});

	core.mount(Actions.CAMERA_CAPTURE, async () => {
		const { status } = await ImagePicker.requestCameraPermissionsAsync();
		if (status !== "granted") return Errors.PREMISSION_DENIED as any;

		const result = await ImagePicker.launchCameraAsync({
			mediaTypes: ["images"],
			quality: 0.8,
			base64: true,
		});

		if (result.canceled || !result.assets?.[0]) return Errors.CANCELLED as any;

		const asset = result.assets[0];
		return {
			uri: asset.uri,
			base64: asset.base64 ?? null,
			width: asset.width,
			height: asset.height,
			mimeType: asset.mimeType ?? "image/jpeg",
			fileName: asset.fileName ?? "photo.jpg",
		};
	});

	core.mount(Actions.FILE_SELECT, async () => {
		const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });

		if (result.canceled || !result.assets?.[0]) return Errors.CANCELLED as any;

		const asset = result.assets[0];
		return {
			uri: asset.uri,
			name: asset.name,
			size: asset.size ?? 0,
			mimeType: asset.mimeType ?? "application/octet-stream",
		};
	});

	core.mount(Actions.HAPTIC, async (payload) => {
		const { style } = (payload ?? {}) as Partial<HapticRequest>;
		const done = await triggerHaptic(style).catch(() => false);
		return done ? null : (Errors.UNKNOWN as any);
	});

	core.mount(Actions.FILE_SAVE, async (payload) => {
		const { url, fileName } = (payload ?? {}) as { url?: string; fileName?: string };
		if (!url || !/^https?:\/\//i.test(url)) return Errors.UNKNOWN as any;

		const safeName = fileName?.split(/[\\/]/).pop()?.trim() || "download";
		try {
			const download = await FileSystem.downloadAsync(url, `${FileSystem.cacheDirectory}${safeName}`);
			if (download.status < 200 || download.status >= 300) {
				await FileSystem.deleteAsync(download.uri, { idempotent: true });
				return Errors.UNKNOWN as any;
			}

			if (!(await Sharing.isAvailableAsync())) return Errors.NOT_SUPPORT as any;

			await Sharing.shareAsync(download.uri);
			return { uri: download.uri };
		} catch {
			return Errors.UNKNOWN as any;
		}
	});

	return { webViewProps, NfcSheet };
};
