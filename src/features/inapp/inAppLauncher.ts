import { skipStorage } from "@entities/inapp/storage/skipStorage";
import type { InApp } from "@entities/inapp/types";

// 소개를 다시 보지 않기로 한 미니앱은 바로 웹뷰로, 아니면 소개 화면으로 연다.
export const getInAppRoute = async (app: InApp) => {
  if (await skipStorage.isSkipped(app.appId)) {
    return {
      name: "AppWebView",
      params: {
        appUrl: app.appUrl,
        name: app.name,
        aidAppId: app.appId,
        iconUrl: app.iconUrl ?? "",
        darkIconUrl: app.darkIconUrl,
      },
    } as const;
  }

  return {
    name: "AppIn",
    params: {
      appId: app.appId,
      name: app.name,
      subTitle: app.subtitle ?? "",
      description: app.description,
      iconUrl: app.iconUrl ?? "",
      darkIconUrl: app.darkIconUrl,
      appUrl: app.appUrl,
    },
  } as const;
};
