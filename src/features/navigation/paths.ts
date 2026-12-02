export const modulePath = (id: string, view = "") =>
  `/m/${encodeURIComponent(id)}${view ? `/${view}` : ""}`;
export const chapterPath = (id: string) => `/c/${encodeURIComponent(id)}`;
export const topicPath = (id: string) => `/t/${encodeURIComponent(id)}`;
export const sessionPath = (id: string) => `/s/${encodeURIComponent(id)}`;
export const isResourceId = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
