export type OidcClaims = { sub: string; name?: string; username?: string; email?: string; phone?: string };

const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, 200) : undefined;

export function claimsFrom(record: Record<string, unknown>): OidcClaims | null {
  const sub = text(record.sub);
  if (!sub) return null;
  const name =
    text(record.name) ??
    text(record.fullname) ??
    text([text(record.given_name), text(record.family_name)].filter(Boolean).join(" "));
  return {
    sub,
    name,
    username: text(record.preferred_username) ?? text(record.username),
    email: text(record.email),
    phone: text(record.phone_number) ?? text(record.phone),
  };
}

export function mergeOidcClaims(tokenClaims: OidcClaims, userinfo: OidcClaims): OidcClaims | null {
  if (userinfo.sub !== tokenClaims.sub) return null;
  return {
    ...tokenClaims,
    name: userinfo.name ?? tokenClaims.name,
    username: userinfo.username ?? tokenClaims.username,
    email: userinfo.email ?? tokenClaims.email,
    phone: userinfo.phone ?? tokenClaims.phone,
  };
}
