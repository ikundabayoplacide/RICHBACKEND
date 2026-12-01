import geoip from 'geoip-lite';

export const detectUserLocation = (ip: string): string | null => {
  try {
    const geo = geoip.lookup(ip);
    if (!geo) return null;

    const parts = [geo.city, geo.region, geo.country].filter(Boolean);
    return parts.join(', ') || null;
  } catch (error) {
    console.error('Location detection failed:', error);
    return null;
  }
};
