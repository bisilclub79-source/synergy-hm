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

export interface TrackingIntegrationStatus {
  sweetTrackerConfigured: boolean;
  sweetTrackerFromEnv: boolean;
  fallbackProvider: string;
  supportedCouriers: { code: string; name: string; sweetTrackerCode: string }[];
}

export async function fetchTrackingIntegrationStatus(): Promise<TrackingIntegrationStatus | null> {
  try {
    const res = await fetch('/api/shipping/tracking-status');
    if (!res.ok) return null;
    return (await res.json()) as TrackingIntegrationStatus;
  } catch {
    return null;
  }
}

export async function trackSingleShipment(
  courier: string,
  trackingNo: string,
  force = false,
): Promise<TrackingLookupResult | null> {
  const cleanTracking = trackingNo.replace(/[\s-]/g, '').trim();
  if (!courier || !cleanTracking) return null;
  try {
    const res = await fetch('/api/shipping/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courier, trackingNo: cleanTracking, force }),
    });
    if (!res.ok) return null;
    return (await res.json()) as TrackingLookupResult;
  } catch {
    return null;
  }
}

export async function trackBatchShipments(
  items: { orderId: string; courier: string; trackingNo: string }[],
  force = false,
): Promise<Record<string, TrackingLookupResult>> {
  const valid = items
    .map((it) => ({
      orderId: it.orderId,
      courier: it.courier,
      trackingNo: it.trackingNo.replace(/[\s-]/g, '').trim(),
    }))
    .filter((it) => it.orderId && it.courier && it.trackingNo);

  if (valid.length === 0) return {};

  const combined: Record<string, TrackingLookupResult> = {};
  for (let i = 0; i < valid.length; i += 25) {
    const chunk = valid.slice(i, i + 25);
    try {
      const res = await fetch('/api/shipping/track-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: chunk, force }),
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (data?.results && typeof data.results === 'object') {
        Object.assign(combined, data.results);
      }
    } catch {
      // Ignore network hiccups during background batch tracking
    }
  }
  return combined;
}
