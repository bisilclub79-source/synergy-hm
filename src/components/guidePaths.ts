export type GuideSectionId = 'shipping' | 'legal';

export const GUIDE_PATH_MAP: Record<GuideSectionId, string> = {
  shipping: '/guide/shipping',
  legal: '/guide/legal',
};

export function parseGuideSectionFromPath(pathname: string): GuideSectionId | null {
  if (pathname === '/guide/shipping' || pathname === '/guide/returns') return 'shipping';
  if (pathname === '/guide/legal') return 'legal';
  return null;
}
