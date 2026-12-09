export const ONLINE_WINDOW_MINUTES = 5;

export type OnlineUser = {
  id: string;
  name: string | null;
  username: string | null;
  lastSeenAt: string;
};

export type OnlineSnapshot = {
  count: number;
  users: OnlineUser[];
  windowMinutes: number;
};
