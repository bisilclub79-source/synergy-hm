import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { getAuthHmacKey, getPortOne, getSocialAuth } from './settings';
import type { KoreanAppProvider } from '../src/types';

/**
 * 한국형 기존 앱 간편인증 · 간편로그인 서버 라우트
 *
 * 1) PortOne V2 통합 본인인증/간편인증 (PASS · 카카오톡 · 네이버 · 토스 등 앱 푸시 인증)
 *    - 프론트에서 PortOne.requestIdentityVerification 호출 후 identityVerificationId 전달
 *    - 서버에서 PortOne REST API (`GET /identity-verifications/{id}`)로 VERIFIED 상태 검증
 *
 * 2) 카카오 로그인(Kakao OAuth) · 네이버 로그인(Naver OAuth) 직접 팝업 연동
 *    - AI Studio 크로스오리진 iframe 제약 준수: APP_URL 기반 redirect_uri,
 *      SameSite=None; Secure; HttpOnly 브라우저 바운드 state 쿠키, 단일 사용 claim 티켓,
 *      쿠키 기반 POST 요청 시 엄격한 Origin 헤더 검증
 */

const PORTONE_API = 'https://api.portone.io';
const STATE_TTL_MS = 10 * 60 * 1000; // 10분
const MAX_PENDING_STATES = 1000;
const CLAIM_TTL_MS = 2 * 60 * 1000; // 2분 (일회용 클레임 티켓)
const MAX_CLAIMS = 1000;

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const CLAIM_COOKIE_NAME = 'oauth_claim_ticket';

const ALLOWED_PROVIDERS = new Set<KoreanAppProvider>(['kakao', 'naver', 'toss', 'pass']);
const IDV_ID_REGEX = /^[a-zA-Z0-9_-]{6,120}$/;

interface PendingStateEntry {
  provider: 'kakao' | 'naver';
  nonceHash: string;
  expiresAt: number;
}

export interface VerifiedAuthClaim {
  syntheticEmail: string;
  derivedPassword: string;
  profile: {
    provider: KoreanAppProvider;
    displayName: string;
    email: string;
    phone: string;
    photoURL: string;
  };
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __krOauthPendingStates?: Map<string, PendingStateEntry>;
  __krOauthClaims?: Map<string, VerifiedAuthClaim>;
};

const pendingStates = (globalStore.__krOauthPendingStates ??= new Map());
const pendingClaims = (globalStore.__krOauthClaims ??= new Map());

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  return Boolean(originHeader && originHeader === getExpectedOrigin());
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function deriveFirebaseCredentials(uniqueSubject: string): {
  syntheticEmail: string;
  derivedPassword: string;
} {
  const hmacKey = getAuthHmacKey();
  const emailDigest = crypto
    .createHmac('sha256', hmacKey)
    .update(`synergy-member-subject:${uniqueSubject}`, 'utf8')
    .digest('hex');
  const pwDigest = crypto
    .createHmac('sha256', hmacKey)
    .update(`synergy-member-secret:${uniqueSubject}`, 'utf8')
    .digest('hex');

  return {
    syntheticEmail: `kr_${emailDigest.slice(0, 24)}@member.synergyhm.kr`,
    derivedPassword: `Kr!${pwDigest.slice(0, 40)}9a`,
  };
}

function formatKoreanPhone(raw?: string): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  const normalized = digits.startsWith('82') && digits.length >= 11 ? `0${digits.slice(2)}` : digits;
  if (normalized.length === 11) {
    return `${normalized.slice(0, 3)}-${normalized.slice(3, 7)}-${normalized.slice(7)}`;
  }
  if (normalized.length === 10) {
    return `${normalized.slice(0, 3)}-${normalized.slice(3, 6)}-${normalized.slice(6)}`;
  }
  return raw.trim().slice(0, 30);
}

function createOAuthState(provider: 'kakao' | 'naver'): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    provider,
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): 'kakao' | 'naver' | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return null;
  }
  return entry.provider;
}

function saveClaimTicket(claim: Omit<VerifiedAuthClaim, 'expiresAt'>): string {
  const now = Date.now();
  for (const [key, entry] of pendingClaims.entries()) {
    if (entry.expiresAt <= now) pendingClaims.delete(key);
  }
  while (pendingClaims.size >= MAX_CLAIMS) {
    const oldestKey = pendingClaims.keys().next().value;
    if (!oldestKey) break;
    pendingClaims.delete(oldestKey);
  }
  const ticket = crypto.randomBytes(32).toString('hex');
  pendingClaims.set(ticket, { ...claim, expiresAt: now + CLAIM_TTL_MS });
  return ticket;
}

function peekClaimTicket(ticket: string | undefined): boolean {
  if (!ticket) return false;
  const entry = pendingClaims.get(ticket);
  if (!entry) return false;
  if (entry.expiresAt <= Date.now()) {
    pendingClaims.delete(ticket);
    return false;
  }
  return true;
}

function consumeClaimTicket(ticket: string | undefined): VerifiedAuthClaim | null {
  if (!ticket) return null;
  const entry = pendingClaims.get(ticket);
  if (!entry) return null;
  pendingClaims.delete(ticket); // Single-use
  if (entry.expiresAt <= Date.now()) return null;
  return entry;
}

function renderOAuthCallbackHtml(
  success: boolean,
  provider?: KoreanAppProvider,
  errorMessage?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || '간편인증에 실패했습니다.' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? '인증이 완료되었습니다. 창이 자동으로 닫힙니다.'
    : '인증에 실패했습니다. 이 창을 닫고 다시 시도해 주세요.';

  return `<!doctype html>
<html lang="ko">
  <head><meta charset="utf-8" /><title>간편인증 완료</title></head>
  <body style="font-family:sans-serif;padding:24px;text-align:center;color:#111827">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p style="font-size:14px">${statusText}</p>
  </body>
</html>`;
}

const CLAIM_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

export function registerQuickAuthRoutes(app: Express) {
  // 1. 공개 간편인증 채널 가용 상태 조회 (비밀값 제외)
  app.get('/api/auth/providers', (_req: Request, res: Response) => {
    const p = getPortOne();
    const sa = getSocialAuth();
    res.json({
      portoneIdentity: {
        enabled: p.identityLive,
        storeId: p.storeId || '',
        identityChannelKey: p.identityChannelKey || '',
        hasApiSecret: Boolean(p.apiSecret),
      },
      kakaoOAuth: sa.kakaoEnabled,
      naverOAuth: sa.naverEnabled,
      redirectUri: getRedirectUri('/auth/callback'),
    });
  });

  // 2. PortOne V2 통합 본인인증/간편인증 (PASS · 카카오톡 · 네이버 · 토스) 검증 및 회원 자격증명 발급
  app.post('/api/identity/complete', async (req: Request, res: Response) => {
    try {
      const identityVerificationId =
        typeof req.body?.identityVerificationId === 'string'
          ? req.body.identityVerificationId.trim()
          : '';
      const rawProvider =
        typeof req.body?.provider === 'string' ? (req.body.provider.trim() as KoreanAppProvider) : 'pass';
      const provider: KoreanAppProvider = ALLOWED_PROVIDERS.has(rawProvider) ? rawProvider : 'pass';

      if (!IDV_ID_REGEX.test(identityVerificationId)) {
        return res.status(400).json({ error: '유효하지 않은 본인인증 요청 번호입니다.' });
      }

      const { apiSecret } = getPortOne();
      if (!apiSecret) {
        return res.status(503).json({
          error: '서버에 PortOne V2 API Secret이 설정되지 않아 본인인증을 검증할 수 없습니다.',
        });
      }

      const verifyResp = await fetch(
        `${PORTONE_API}/identity-verifications/${encodeURIComponent(identityVerificationId)}`,
        {
          headers: { Authorization: `PortOne ${apiSecret}` },
        },
      );

      if (!verifyResp.ok) {
        const detail = await verifyResp.text().catch(() => '');
        console.error('[identity/complete] PortOne error:', verifyResp.status, detail);
        return res.status(400).json({
          error: '본인인증 결과를 확인할 수 없습니다. 인증을 완료한 뒤 다시 시도해 주세요.',
        });
      }

      const data = (await verifyResp.json()) as {
        status?: string;
        verifiedCustomer?: {
          id?: string;
          ci?: string;
          di?: string;
          name?: string;
          phoneNumber?: string;
        };
      };

      if (data.status !== 'VERIFIED' || !data.verifiedCustomer) {
        return res.status(400).json({
          error: '간편인증이 아직 완료되지 않았습니다. 앱에서 인증 승인 후 다시 확인해 주세요.',
        });
      }

      const customer = data.verifiedCustomer;
      const uniqueKey = (customer.ci || customer.di || customer.id || '').trim();
      if (!uniqueKey) {
        return res.status(400).json({
          error: '본인인증 고유 식별자(CI/DI)를 확인할 수 없습니다.',
        });
      }

      // CI 기준 고유 식별자이므로 PASS/카카오/네이버/토스 중 어느 앱으로 본인인증하든 동일 회원으로 매칭됩니다.
      const creds = deriveFirebaseCredentials(`kr-ci:${uniqueKey}`);
      const displayName = (customer.name || '인증회원').trim().slice(0, 120);
      const phone = formatKoreanPhone(customer.phoneNumber);

      return res.json({
        syntheticEmail: creds.syntheticEmail,
        derivedPassword: creds.derivedPassword,
        profile: {
          provider,
          displayName,
          email: '',
          phone,
          photoURL: '',
        },
      });
    } catch (err: any) {
      console.error('[identity/complete]', err?.message);
      return res.status(500).json({ error: '간편인증 검증 중 서버 오류가 발생했습니다.' });
    }
  });

  // 3. 카카오 로그인 OAuth Authorize URL 발급
  app.get('/api/auth/kakao/url', (_req: Request, res: Response) => {
    const { kakaoClientId } = getSocialAuth();
    if (!kakaoClientId) {
      return res.status(400).json({
        error: '카카오 REST API 키가 아직 설정되지 않았습니다.',
      });
    }
    const { state, nonce } = createOAuthState('kakao');
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: STATE_TTL_MS,
    });

    const params = new URLSearchParams({
      client_id: kakaoClientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      state,
    });
    return res.json({ url: `https://kauth.kakao.com/oauth/authorize?${params.toString()}` });
  });

  // 4. 네이버 로그인 OAuth Authorize URL 발급
  app.get('/api/auth/naver/url', (_req: Request, res: Response) => {
    const { naverClientId, naverClientSecret } = getSocialAuth();
    if (!naverClientId || !naverClientSecret) {
      return res.status(400).json({
        error: '네이버 Client ID / Client Secret이 아직 설정되지 않았습니다.',
      });
    }
    const { state, nonce } = createOAuthState('naver');
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: STATE_TTL_MS,
    });

    const params = new URLSearchParams({
      client_id: naverClientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      state,
    });
    return res.json({ url: `https://nid.naver.com/oauth2.0/authorize?${params.toString()}` });
  });

  // 5. OAuth Callback (카카오 · 네이버 공통 — 슬래시 유무 모두 등록)
  app.get(['/auth/callback', '/auth/callback/'], async (req: Request, res: Response) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const cookies = parseCookies(req.headers.cookie);
    const stateNonce = cookies[STATE_COOKIE_NAME];

    res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

    const provider = consumeOAuthState(state, stateNonce);
    if (error || !code || !provider) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, undefined, error || '인증 세션(state)이 유효하지 않습니다.'));
      return;
    }

    const sa = getSocialAuth();
    const redirectUri = getRedirectUri('/auth/callback');

    try {
      if (provider === 'kakao') {
        const bodyParams: Record<string, string> = {
          grant_type: 'authorization_code',
          client_id: sa.kakaoClientId,
          redirect_uri: redirectUri,
          code,
        };
        if (sa.kakaoClientSecret) {
          bodyParams.client_secret = sa.kakaoClientSecret;
        }

        const tokenResp = await fetch('https://kauth.kakao.com/oauth/token', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8',
          },
          body: new URLSearchParams(bodyParams),
        });
        const tokenData = (await tokenResp.json()) as { access_token?: string; error_description?: string };
        if (!tokenResp.ok || !tokenData.access_token) {
          throw new Error(tokenData.error_description || '카카오 토큰 발급에 실패했습니다.');
        }

        const meResp = await fetch('https://kapi.kakao.com/v2/user/me', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        const meData = (await meResp.json()) as {
          id?: number | string;
          kakao_account?: {
            email?: string;
            name?: string;
            phone_number?: string;
            profile?: { nickname?: string; profile_image_url?: string };
          };
        };
        if (!meResp.ok || !meData.id) {
          throw new Error('카카오 프로필 조회에 실패했습니다.');
        }

        const acct = meData.kakao_account;
        const creds = deriveFirebaseCredentials(`kakao:${String(meData.id)}`);
        const displayName = (acct?.name || acct?.profile?.nickname || '카카오 회원').trim().slice(0, 120);
        const email = (acct?.email || '').trim().toLowerCase().slice(0, 200);
        const phone = formatKoreanPhone(acct?.phone_number);
        const photoURL = (acct?.profile?.profile_image_url || '').trim().slice(0, 1000);

        const ticket = saveClaimTicket({
          syntheticEmail: creds.syntheticEmail,
          derivedPassword: creds.derivedPassword,
          profile: { provider: 'kakao', displayName, email, phone, photoURL },
        });
        res.cookie(CLAIM_COOKIE_NAME, ticket, {
          ...CLAIM_COOKIE_OPTIONS,
          maxAge: CLAIM_TTL_MS,
        });
        res.type('html').send(renderOAuthCallbackHtml(true, 'kakao'));
        return;
      }

      // provider === 'naver'
      const tokenResp = await fetch('https://nid.naver.com/oauth2.0/token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: sa.naverClientId,
          client_secret: sa.naverClientSecret,
          redirect_uri: redirectUri,
          code,
          state: state || '',
        }),
      });
      const tokenData = (await tokenResp.json()) as { access_token?: string; error_description?: string };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || '네이버 토큰 발급에 실패했습니다.');
      }

      const meResp = await fetch('https://openapi.naver.com/v1/nid/me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const meData = (await meResp.json()) as {
        response?: {
          id?: string;
          name?: string;
          nickname?: string;
          email?: string;
          mobile?: string;
          profile_image?: string;
        };
      };
      const naverUser = meData.response;
      if (!meResp.ok || !naverUser?.id) {
        throw new Error('네이버 프로필 조회에 실패했습니다.');
      }

      const creds = deriveFirebaseCredentials(`naver:${naverUser.id}`);
      const displayName = (naverUser.name || naverUser.nickname || '네이버 회원').trim().slice(0, 120);
      const email = (naverUser.email || '').trim().toLowerCase().slice(0, 200);
      const phone = formatKoreanPhone(naverUser.mobile);
      const photoURL = (naverUser.profile_image || '').trim().slice(0, 1000);

      const ticket = saveClaimTicket({
        syntheticEmail: creds.syntheticEmail,
        derivedPassword: creds.derivedPassword,
        profile: { provider: 'naver', displayName, email, phone, photoURL },
      });
      res.cookie(CLAIM_COOKIE_NAME, ticket, {
        ...CLAIM_COOKIE_OPTIONS,
        maxAge: CLAIM_TTL_MS,
      });
      res.type('html').send(renderOAuthCallbackHtml(true, 'naver'));
    } catch (err: any) {
      console.error('[auth/callback]', err?.message);
      // Avoid 502/503/504 so AI Studio Nginx reverse proxy never intercepts with warmup.html
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, undefined, err?.message || '간편로그인 처리 중 오류가 발생했습니다.'));
    }
  });

  // 6. 팝업 COOP 대비 대기 티켓 존재 여부 확인
  app.get('/api/auth/status', (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    const ticket = cookies[CLAIM_COOKIE_NAME];
    res.json({ connected: peekClaimTicket(ticket) });
  });

  // 7. 일회용 OAuth 클레임 교환 (SameSite=None 쿠키 CSRF 방어를 위해 Origin 엄격 검증)
  app.post('/api/auth/oauth-claim', (req: Request, res: Response) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: '허용되지 않은 요청 출처(Origin)입니다.' });
      return;
    }
    const cookies = parseCookies(req.headers.cookie);
    const ticket = cookies[CLAIM_COOKIE_NAME];
    res.clearCookie(CLAIM_COOKIE_NAME, CLAIM_COOKIE_OPTIONS);

    const claim = consumeClaimTicket(ticket);
    if (!claim) {
      res.status(401).json({ error: '유효한 간편로그인 세션이 없거나 만료되었습니다.' });
      return;
    }

    res.json({
      syntheticEmail: claim.syntheticEmail,
      derivedPassword: claim.derivedPassword,
      profile: claim.profile,
    });
  });
}
