export function previewAuthOrigin(env: NodeJS.ProcessEnv) {
  if (
    env.VERCEL_ENV !== "preview" ||
    !env.VERCEL_GIT_COMMIT_REF ||
    env.VERCEL_GIT_COMMIT_REF === "main" ||
    env.JWT_SECRET ||
    env.AUTH0_CLIENT_SECRET ||
    !env.PREVIEW_AUTH_ORIGIN
  )
    return null;

  const url = new URL(env.PREVIEW_AUTH_ORIGIN);
  if (url.protocol !== "https:" || url.href !== url.origin + "/")
    throw new Error("PREVIEW_AUTH_ORIGIN invalide");
  return url.origin;
}

export function testDatabase(value: string) {
  const url = new URL(value);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    url.pathname !== "/platemate_test" ||
    url.search
  )
    throw new Error("Base de test dédiée obligatoire");
  return value;
}
