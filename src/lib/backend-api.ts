export function resolveBackendApiUrl(
  configuredUrl = process.env.BACKEND_API_URL,
  nodeEnv = process.env.NODE_ENV
): string {
  const value = configuredUrl?.trim();
  if (!value && nodeEnv === "production") {
    throw new Error("BACKEND_API_URL is required in production");
  }

  let url: URL;
  try {
    url = new URL(value || "http://localhost:5000/api");
  } catch {
    throw new Error("BACKEND_API_URL must be a valid absolute URL");
  }
  const path = url.pathname.replace(/\/+$/, "");
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !path.endsWith("/api") ||
    path.endsWith("/api/api")
  ) {
    throw new Error("BACKEND_API_URL must be an HTTP(S) URL ending in /api without credentials, query, or fragment");
  }
  return url.toString().replace(/\/+$/, "");
}
