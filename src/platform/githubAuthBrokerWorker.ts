const DATA_REPOSITORY = 'ecooorg/Mosaic-data';
const DATA_REPOSITORY_ID = '1497525425';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_API = 'https://api.github.com';
const MAX_BODY_BYTES = 4096;

// Reads at most maxBytes as the body streams in and cancels the stream past the limit; null when too large.
// Content-Length may be missing or false, so it is only an early hint (audit 2026-12-18, MO-07/MO-08).
async function readLimitedBytes(request, maxBytes) {
  const declared = request.headers.get('Content-Length');
  if (declared && /^\d+$/.test(declared) && Number(declared) > maxBytes) return null;
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

// Per-address limit from the edge-supplied CF-Connecting-IP (never a client header); a Response when refused.
async function limitClientIp(request, env, prefix, origin) {
  const clientIp = String(request.headers.get('CF-Connecting-IP') || '').trim();
  if (!clientIp || clientIp.length > 64 || /[\s,]/.test(clientIp)) {
    return error(503, 'RATE_LIMITER_UNAVAILABLE', 'Client identity is unavailable; the request is temporarily blocked.', origin);
  }
  let result;
  try { result = await env.AUTH_IP_RATE_LIMITER.limit({ key: prefix + clientIp }); }
  catch { return error(503, 'RATE_LIMITER_UNAVAILABLE', 'Request protection is temporarily unavailable.', origin); }
  return result?.success ? null : rateLimited(origin);
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '600',
    'Vary': 'Origin',
  };
}
function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      Pragma: 'no-cache',
      ...corsHeaders(origin),
    },
  });
}
function error(status, code, message, origin) {
  return json({ success: false, code, error: message }, status, origin);
}
function rateLimited(origin) {
  return new Response(JSON.stringify({ success: false, code: 'RATE_LIMITED', error: 'Too many authorization attempts. Try again shortly.' }), {
    status: 429,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, max-age=0', 'Retry-After': '60', Pragma: 'no-cache', ...corsHeaders(origin) },
  });
}
export async function handleGitHubAuthRequest(request, env, fetchImpl = fetch) {
  const origin = request.headers.get('Origin') || '';
  const allowedOrigin = String(env.ALLOWED_ORIGIN || '');
  if (!allowedOrigin || origin !== allowedOrigin) {
    return new Response('Forbidden', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== 'POST') return error(405, 'METHOD_NOT_ALLOWED', 'Use POST.', origin);
  if (!env.AUTH_IP_RATE_LIMITER || typeof env.AUTH_IP_RATE_LIMITER.limit !== 'function' ||
      !env.AUTH_USER_RATE_LIMITER || typeof env.AUTH_USER_RATE_LIMITER.limit !== 'function') {
    return error(503, 'RATE_LIMITER_NOT_CONFIGURED', 'Authorization protection is not configured.', origin);
  }
  if (!String(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) {
    return error(415, 'UNSUPPORTED_MEDIA_TYPE', 'Use application/json.', origin);
  }
  if (!env.APP_CLIENT_ID || !env.APP_CLIENT_SECRET || !env.CALLBACK_URL) {
    return error(503, 'BROKER_NOT_CONFIGURED', 'GitHub authorization broker is not configured.', origin);
  }

  // Cloudflare supplies CF-Connecting-IP at the edge. Never trust a client-supplied X-Forwarded-For value for an
  // authentication abuse-control key. The address is limited before any body is read.
  const refused = await limitClientIp(request, env, 'github-auth-ip:', origin);
  if (refused) return refused;
  const body = await readLimitedBytes(request, MAX_BODY_BYTES);
  if (!body) return error(413, 'REQUEST_TOO_LARGE', 'Authorization request is too large.', origin);
  let input;
  try { input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body)); }
  catch { return error(400, 'INVALID_JSON', 'Authorization request is invalid.', origin); }
  const code = typeof input?.code === 'string' ? input.code : '';
  const codeVerifier = typeof input?.codeVerifier === 'string' ? input.codeVerifier : '';
  const redirectUri = typeof input?.redirectUri === 'string' ? input.redirectUri : '';
  if (!code || code.length > 2048 || !/^[A-Za-z0-9._~-]{43,128}$/.test(codeVerifier)) {
    return error(400, 'INVALID_AUTHORIZATION_CODE', 'Authorization code or PKCE verifier is invalid.', origin);
  }
  if (redirectUri !== String(env.CALLBACK_URL)) {
    return error(400, 'CALLBACK_MISMATCH', 'GitHub authorization callback URL does not match the configured callback.', origin);
  }


  let tokenData;
  try {
    const tokenResponse = await fetchImpl(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: String(env.APP_CLIENT_ID),
        client_secret: String(env.APP_CLIENT_SECRET),
        code,
        redirect_uri: String(env.CALLBACK_URL),
        code_verifier: codeVerifier,
        repository_id: DATA_REPOSITORY_ID,
      }).toString(),
    });
    tokenData = await tokenResponse.json().catch(() => ({}));
    const upstreamError = typeof tokenData?.error === 'string' ? tokenData.error.slice(0, 80) : '';
    if (!tokenResponse.ok || upstreamError || typeof tokenData?.access_token !== 'string' || tokenData?.token_type !== 'bearer') {
      // Log only GitHub's machine-readable error code and HTTP status. Never log codes,
      // tokens, client secrets, or upstream descriptions that may contain sensitive data.
      console.warn(JSON.stringify({ event: 'github_oauth_exchange_failed', status: tokenResponse.status, upstreamError: upstreamError || undefined }));
      if (upstreamError === 'incorrect_client_credentials' || upstreamError === 'bad_client_secret' || upstreamError === 'invalid_client') {
        return error(502, 'BROKER_CLIENT_CREDENTIALS_INVALID', 'The GitHub App Client ID or Client Secret configured in the broker is invalid or does not match.', origin);
      }
      if (upstreamError === 'installation_missing_access') {
        return error(403, 'APP_INSTALLATION_MISSING_ACCESS', 'Install the GitHub App for ecooorg and grant it access to Mosaic-data, then retry sign-in.', origin);
      }
      if (upstreamError === 'redirect_uri_mismatch') {
        return error(400, 'CALLBACK_MISMATCH', 'The GitHub App callback URL does not match its registered configuration.', origin);
      }
      return error(401, 'TOKEN_EXCHANGE_FAILED', upstreamError === 'bad_verification_code'
        ? 'GitHub rejected this one-time authorization code. Start a fresh sign-in and do not reuse the callback URL.'
        : 'GitHub did not authorize this sign-in (' + (upstreamError || 'HTTP ' + tokenResponse.status) + ').', origin);
    }
  } catch {
    return error(502, 'TOKEN_EXCHANGE_UNAVAILABLE', 'GitHub authorization is temporarily unavailable.', origin);
  }

  const token = tokenData.access_token;
  const authHeaders = {
    Accept: 'application/vnd.github+json',
    Authorization: 'Bearer ' + token,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Mosaic-Workspace/1.0',
  };
  try {
    const userResponse = await fetchImpl(GITHUB_API + '/user', { headers: authHeaders });
    if (!userResponse.ok) return error(401, 'USER_LOOKUP_FAILED', 'GitHub could not verify the signed-in user.', origin);
    const user = await userResponse.json();
    if (!Number.isSafeInteger(user?.id) || user.id <= 0 || typeof user?.login !== 'string') {
      return error(401, 'USER_LOOKUP_FAILED', 'GitHub returned an invalid user identity.', origin);
    }

    const repositoryResponse = await fetchImpl(GITHUB_API + '/repos/' + DATA_REPOSITORY, { headers: authHeaders });
    if (!repositoryResponse.ok) return error(403, 'DATA_REPOSITORY_UNAVAILABLE', 'This account cannot access the private Mosaic-data repository.', origin);
    const repository = await repositoryResponse.json();
    if (String(repository?.id) !== DATA_REPOSITORY_ID || repository?.private !== true ||
        repository?.permissions?.pull !== true || repository?.permissions?.push !== true) {
      return error(403, 'DATA_REPOSITORY_PERMISSION', 'The GitHub App must have read and write access to the private Mosaic-data repository.', origin);
    }

    let userLimit;
    try { userLimit = await env.AUTH_USER_RATE_LIMITER.limit({ key: 'github-user:' + String(user.id) }); }
    catch { return error(503, 'RATE_LIMITER_UNAVAILABLE', 'Authorization protection is temporarily unavailable.', origin); }
    if (!userLimit?.success) return rateLimited(origin);

    return json({
      access_token: token,
      token_type: 'bearer',
      expires_in: Number.isFinite(Number(tokenData.expires_in)) ? Number(tokenData.expires_in) : null,
      user: { id: String(user.id), login: user.login },
    }, 200, origin);
  } catch {
    return error(502, 'GITHUB_VERIFICATION_UNAVAILABLE', 'GitHub account verification is temporarily unavailable.', origin);
  }
}

export default {
  fetch(request, env) {
    const path = new URL(request.url).pathname;
    // deployment provenance: which commit is live (no secrets, no request data)
    if (request.method === 'GET' && path === '/health') {
      return new Response(JSON.stringify({ ok: true, service: 'mosaic-github-auth-broker', commit: env.GIT_SHA || null }),
        { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    }
    return handleGitHubAuthRequest(request, env);
  },
};
