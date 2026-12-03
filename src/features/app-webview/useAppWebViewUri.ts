import { useState, useEffect } from "react";
import { useRoute, type RouteProp } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tokenStorage } from "@entities/api/common/tokenStorage";
import { buildAppWebViewUri } from "./buildAppWebViewUri";

export interface AppWebViewParams {
  appUrl: string;
  name: string;
  // 푸시 알림으로 들어오면 아이콘 정보가 없다.
  iconUrl?: string;
  darkIconUrl?: string | null;
}

export type AppWebViewRouteProp = RouteProp<{ AppWebView: AppWebViewParams }, "AppWebView">;

interface ResolvedUri {
  params: AppWebViewParams;
  appUrl: string;
  top: number;
  bottom: number;
  uri: string;
}

export const useAppWebViewUri = () => {
  const { params } = useRoute<AppWebViewRouteProp>();
  const { top, bottom } = useSafeAreaInsets();
  const [resolved, setResolved] = useState<ResolvedUri | null>(null);

  useEffect(() => {
    let active = true;
    setResolved(null);

    const loadUri = async () => {
      try {
        const token = await tokenStorage.getAccessToken();
        if (!active) return;

        const uri = buildAppWebViewUri(params.appUrl, { top, bottom, token });
        setResolved({ params, appUrl: params.appUrl, top, bottom, uri });
      } catch {
        if (active) setResolved(null);
      }
    };

    void loadUri();
    return () => {
      active = false;
    };
  }, [params, params.appUrl, top, bottom]);

  // 새 주소나 새 열기 요청의 effect가 실행되기 전에도 이전 서비스의 토큰 포함 URI를 숨긴다.
  const uri =
    resolved?.params === params &&
    resolved.appUrl === params.appUrl &&
    resolved.top === top &&
    resolved.bottom === bottom
      ? resolved.uri
      : "";

  return { uri };
};
