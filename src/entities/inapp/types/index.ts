export interface InApp {
  appId: string;
  name: string;
  subtitle: string | null;
  description: string;
  iconUrl: string | null;
  darkIconUrl: string | null;
  appUrl: string;
}

export interface InAppPageResponse {
  content: InApp[];
  hasNext: boolean;
}

export interface WidgetSelection {
  appIds: string[];
  includeNewApps: boolean;
}

export interface InAppDetail {
  appId: string;
  teamId: string;
  name: string;
  subtitle: string;
  description: string | null;
  iconUrl: string;
  darkIconUrl: string | null;
  inquiryMail: string;
  active: boolean;
}

export interface InAppTeam {
  teamId: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  githubUrl: string | null;
  isOwner: boolean;
}
