import "server-only";
import { createSpursNext } from "@spurs/auth/next";

export const spurs = createSpursNext({
  scope: "openid profile email phone",
  publicPaths: ["/", "/login", "/logout", "/r", "/receipts", "/download", "/sw.js", "/manifest.webmanifest", "/icons", "/api/v1", "/api/webhooks", "/api/cron", "/.well-known/spurs-business.json"],
});

export const getSpursUser = () => spurs.getUser();
export const requireSpursUser = (returnTo?: string) => spurs.requireUser(returnTo);
