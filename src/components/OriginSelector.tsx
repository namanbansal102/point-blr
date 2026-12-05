import {useState} from 'react';
import {Compass, Loader2, MapPin, Navigation, Search} from 'lucide-react';
import type {OriginLocation, PhotonFeature} from '../types';

interface OriginSelectorProps {
  origin: OriginLocation | null;
  onSelectOrigin: (origin: OriginLocation) => void;
}

function formatFeatureLabel(feature: PhotonFeature): string {
  const p = feature.properties;
  const parts = [p.name, p.street, p.locality, p.district, p.city, p.postcode, p.state].filter(
    (v): v is string => Boolean(v && v.trim()),
  );
  const unique: string[] = [];
  for (const part of parts) {
    if (!unique.includes(part)) unique.push(part);
  }
  return unique.join(', ') || 'Bengaluru, Karnataka, India';
}

function isRawCoordinateInput(val: string): boolean {
  return /^\s*-?\d{1,2}(?:\.\d+)?\s*[,\s]\s*-?\d{1,3}(?:\.\d+)?(?:\s*,\s*Coordinates)?\s*$/i.test(val);
}

export function OriginSelector({origin, onSelectOrigin}: OriginSelectorProps) {
  const [mode, setMode] = useState<'gps' | 'manual'>('manual');
  const [manualInput, setManualInput] = useState('12.96100, 77.63870');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<PhotonFeature[]>([]);
  const [lastQuery, setLastQuery] = useState<string | null>(null);

  const trimmedInput = manualInput.trim();
  const constructedQuery = trimmedInput
    ? isRawCoordinateInput(trimmedInput)
      ? `${trimmedInput.replace(/,\s*Coordinates$/i, '')}, Coordinates`
      : `${trimmedInput}, Bengaluru Karnataka India`
    : 'Bengaluru Karnataka India';

  async function resolveCoordinates(lat: number, lon: number, originMode: 'gps' | 'manual', queryUsed?: string) {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/photon/reverse?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}&lang=en`,
      );
      const data = (await res.json()) as {
        lat: number;
        lon: number;
        postcode: string | null;
        areaName: string;
        label: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to resolve coordinates via Photon');
      }
      onSelectOrigin({
        lat: Number(lat.toFixed(6)),
        lon: Number(lon.toFixed(6)),
        label: data.label,
        areaName: data.areaName,
        postcode: data.postcode,
        mode: originMode,
        queryUsed,
      });
    } catch (err) {
      const coordinates = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
      onSelectOrigin({
        lat: Number(lat.toFixed(6)),
        lon: Number(lon.toFixed(6)),
        label: `Coordinates: ${coordinates}`,
        areaName: originMode === 'gps' ? 'GPS coordinates' : 'Coordinates',
        postcode: null,
        mode: originMode,
        queryUsed,
      });
      const reason = err instanceof Error ? err.message : 'Unable to resolve coordinates';
      setError(`Coordinates found, but place-name lookup failed (${reason}). Using coordinates as the origin.`);
    } finally {
      setIsLoading(false);
    }
  }

  function handleDetectGps() {
    if (!window.isSecureContext) {
      setError('GPS location requires a secure connection (HTTPS) or localhost. Switch to Manual Entry if needed.');
      return;
    }
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser. Switch to Manual Location.');
      return;
    }
    setIsLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void resolveCoordinates(pos.coords.latitude, pos.coords.longitude, 'gps', 'Browser Geolocation');
      },
      (geoErr) => {
        setIsLoading(false);
        setError(
          geoErr.code === 1
            ? 'Location permission denied. Use Manual Location or the sample Bengaluru coordinate below.'
            : geoErr.code === 3
              ? 'The GPS request timed out. Check that location services are enabled and try again, or use Manual Entry.'
            : 'Unable to acquire GPS fix. Please enter your Bengaluru location manually.',
        );
      },
      {enableHighAccuracy: false, timeout: 20000, maximumAge: 60000},
    );
  }

  async function handleManualSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmedInput) {
      setError('Enter a Bengaluru area, landmark, pincode, or coordinate pair.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setCandidates([]);
    setLastQuery(constructedQuery);

    try {
      const res = await fetch(
        `/api/photon/search?q=${encodeURIComponent(constructedQuery)}&limit=5&lang=en`,
      );
      const data = (await res.json()) as {features?: PhotonFeature[]; error?: string};
      if (!res.ok) {
        throw new Error(data.error || 'Photon lookup failed');
      }

      const features = data.features || [];
      if (features.length === 0) {
        setError(`No coordinates found for "${constructedQuery}". Try a nearby Bengaluru landmark or pincode.`);
        return;
      }

      if (features.length === 1) {
        const f = features[0];
        const [lon, lat] = f.geometry.coordinates;
        onSelectOrigin({
          lat: Number(lat.toFixed(6)),
          lon: Number(lon.toFixed(6)),
          label: formatFeatureLabel(f),
          areaName: f.properties.district || f.properties.locality || f.properties.name,
          postcode: f.properties.postcode || null,
          mode: 'manual',
          queryUsed: constructedQuery,
        });
      } else {
        setCandidates(features);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch location from Photon');
    } finally {
      setIsLoading(false);
    }
  }

  function handlePickCandidate(feature: PhotonFeature) {
    const [lon, lat] = feature.geometry.coordinates;
    onSelectOrigin({
      lat: Number(lat.toFixed(6)),
      lon: Number(lon.toFixed(6)),
      label: formatFeatureLabel(feature),
      areaName: feature.properties.district || feature.properties.locality || feature.properties.name,
      postcode: feature.properties.postcode || null,
      mode: 'manual',
      queryUsed: lastQuery || constructedQuery,
    });
    setCandidates([]);
  }

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">1. Dispatch Origin</h2>
        <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => {
              setMode('gps');
              setError(null);
            }}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'gps'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Current GPS
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('manual');
              setError(null);
            }}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'manual'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Manual Entry
          </button>
        </div>
      </div>

      {mode === 'gps' ? (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleDetectGps}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Navigation className="w-4 h-4" />}
            <span>{isLoading ? 'Resolving GPS...' : 'Fetch My Current Location'}</span>
          </button>
          <button
            type="button"
            onClick={() => void resolveCoordinates(12.961, 77.6387, 'gps', '12.96100, 77.63870, Coordinates')}
            className="text-xs text-blue-600 hover:text-blue-700 hover:underline font-medium"
          >
            Use Domlur test coordinates (12.96100, 77.63870)
          </button>
        </div>
      ) : (
        <form onSubmit={handleManualSearch} className="space-y-2.5">
          <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="e.g. Indiranagar, Koramangala, 560038..."
                aria-label="Manual Bengaluru location"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              <span>Locate</span>
            </button>
          </div>
          <p className="text-xs text-slate-500 truncate" title={constructedQuery}>
            Photon query: <span className="font-mono text-slate-700">{constructedQuery}</span>
          </p>
        </form>
      )}

      {error && (
        <div className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">{error}</div>
      )}

      {candidates.length > 0 && (
        <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white overflow-hidden">
          <div className="px-3 py-1.5 bg-slate-50 text-xs font-medium text-slate-600">
            Select matching Photon coordinate
          </div>
          {candidates.map((feat, idx) => {
            const [lon, lat] = feat.geometry.coordinates;
            return (
              <button
                key={`${lat}-${lon}-${idx}`}
                type="button"
                onClick={() => handlePickCandidate(feat)}
                className="w-full text-left px-3 py-2 hover:bg-blue-50/60 transition-colors flex items-start justify-between gap-2"
              >
                <span className="text-xs text-slate-800 leading-snug">{formatFeatureLabel(feat)}</span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                  {lat.toFixed(4)}, {lon.toFixed(4)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {origin && (
        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/80 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
              <Compass className="w-3.5 h-3.5 text-blue-600" />
              Active Origin
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              {origin.lat.toFixed(5)}, {origin.lon.toFixed(5)}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{origin.label}</p>
        </div>
      )}
    </section>
  );
}
