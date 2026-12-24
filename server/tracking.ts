import type { Express, Request, Response } from 'express';
import { getSweetTrackerKey } from './settings';

export type CarrierDerivedStatus = 'PREPARING' | 'SHIPPED' | 'DELIVERED' | 'UNKNOWN';

export interface TrackingEventItem {
  time: string;
  location: string;
  statusText: string;
  description?: string;
}

export interface TrackingLookupResult {
  ok: boolean;
  provider: 'sweettracker' | 'delivery-tracker' | 'none';
  courier: string;
  courierName: string;
  trackingNo: string;
  derivedStatus: CarrierDerivedStatus;
  summaryText: string;
  shippedAt?: string;
  deliveredAt?: string;
  events: TrackingEventItem[];
  message?: string;
}

interface CourierMapping {
  name: string;
  sweetTrackerCode: string;
  deliveryTrackerId: string;
}

const COURIER_MAP: Record<string, CourierMapping> = {
  cj: { name: 'CJ대한통운', sweetTrackerCode: '04', deliveryTrackerId: 'kr.cjlogistics' },
  lotte: { name: '롯데택배', sweetTrackerCode: '08', deliveryTrackerId: 'kr.lotte' },
  hanjin: { name: '한진택배', sweetTrackerCode: '05', deliveryTrackerId: 'kr.hanjin' },
  epost: { name: '우체국택배', sweetTrackerCode: '01', deliveryTrackerId: 'kr.epost' },
  logen: { name: '로젠택배', sweetTrackerCode: '06', deliveryTrackerId: 'kr.logen' },
  kdexp: { name: '경동택배', sweetTrackerCode: '23', deliveryTrackerId: 'kr.kdexp' },
};

const TRACKING_NO_RE = /^[0-9a-zA-Z]{6,24}$/;
const CACHE_TTL_MS = 2 * 60 * 1000;
const trackingCache = new Map<string, { expiresAt: number; data: TrackingLookupResult }>();

function sanitizeTrackingNo(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\s-]/g, '').trim().slice(0, 24);
}

function sanitizeCourierCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().slice(0, 20);
}

function toIsoIfValid(raw?: string): string | undefined {
  if (!raw) return undefined;
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString();
}

async function querySweetTracker(
  courier: string,
  mapping: CourierMapping,
  trackingNo: string,
  apiKey: string,
): Promise<TrackingLookupResult | null> {
  const url = new URL('https://info.sweettracker.co.kr/api/v1/trackingInfo');
  url.searchParams.set('t_key', apiKey);
  url.searchParams.set('t_code', mapping.sweetTrackerCode);
  url.searchParams.set('t_invoice', trackingNo);

  const res = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) return null;

  const data: any = await res.json().catch(() => null);
  if (!data || data.status === false || data.code) {
    return {
      ok: false,
      provider: 'sweettracker',
      courier,
      courierName: mapping.name,
      trackingNo,
      derivedStatus: 'UNKNOWN',
      summaryText: typeof data?.msg === 'string' ? data.msg : '운송장 정보를 아직 확인할 수 없습니다.',
      events: [],
      message: typeof data?.msg === 'string' ? data.msg : undefined,
    };
  }

  const details: any[] = Array.isArray(data.trackingDetails) ? data.trackingDetails : [];
  const events: TrackingEventItem[] = details.slice(-15).map((d) => ({
    time: String(d.timeString || ''),
    location: String(d.where || ''),
    statusText: String(d.kind || ''),
    description: d.manName ? `담당: ${String(d.manName)}` : undefined,
  }));

  const level = Number(data.level || 0);
  const completed = data.completeYN === 'Y' || data.complete === true || level >= 6;
  let derivedStatus: CarrierDerivedStatus = 'UNKNOWN';
  if (completed) {
    derivedStatus = 'DELIVERED';
  } else if (level >= 2 || events.length > 0) {
    derivedStatus = 'SHIPPED';
  } else if (level === 1) {
    derivedStatus = 'PREPARING';
  }

  const last = events[events.length - 1];
  const first = events[0];
  const summaryText =
    derivedStatus === 'DELIVERED'
      ? `배송완료${last?.location ? ` (${last.location})` : ''}`
      : last
        ? `${last.statusText || '배송중'}${last.location ? ` · ${last.location}` : ''}`
        : '택배사 인수 대기 중';

  return {
    ok: events.length > 0 || level >= 1,
    provider: 'sweettracker',
    courier,
    courierName: mapping.name,
    trackingNo,
    derivedStatus,
    summaryText,
    shippedAt: toIsoIfValid(first?.time),
    deliveredAt: derivedStatus === 'DELIVERED' ? toIsoIfValid(last?.time) || new Date().toISOString() : undefined,
    events,
  };
}

async function queryDeliveryTracker(
  courier: string,
  mapping: CourierMapping,
  trackingNo: string,
): Promise<TrackingLookupResult> {
  const endpoint = `https://apis.tracker.delivery/carriers/${encodeURIComponent(mapping.deliveryTrackerId)}/tracks/${encodeURIComponent(trackingNo)}`;
  const res = await fetch(endpoint, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(5000),
  });

  const data: any = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const msg =
      typeof data?.message === 'string'
        ? data.message
        : '택배사 시스템에 아직 송장이 등록되지 않았거나 조회 대기 중입니다.';
    return {
      ok: false,
      provider: 'delivery-tracker',
      courier,
      courierName: mapping.name,
      trackingNo,
      derivedStatus: 'UNKNOWN',
      summaryText: msg,
      events: [],
      message: msg,
    };
  }

  const progresses: any[] = Array.isArray(data.progresses) ? data.progresses : [];
  const events: TrackingEventItem[] = progresses.slice(-15).map((p) => ({
    time: String(p?.time || ''),
    location: String(p?.location?.name || ''),
    statusText: String(p?.status?.text || ''),
    description: typeof p?.description === 'string' ? p.description : undefined,
  }));

  const stateId = String(data?.state?.id || '').toLowerCase();
  const stateText = String(data?.state?.text || '');
  const last = events[events.length - 1];
  const first = events[0];

  let derivedStatus: CarrierDerivedStatus = 'UNKNOWN';
  if (stateId === 'delivered' || stateText.includes('배달완료') || stateText.includes('배송완료')) {
    derivedStatus = 'DELIVERED';
  } else if (
    ['at_pickup', 'in_transit', 'out_for_delivery'].includes(stateId) ||
    events.some((ev) => /집하|간선|터미널|이동|배송|배달출발|출고/.test(ev.statusText))
  ) {
    derivedStatus = 'SHIPPED';
  } else if (stateId === 'information_received') {
    derivedStatus = 'PREPARING';
  }

  const summaryText =
    derivedStatus === 'DELIVERED'
      ? `배송완료${last?.location ? ` (${last.location})` : ''}`
      : last
        ? `${last.statusText || stateText || '배송중'}${last.location ? ` · ${last.location}` : ''}`
        : stateText || '택배사 집하 확인 중';

  return {
    ok: true,
    provider: 'delivery-tracker',
    courier,
    courierName: mapping.name,
    trackingNo,
    derivedStatus,
    summaryText,
    shippedAt: toIsoIfValid(first?.time),
    deliveredAt: derivedStatus === 'DELIVERED' ? toIsoIfValid(last?.time) || new Date().toISOString() : undefined,
    events,
  };
}

export async function lookupCourierTracking(
  rawCourier: unknown,
  rawTrackingNo: unknown,
  bypassCache = false,
): Promise<TrackingLookupResult> {
  const courier = sanitizeCourierCode(rawCourier);
  const trackingNo = sanitizeTrackingNo(rawTrackingNo);
  const mapping = COURIER_MAP[courier];

  if (!mapping) {
    return {
      ok: false,
      provider: 'none',
      courier,
      courierName: courier || '미지원 택배사',
      trackingNo,
      derivedStatus: 'UNKNOWN',
      summaryText: '자동추적 지원 대상 택배사가 아닙니다.',
      events: [],
      message: '지원 택배사 코드(cj, lotte, hanjin, epost, logen, kdexp)를 확인해 주세요.',
    };
  }

  if (!TRACKING_NO_RE.test(trackingNo)) {
    return {
      ok: false,
      provider: 'none',
      courier,
      courierName: mapping.name,
      trackingNo,
      derivedStatus: 'UNKNOWN',
      summaryText: '유효한 운송장 번호 형식이 아닙니다.',
      events: [],
      message: '운송장 번호(숫자/영문 6~24자리)를 확인해 주세요.',
    };
  }

  const cacheKey = `${courier}:${trackingNo}`;
  if (!bypassCache) {
    const hit = trackingCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.data;
    }
  }

  let result: TrackingLookupResult | null = null;
  const { apiKey } = getSweetTrackerKey();

  if (apiKey) {
    try {
      const stResult = await querySweetTracker(courier, mapping, trackingNo, apiKey);
      if (stResult && stResult.ok) {
        result = stResult;
      } else if (stResult) {
        // SweetTracker에서 아직 미조회/키 오류 시 공개 트래커로 2차 확인
        const fallback = await queryDeliveryTracker(courier, mapping, trackingNo).catch(() => null);
        result = fallback && fallback.ok ? fallback : stResult;
      }
    } catch {
      // Fall back to public tracker
    }
  }

  if (!result) {
    try {
      result = await queryDeliveryTracker(courier, mapping, trackingNo);
    } catch (e: any) {
      result = {
        ok: false,
        provider: 'delivery-tracker',
        courier,
        courierName: mapping.name,
        trackingNo,
        derivedStatus: 'UNKNOWN',
        summaryText: '택배사 조회 서버 응답 대기 중',
        events: [],
        message: e?.message || '택배사 조회 중 일시적인 네트워크 지연이 발생했습니다.',
      };
    }
  }

  if (trackingCache.size > 500) {
    const firstKey = trackingCache.keys().next().value;
    if (firstKey) trackingCache.delete(firstKey);
  }
  trackingCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: result });
  return result;
}

export function registerTrackingRoutes(app: Express) {
  app.get('/api/shipping/tracking-status', (_req: Request, res: Response) => {
    const st = getSweetTrackerKey();
    res.json({
      sweetTrackerConfigured: Boolean(st.apiKey),
      sweetTrackerFromEnv: st.fromEnv,
      fallbackProvider: 'delivery-tracker',
      supportedCouriers: Object.entries(COURIER_MAP).map(([code, m]) => ({
        code,
        name: m.name,
        sweetTrackerCode: m.sweetTrackerCode,
      })),
    });
  });

  app.post('/api/shipping/tracking-test', async (_req: Request, res: Response) => {
    const st = getSweetTrackerKey();
    if (!st.apiKey) {
      return res.json({
        ok: false,
        fromEnv: false,
        message: 'SWEETTRACKER_API_KEY가 아직 감지되지 않았습니다. Secrets 이름(SWEETTRACKER_API_KEY)을 확인해 주세요.',
      });
    }
    try {
      const url = new URL('https://info.sweettracker.co.kr/api/v1/companylist');
      url.searchParams.set('t_key', st.apiKey);
      const upstream = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
      const data: any = await upstream.json().catch(() => null);
      if (!upstream.ok || !data || data.status === false || !Array.isArray(data.Company)) {
        return res.json({
          ok: false,
          fromEnv: st.fromEnv,
          message: typeof data?.msg === 'string' ? `스마트택배 응답: ${data.msg}` : 'API Key 인증에 실패했습니다. 발급된 키 값을 다시 확인해 주세요.',
        });
      }
      return res.json({
        ok: true,
        fromEnv: st.fromEnv,
        companyCount: data.Company.length,
        message: `스마트택배 정식 API 인증 성공! (연동 택배사 ${data.Company.length}개 확인됨)`,
      });
    } catch (e: any) {
      return res.json({
        ok: false,
        fromEnv: st.fromEnv,
        message: e?.message || '스마트택배 서버 연결 확인 중 오류가 발생했습니다.',
      });
    }
  });

  app.post('/api/shipping/track', async (req: Request, res: Response) => {
    const courier = req.body?.courier;
    const trackingNo = req.body?.trackingNo;
    const force = Boolean(req.body?.force);
    const result = await lookupCourierTracking(courier, trackingNo, force);
    res.json(result);
  });

  app.post('/api/shipping/track-batch', async (req: Request, res: Response) => {
    const rawItems: unknown[] = Array.isArray(req.body?.items) ? req.body.items.slice(0, 25) : [];
    const force = Boolean(req.body?.force);
    const results: Record<string, TrackingLookupResult> = {};

    // Concurrency-limited batch lookup (4 at a time)
    const queue = rawItems
      .map((raw: any) => ({
        orderId: typeof raw?.orderId === 'string' ? raw.orderId.trim().slice(0, 80) : '',
        courier: raw?.courier,
        trackingNo: raw?.trackingNo,
      }))
      .filter((x) => x.orderId);

    const CONCURRENCY = 4;
    for (let i = 0; i < queue.length; i += CONCURRENCY) {
      const slice = queue.slice(i, i + CONCURRENCY);
      await Promise.all(
        slice.map(async (item) => {
          results[item.orderId] = await lookupCourierTracking(item.courier, item.trackingNo, force);
        }),
      );
    }

    res.json({ results });
  });
}
