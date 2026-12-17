// Short-lived GitHub Actions OIDC credentials for the staging-only Product Lab.
let cachedToken = "";
let cachedExpiry = 0;
function decodeJwtPayload(token) {
  const part = token.split(".")[1];
  if (!part) throw new Error("PRODUCT_LAB_OIDC_TOKEN_INVALID");
  return JSON.parse(Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
}
export async function productLabAuthorizationHeader() {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedExpiry > now + 60) return "Bearer " + cachedToken;
  const endpoint = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const requestToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!endpoint || !requestToken) throw new Error("PRODUCT_LAB_GITHUB_OIDC_UNAVAILABLE");
  const url = new URL(endpoint);
  url.searchParams.set("audience", "mosaic-product-lab");
  const response = await fetch(url, { headers: { Authorization: "Bearer " + requestToken, Accept: "application/json" } });
  if (!response.ok) throw new Error("PRODUCT_LAB_OIDC_REQUEST_HTTP_" + response.status);
  const payload = await response.json();
  if (typeof payload.value !== "string" || payload.value.length < 100) throw new Error("PRODUCT_LAB_OIDC_TOKEN_INVALID");
  const claims = decodeJwtPayload(payload.value);
  if (claims.repository !== "ecooorg/Mosaic" || claims.ref !== "refs/heads/main" ||
      claims.workflow_ref !== "ecooorg/Mosaic/.github/workflows/product-lab-live.yml@refs/heads/main" ||
      !["workflow_dispatch", "schedule", "push", "workflow_run"].includes(claims.event_name)) {
    throw new Error("PRODUCT_LAB_OIDC_CLAIMS_REJECTED");
  }
  cachedToken = payload.value;
  cachedExpiry = Number(claims.exp || 0);
  return "Bearer " + cachedToken;
}
