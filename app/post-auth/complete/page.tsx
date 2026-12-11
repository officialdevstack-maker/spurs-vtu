import { PostAuthCompletion } from "@/components/auth/post-auth-completion";
import { requireSpursUser } from "@/lib/spurs";

const FALLBACK_RETURN_TO = "/dashboard";

function safeReturnTo(value: string | string[] | undefined): string {
  if (typeof value !== "string") return FALLBACK_RETURN_TO;
  const appOrigin = "https://spurs-vtu.invalid";
  const destination = new URL(value, appOrigin);
  if (destination.origin !== appOrigin) return FALLBACK_RETURN_TO;
  return `${destination.pathname}${destination.search}${destination.hash}`;
}

export default async function PostAuthCompletePage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const { returnTo: requestedReturnTo } = await searchParams;
  const returnTo = safeReturnTo(requestedReturnTo);
  await requireSpursUser(returnTo);

  return <PostAuthCompletion returnTo={returnTo} />;
}
