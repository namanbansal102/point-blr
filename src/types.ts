export interface OriginLocation {
  lat: number;
  lon: number;
  label: string;
  areaName?: string;
  postcode?: string | null;
  mode: 'gps' | 'manual';
  queryUsed?: string;
}

export interface PhotonFeature {
  type: 'Feature';
  properties: {
    name?: string;
    street?: string;
    locality?: string;
    district?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
    postcode?: string;
    osm_value?: string;
  };
  geometry: {
    type: 'Point';
    coordinates: [number, number]; // [lon, lat]
  };
}

export interface ParsedRegionSummary {
  city: string;
  count: number;
  pincodes: string[];
}

export interface ParsedStockAlert {
  productTitle: string | null;
  priceLine: string | null;
  productUrl: string | null;
  bengaluruPincodes: string[];
  excludedRegions: ParsedRegionSummary[];
  excludedCount: number;
}

export interface PincodeRouteResult {
  pincode: string;
  lat: number;
  lon: number;
  areaName: string;
  displayLabel: string;
  source: 'photon' | 'nominatim';
  haversineKm: number;
  roadDistanceKm: number | null;
  durationMin: number | null;
  effectiveDistanceKm: number;
  rank: number;
}

export interface DeliveryRouteLeg {
  order: number;
  fromPincode: string | null;
  fromLabel: string;
  toPincode: string | null;
  toAreaName: string;
  toLabel: string;
  toLat: number;
  toLon: number;
  roadDistanceKm: number | null;
  durationMin: number | null;
  directDistanceKm: number;
  effectiveDistanceKm: number;
  isReturnToOrigin: boolean;
}

export interface RouteGeometry {
  coordinates: Array<[number, number]>; // [lat, lon]
  distanceKm: number;
  durationMin: number | null;
  fallback?: boolean;
}

export interface OptimizeResponse {
  origin: {
    lat: number;
    lon: number;
    label: string;
  };
  nearest: PincodeRouteResult;
  results: PincodeRouteResult[];
  route: DeliveryRouteLeg[];
  totalDistanceKm: number;
  totalDurationMin: number | null;
  returnToOrigin: boolean;
  unresolvedPincodes: string[];
  shortestRouteGeometry: RouteGeometry | null;
  routingProvider: string;
}
