import express from 'express';
import type {Request, Response} from 'express';
import type {DeliveryRouteLeg, PincodeRouteResult} from './src/types';

// Bengaluru metropolitan bounding box for strict regional coordinate validation
const BLR_BOUNDS = {
  minLat: 12.70,
  maxLat: 13.25,
  minLon: 77.35,
  maxLon: 77.85,
};

const PHOTON_HEADERS: Record<string, string> = {
  Accept: '*/*',
  'Accept-Language': 'en-US,en;q=0.8',
  Origin: 'https://www.simplemaplab.com',
  Referer: 'https://www.simplemaplab.com/',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'cross-site',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',
};

interface PhotonProperties {
  osm_type?: string;
  osm_id?: number;
  osm_key?: string;
  osm_value?: string;
  type?: string;
  name?: string;
  street?: string;
  locality?: string;
  district?: string;
  city?: string;
  county?: string;
  state?: string;
  country?: string;
  countrycode?: string;
  postcode?: string;
}

interface PhotonFeature {
  type: 'Feature';
  properties: PhotonProperties;
  geometry: {
    type: 'Point';
    coordinates: [number, number]; // [lon, lat]
  };
}

interface PhotonCollection {
  type: 'FeatureCollection';
  features: PhotonFeature[];
}

interface GeocodedPincode {
  pincode: string;
  lat: number;
  lon: number;
  areaName: string;
  displayLabel: string;
  source: 'photon' | 'nominatim';
}

const searchCache = new Map<string, {ts: number; data: PhotonCollection}>();
const pincodeCache = new Map<string, GeocodedPincode>();
const CACHE_TTL_MS = 1000 * 60 * 60; // 1 hour

function isInBengaluru(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= BLR_BOUNDS.minLat &&
    lat <= BLR_BOUNDS.maxLat &&
    lon >= BLR_BOUNDS.minLon &&
    lon <= BLR_BOUNDS.maxLon
  );
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(3));
}

function formatPhotonLabel(props: PhotonProperties): string {
  const parts = [
    props.name,
    props.street,
    props.locality,
    props.district,
    props.city,
    props.postcode,
    props.state,
  ].filter((part): part is string => Boolean(part && part.trim()));
  const deduped: string[] = [];
  for (const part of parts) {
    if (!deduped.includes(part)) {
      deduped.push(part);
    }
  }
  return deduped.join(', ') || 'Bengaluru, Karnataka, India';
}

function extractAreaName(props: PhotonProperties, fallbackPincode: string): string {
  const candidates = [props.district, props.locality, props.street, props.name].filter(
    (v): v is string => Boolean(v && v.trim() && v.trim() !== fallbackPincode),
  );
  if (candidates.length > 0) {
    return candidates[0];
  }
  return props.city || 'Bengaluru';
}

function parseCoordinatePair(query: string): {lat: number; lon: number} | null {
  const match = query.match(/(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return {lat, lon};
}

async function fetchWithTimeout(url: string, headers: Record<string, string>, timeoutMs = 8000): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {headers, signal: controller.signal});
  } finally {
    clearTimeout(timer);
  }
}

async function queryPhotonApi(query: string, limit = 5, lang = 'en', timeoutMs = 4500): Promise<PhotonCollection> {
  const cacheKey = `${query}::${limit}::${lang}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=${limit}&lang=${encodeURIComponent(lang)}`;
  const res = await fetchWithTimeout(url, PHOTON_HEADERS, timeoutMs);
  if (!res.ok) {
    throw new Error(`Photon API returned status ${res.status}`);
  }
  const data = (await res.json()) as PhotonCollection;
  searchCache.set(cacheKey, {ts: Date.now(), data});
  return data;
}

async function reversePhotonApi(lat: number, lon: number, lang = 'en'): Promise<PhotonCollection> {
  const query = `${lat.toFixed(5)}, ${lon.toFixed(5)}, Coordinates`;
  return queryPhotonApi(query, 5, lang, 15000);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function geocodeBengaluruPincode(pincode: string): Promise<GeocodedPincode | null> {
  const cached = pincodeCache.get(pincode);
  if (cached) {
    return cached;
  }

  // 1. Primary: Photon API with Bengaluru Karnataka India context
  try {
    const query = `${pincode} Bengaluru Karnataka India`;
    const data = await queryPhotonApi(query, 8, 'en', 3500);
    const inBlr = (data.features || []).filter((f) => {
      const [lon, lat] = f.geometry?.coordinates || [];
      if (!isInBengaluru(lat, lon)) return false;
      const p = f.properties || {};
      return (
        p.osm_value === 'postcode' ||
        p.postcode === pincode ||
        p.name === pincode ||
        String(p.name || '').includes(pincode)
      );
    });

    if (inBlr.length > 0) {
      const preferred =
        inBlr.find((f) => f.properties?.osm_value === 'postcode' && f.properties?.name === pincode) ||
        inBlr.find((f) => f.properties?.postcode === pincode) ||
        inBlr[0];

      const [lon, lat] = preferred.geometry.coordinates;
      const resolved: GeocodedPincode = {
        pincode,
        lat: Number(lat.toFixed(6)),
        lon: Number(lon.toFixed(6)),
        areaName: extractAreaName(preferred.properties || {}, pincode),
        displayLabel: formatPhotonLabel(preferred.properties || {}),
        source: 'photon',
      };
      pincodeCache.set(pincode, resolved);
      return resolved;
    }
  } catch {
    // Fall through to Nominatim fallback
  }

  // 2. Fallback: OpenStreetMap Nominatim strictly scoped to the postalcode inside Bengaluru bounds
  try {
    await delay(120);
    const nomUrl = `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(pincode)}&country=India&format=json&addressdetails=1&limit=5`;
    const res = await fetchWithTimeout(
      nomUrl,
      {
        'User-Agent': 'PinRouteBLR-LogisticsOptimizer/1.0',
        Accept: 'application/json',
      },
      4500,
    );
    if (res.ok) {
      const items = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
        addresstype?: string;
        type?: string;
        address?: {
          postcode?: string;
          suburb?: string;
          neighbourhood?: string;
          city_district?: string;
          road?: string;
        };
      }>;
      for (const item of items) {
        const lat = Number(item.lat);
        const lon = Number(item.lon);
        if (item.addresstype === 'city' || item.type === 'city') continue;
        if (isInBengaluru(lat, lon)) {
          const areaName =
            item.address?.suburb ||
            item.address?.neighbourhood ||
            item.address?.city_district ||
            item.display_name.split(',')[0] ||
            'Bengaluru';
          const resolved: GeocodedPincode = {
            pincode,
            lat: Number(lat.toFixed(6)),
            lon: Number(lon.toFixed(6)),
            areaName: areaName.trim() === pincode ? 'Bengaluru' : areaName.trim(),
            displayLabel: item.display_name,
            source: 'nominatim',
          };
          pincodeCache.set(pincode, resolved);
          return resolved;
        }
      }
    }
  } catch {
    // Ignore and return null
  }

  return null;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx]);
      await delay(80);
    }
  }

  const workers = Array.from({length: Math.min(limit, items.length)}, () => runWorker());
  await Promise.all(workers);
  return results;
}

async function fetchOsrmMatrix(
  points: Array<{lat: number; lon: number}>,
): Promise<{distances: Array<Array<number | null>>; durations: Array<Array<number | null>>} | null> {
  if (points.length === 0) {
    return {distances: [], durations: []};
  }

  const coordinates = points.map((point) => `${point.lon},${point.lat}`).join(';');
  const indices = points.map((_, index) => index);
  const distances = points.map(() => new Array<number | null>(points.length).fill(null));
  const durations = points.map(() => new Array<number | null>(points.length).fill(null));
  const CHUNK_SIZE = 45;

  for (let start = 0; start < points.length; start += CHUNK_SIZE) {
    const destinationIndices = indices.slice(start, start + CHUNK_SIZE);
    const url =
      `https://router.project-osrm.org/table/v1/driving/${coordinates}` +
      `?sources=${indices.join(';')}&destinations=${destinationIndices.join(';')}&annotations=distance,duration`;
    try {
      const res = await fetchWithTimeout(url, {Accept: 'application/json'}, 10000);
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as {
        code?: string;
        distances?: Array<Array<number | null>>;
        durations?: Array<Array<number | null>>;
      };
      if (
        data.code !== 'Ok' ||
        data.distances?.length !== points.length ||
        data.durations?.length !== points.length
      ) {
        return null;
      }
      for (let sourceIndex = 0; sourceIndex < points.length; sourceIndex += 1) {
        const distanceRow = data.distances[sourceIndex];
        const durationRow = data.durations[sourceIndex];
        if (distanceRow.length !== destinationIndices.length || durationRow.length !== destinationIndices.length) {
          return null;
        }
        destinationIndices.forEach((destinationIndex, chunkIndex) => {
          distances[sourceIndex][destinationIndex] = distanceRow[chunkIndex];
          durations[sourceIndex][destinationIndex] = durationRow[chunkIndex];
        });
      }
    } catch {
      return null;
    }
  }

  return {distances, durations};
}

async function fetchOsrmRouteGeometry(
  from: {lat: number; lon: number},
  to: {lat: number; lon: number},
): Promise<{
  coordinates: Array<[number, number]>;
  distanceKm: number;
  durationMin: number;
} | null> {
  const url = `https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`;
  try {
    const res = await fetchWithTimeout(url, {Accept: 'application/json'}, 10000);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry?: {type: string; coordinates: Array<[number, number]>};
      }>;
    };
    const route = data.routes?.[0];
    if (data.code !== 'Ok' || !route?.geometry?.coordinates) return null;
    return {
      // Convert GeoJSON [lon, lat] to Leaflet [lat, lon]
      coordinates: route.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
      distanceKm: Number((route.distance / 1000).toFixed(2)),
      durationMin: Number((route.duration / 60).toFixed(1)),
    };
  } catch {
    return null;
  }
}

function createApiApp() {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  // Photon search proxy (uses the exact Photon API + headers, with coordinate reverse fallback)
  app.get('/api/photon/search', async (req: Request, res: Response) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = Math.min(Math.max(Number(req.query.limit) || 5, 1), 15);
    const lang = typeof req.query.lang === 'string' ? req.query.lang : 'en';

    if (!rawQ) {
      res.status(400).json({error: 'Missing search query parameter q'});
      return;
    }

    try {
      const photonRes = await queryPhotonApi(rawQ, limit, lang);
      if (photonRes.features && photonRes.features.length > 0) {
        res.json(photonRes);
        return;
      }

      // If user entered coordinates (e.g. "12.96100, 77.63870, Coordinates"), resolve via Photon reverse
      const coords = parseCoordinatePair(rawQ);
      if (coords) {
        const rev = await reversePhotonApi(coords.lat, coords.lon, lang);
        if (rev.features && rev.features.length > 0) {
          res.json(rev);
          return;
        }
        res.json({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {
                name: `${coords.lat.toFixed(5)}, ${coords.lon.toFixed(5)}`,
                city: 'Bengaluru',
                state: 'Karnataka',
                country: 'India',
              },
              geometry: {type: 'Point', coordinates: [coords.lon, coords.lat]},
            },
          ],
        });
        return;
      }

      res.json(photonRes);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to query Photon API';
      res.status(502).json({error: message});
    }
  });

  // Photon coordinate search proxy for GPS / Coordinates
  app.get('/api/photon/reverse', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const lang = typeof req.query.lang === 'string' ? req.query.lang : 'en';

    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      res.status(400).json({error: 'Invalid lat/lon coordinates'});
      return;
    }

    try {
      // Also run Photon API query pattern as requested
      const rev = await reversePhotonApi(lat, lon, lang);
      const first = rev.features?.[0];
      const props = first?.properties || {};
      res.json({
        lat,
        lon,
        postcode: props.postcode || null,
        areaName: extractAreaName(props, props.postcode || ''),
        label: formatPhotonLabel(props),
        inBengaluru: isInBengaluru(lat, lon),
        raw: rev,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to reverse geocode coordinates';
      res.status(502).json({error: message});
    }
  });

  // Optimize Bengaluru pincodes from WhatsApp stock alert
  app.post('/api/optimize-pincodes', async (req: Request, res: Response) => {
    const body = req.body as {
      origin?: {lat?: number; lon?: number; label?: string};
      pincodes?: string[];
      returnToOrigin?: boolean;
    };

    const lat = Number(body?.origin?.lat);
    const lon = Number(body?.origin?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      res.status(400).json({error: 'Valid origin coordinates (lat, lon) are required'});
      return;
    }

    const rawPincodes = Array.isArray(body?.pincodes) ? body.pincodes : [];
    const blrPincodes = Array.from(
      new Set(
        rawPincodes
          .map((p) => String(p).trim())
          .filter((p) => /^560\d{3}$/.test(p)),
      ),
    );

    if (blrPincodes.length === 0) {
      res.status(400).json({error: 'No valid Bengaluru (560xxx) pincodes provided'});
      return;
    }

    try {
      const geocodedList = await mapWithConcurrency(blrPincodes, 2, async (pin) => ({
        pin,
        geo: await geocodeBengaluruPincode(pin),
      }));

      const resolved: GeocodedPincode[] = [];
      const unresolvedPincodes: string[] = [];

      for (const item of geocodedList) {
        if (item.geo) {
          resolved.push(item.geo);
        } else {
          unresolvedPincodes.push(item.pin);
        }
      }

      if (resolved.length === 0) {
        res.status(502).json({
          error: 'Could not resolve coordinates for any Bengaluru pincode via Photon/Nominatim',
          unresolvedPincodes,
        });
        return;
      }

      const points = [{lat, lon}, ...resolved.map(({lat, lon}) => ({lat, lon}))];
      const matrix = await fetchOsrmMatrix(points);
      const originLabel = body?.origin?.label || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
      const returnToOrigin = body?.returnToOrigin === true;

      function getLegMetrics(fromIndex: number, toIndex: number) {
        const from = points[fromIndex];
        const to = points[toIndex];
        const directDistanceKm = haversineKm(from.lat, from.lon, to.lat, to.lon);
        const roadMeters = matrix?.distances[fromIndex]?.[toIndex] ?? null;
        const durationSeconds = matrix?.durations[fromIndex]?.[toIndex] ?? null;
        const roadDistanceKm =
          typeof roadMeters === 'number' && Number.isFinite(roadMeters)
            ? Number((roadMeters / 1000).toFixed(2))
            : null;
        const durationMin =
          typeof durationSeconds === 'number' && Number.isFinite(durationSeconds)
            ? Number((durationSeconds / 60).toFixed(1))
            : null;

        return {
          roadDistanceKm,
          durationMin,
          directDistanceKm,
          effectiveDistanceKm: roadDistanceKm ?? directDistanceKm,
        };
      }

      const combined: Omit<PincodeRouteResult, 'rank'>[] = resolved.map((geo, idx) => {
        const leg = getLegMetrics(0, idx + 1);

        return {
          ...geo,
          haversineKm: leg.directDistanceKm,
          roadDistanceKm: leg.roadDistanceKm,
          durationMin: leg.durationMin,
          effectiveDistanceKm: leg.effectiveDistanceKm,
        };
      });

      combined.sort((a, b) => a.effectiveDistanceKm - b.effectiveDistanceKm);

      const ranked: PincodeRouteResult[] = combined.map((item, idx) => ({
        ...item,
        rank: idx + 1,
      }));

      const nearest = ranked[0];
      const shortestRouteGeometry = await fetchOsrmRouteGeometry({lat, lon}, nearest);
      const remaining = new Set(resolved.map((_, index) => index + 1));
      const route: DeliveryRouteLeg[] = [];
      let currentIndex = 0;
      let cumulativeDistanceKm = 0;
      let cumulativeDurationMin = 0;
      let hasCompleteDuration = true;

      while (remaining.size > 0) {
        let nextIndex = -1;
        let shortestDistanceKm = Number.POSITIVE_INFINITY;
        for (const candidateIndex of remaining) {
          const distanceKm = getLegMetrics(currentIndex, candidateIndex).effectiveDistanceKm;
          if (distanceKm < shortestDistanceKm) {
            shortestDistanceKm = distanceKm;
            nextIndex = candidateIndex;
          }
        }

        const next = resolved[nextIndex - 1];
        const leg = getLegMetrics(currentIndex, nextIndex);
        cumulativeDistanceKm = Number((cumulativeDistanceKm + leg.effectiveDistanceKm).toFixed(2));
        if (leg.durationMin === null) {
          hasCompleteDuration = false;
        } else {
          cumulativeDurationMin += leg.durationMin;
        }
        route.push({
          order: route.length + 1,
          fromPincode: currentIndex === 0 ? null : resolved[currentIndex - 1].pincode,
          fromLabel: currentIndex === 0 ? originLabel : resolved[currentIndex - 1].displayLabel,
          toPincode: next.pincode,
          toAreaName: next.areaName,
          toLabel: next.displayLabel,
          toLat: next.lat,
          toLon: next.lon,
          ...leg,
          isReturnToOrigin: false,
        });
        remaining.delete(nextIndex);
        currentIndex = nextIndex;
      }

      if (returnToOrigin) {
        const lastStop = resolved[currentIndex - 1];
        const leg = getLegMetrics(currentIndex, 0);
        cumulativeDistanceKm = Number((cumulativeDistanceKm + leg.effectiveDistanceKm).toFixed(2));
        if (leg.durationMin === null) {
          hasCompleteDuration = false;
        } else {
          cumulativeDurationMin += leg.durationMin;
        }
        route.push({
          order: route.length + 1,
          fromPincode: lastStop.pincode,
          fromLabel: lastStop.displayLabel,
          toPincode: null,
          toAreaName: 'Starting origin',
          toLabel: originLabel,
          toLat: lat,
          toLon: lon,
          ...leg,
          isReturnToOrigin: true,
        });
      }

      res.json({
        origin: {
          lat,
          lon,
          label: originLabel,
        },
        nearest,
        results: ranked,
        route,
        totalDistanceKm: cumulativeDistanceKm,
        totalDurationMin: hasCompleteDuration ? Number(cumulativeDurationMin.toFixed(1)) : null,
        returnToOrigin,
        unresolvedPincodes,
        shortestRouteGeometry,
        routingProvider: matrix ? 'OSRM Road Network + Haversine fallback' : 'Haversine Geodesic',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Route optimization failed';
      res.status(500).json({error: message});
    }
  });

  // On-demand road route polyline between origin and any chosen pincode
  app.get('/api/route', async (req: Request, res: Response) => {
    const fromLat = Number(req.query.fromLat);
    const fromLon = Number(req.query.fromLon);
    const toLat = Number(req.query.toLat);
    const toLon = Number(req.query.toLon);

    if (
      !Number.isFinite(fromLat) ||
      !Number.isFinite(fromLon) ||
      !Number.isFinite(toLat) ||
      !Number.isFinite(toLon)
    ) {
      res.status(400).json({error: 'Invalid route coordinates'});
      return;
    }

    const geometry = await fetchOsrmRouteGeometry({lat: fromLat, lon: fromLon}, {lat: toLat, lon: toLon});
    if (!geometry) {
      res.json({
        coordinates: [
          [fromLat, fromLon],
          [toLat, toLon],
        ],
        distanceKm: haversineKm(fromLat, fromLon, toLat, toLon),
        durationMin: null,
        fallback: true,
      });
      return;
    }

    res.json({...geometry, fallback: false});
  });

  return app;
}

export const app = createApiApp();
