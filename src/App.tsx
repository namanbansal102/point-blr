import {useCallback, useEffect, useMemo, useState} from 'react';
import {Check, Copy, ExternalLink, Loader2, Navigation, Route} from 'lucide-react';
import {DistanceTable} from './components/DistanceTable';
import {OriginSelector} from './components/OriginSelector';
import {WhatsAppInput} from './components/WhatsAppInput';
import type {OptimizeResponse, OriginLocation} from './types';
import {parseWhatsAppStockAlert, SAMPLE_WHATSAPP_MESSAGE} from './utils/whatsappParser';

function getDirectionsUrl(optimization: OptimizeResponse): string {
  const coordinates = [
    `${optimization.origin.lat},${optimization.origin.lon}`,
    ...optimization.route.map((leg) => `${leg.toLat},${leg.toLon}`),
  ];
  return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(
    coordinates.join(';'),
  )}`;
}

const DEFAULT_ORIGIN: OriginLocation = {
  lat: 12.961,
  lon: 77.6387,
  label: 'Domlur Water Tank, 7th Cross Road, Domlur 1st Stage, Domluru, Bengaluru, 560071, Karnataka',
  areaName: 'Domluru',
  postcode: '560071',
  mode: 'manual',
  queryUsed: '12.96100, 77.63870, Coordinates',
};

export default function App() {
  const [origin, setOrigin] = useState<OriginLocation | null>(DEFAULT_ORIGIN);
  const [rawMessage, setRawMessage] = useState<string>(SAMPLE_WHATSAPP_MESSAGE);
  const [customPincodes, setCustomPincodes] = useState<string[]>([]);
  const [removedPincodes, setRemovedPincodes] = useState<Set<string>>(() => new Set());

  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizeError, setOptimizeError] = useState<string | null>(null);
  const [optimization, setOptimization] = useState<OptimizeResponse | null>(null);

  const [selectedPincode, setSelectedPincode] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const parsed = useMemo(() => parseWhatsAppStockAlert(rawMessage), [rawMessage]);

  const activePincodes = useMemo(() => {
    const merged = Array.from(new Set([...parsed.bengaluruPincodes, ...customPincodes]));
    return merged.filter((pin) => !removedPincodes.has(pin));
  }, [parsed.bengaluruPincodes, customPincodes, removedPincodes]);

  function handleChangeRawMessage(text: string) {
    setRawMessage(text);
    setRemovedPincodes(new Set());
  }

  function handleAddCustomPincode(pin: string) {
    setCustomPincodes((prev) => (prev.includes(pin) ? prev : [...prev, pin]));
    setRemovedPincodes((prev) => {
      const next = new Set(prev);
      next.delete(pin);
      return next;
    });
  }

  function handleToggleRemovePincode(pin: string) {
    setRemovedPincodes((prev) => {
      const next = new Set(prev);
      if (next.has(pin)) {
        next.delete(pin);
      } else {
        next.add(pin);
      }
      return next;
    });
  }

  const runOptimization = useCallback(
    async (targetOrigin: OriginLocation | null, pincodesToOptimize: string[]) => {
      if (!targetOrigin) {
        setOptimizeError('Set a dispatch origin (GPS or manual Bengaluru location) first.');
        return;
      }
      if (pincodesToOptimize.length === 0) {
        setOptimizeError('No Bengaluru (560xxx) pincodes found in the alert message.');
        return;
      }

      setIsOptimizing(true);
      setOptimizeError(null);

      try {
        const res = await fetch('/api/optimize-pincodes', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            origin: {
              lat: targetOrigin.lat,
              lon: targetOrigin.lon,
              label: targetOrigin.label,
            },
            pincodes: pincodesToOptimize,
            returnToOrigin: true,
          }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.toLowerCase().includes('application/json')) {
          const responseText = (await res.text()).trim().slice(0, 300);
          throw new Error(
            responseText
              ? `API request failed (${res.status}): ${responseText}`
              : `API request failed (${res.status}) with a non-JSON response.`,
          );
        }
        const data = (await res.json()) as OptimizeResponse & {error?: string};
        if (!res.ok) {
          throw new Error(data.error || 'Failed to optimize Bengaluru routes');
        }
        setOptimization(data);
        setSelectedPincode(data.nearest.pincode);
      } catch (err) {
        setOptimizeError(err instanceof Error ? err.message : 'Route optimization failed');
      } finally {
        setIsOptimizing(false);
      }
    },
    [],
  );

  // Initial optimization on first mount with default Domlur origin and sample alert
  useEffect(() => {
    void runOptimization(DEFAULT_ORIGIN, parseWhatsAppStockAlert(SAMPLE_WHATSAPP_MESSAGE).bengaluruPincodes);
  }, [runOptimization]);

  const handleSelectPincode = useCallback((pincode: string) => {
    setSelectedPincode(pincode);
  }, []);

  function handleCopyShortestSummary() {
    if (!optimization) return;
    const n = optimization.nearest;
    const routeLines = optimization.route.map((leg) => {
      const destination = leg.isReturnToOrigin
        ? 'Return to origin'
        : `${leg.toPincode} — ${leg.toAreaName}`;
      const eta = leg.durationMin === null ? '' : `, ${leg.durationMin.toFixed(0)} min`;
      return `${leg.order}. ${destination}: ${leg.effectiveDistanceKm.toFixed(2)} km${eta}`;
    });
    const text = [
      `Delivery route starts at ${n.pincode} (${n.areaName})`,
      `Total drive time: ${
        optimization.totalDurationMin === null ? 'unavailable' : `${optimization.totalDurationMin.toFixed(0)} min`
      }`,
      ...routeLines,
      parsed.productTitle ? `Item: ${parsed.productTitle}` : null,
      `Directions: ${getDirectionsUrl(optimization)}`,
    ]
      .filter(Boolean)
      .join('\n');

    void navigator.clipboard.writeText(text).then(() => {
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    });
  }

  const nearest = optimization?.nearest || null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-8 sticky top-0 z-30">
        <a href="#top" className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          PinRoute BLR
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a href="#origin-alert" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Origin &amp; Alert
          </a>
          <a href="#shortest-result" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Shortest Pincode
          </a>
          <a href="#pincode-matrix" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Distance Matrix
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void runOptimization(origin, activePincodes)}
            disabled={isOptimizing || !origin || activePincodes.length === 0}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            {isOptimizing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Route className="w-3.5 h-3.5" />}
            <span>{isOptimizing ? 'Planning route...' : 'Plan Delivery Route'}</span>
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Control Rail */}
          <aside
            id="origin-alert"
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-6"
          >
            <div className="space-y-1">
              <h1 className="text-lg font-bold text-slate-900 text-balance">
                Bengaluru Pincode Route Optimizer
              </h1>
              <p className="text-xs text-slate-500 leading-relaxed">
                Fetch coordinates via Photon API, isolate Bengaluru 560xxx pincodes from WhatsApp alerts, and plan a
                route through every delivery stop.
              </p>
            </div>

            <div className="h-px bg-slate-200" />

            <OriginSelector
              origin={origin}
              onSelectOrigin={(nextOrigin) => {
                setOrigin(nextOrigin);
                if (activePincodes.length > 0) {
                  void runOptimization(nextOrigin, activePincodes);
                }
              }}
            />

            <div className="h-px bg-slate-200" />

            <WhatsAppInput
              rawMessage={rawMessage}
              onChangeRawMessage={handleChangeRawMessage}
              parsed={parsed}
              customPincodes={customPincodes}
              removedPincodes={removedPincodes}
              onAddCustomPincode={handleAddCustomPincode}
              onToggleRemovePincode={handleToggleRemovePincode}
              activePincodes={activePincodes}
            />

            {optimizeError && (
              <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
                {optimizeError}
              </div>
            )}

            <button
              type="button"
              onClick={() => void runOptimization(origin, activePincodes)}
              disabled={isOptimizing || !origin || activePincodes.length === 0}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              {isOptimizing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Navigation className="w-4 h-4" />}
              <span>
                {isOptimizing
                  ? `Planning ${activePincodes.length} Bengaluru Stops...`
                  : `Plan Delivery Route (${activePincodes.length} Pincodes)`}
              </span>
            </button>
          </aside>

          {/* Main Right Workspace */}
          <div className="lg:col-span-8 space-y-5 min-w-0">
            {/* Hero Answer: Nearest / Shortest Distance Pincode */}
            <section id="shortest-result" className="bg-white border border-slate-200 rounded-xl p-5">
              {isOptimizing && !nearest ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-4 w-48 bg-slate-100 rounded" />
                  <div className="h-8 w-72 bg-slate-100 rounded" />
                  <div className="h-4 w-96 bg-slate-100 rounded" />
                </div>
              ) : nearest && optimization ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-emerald-700">First Delivery Stop</span>
                        <span aria-hidden="true">·</span>
                        <span>Nearest-next route</span>
                        <span aria-hidden="true">·</span>
                        <span>{optimization.returnToOrigin ? 'Returns to origin' : 'One-way route'}</span>
                      </div>

                      <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight tabular-nums">
                        {nearest.pincode} — {nearest.areaName}
                      </h2>

                      <p className="text-xs text-slate-600 truncate" title={nearest.displayLabel}>
                        {nearest.displayLabel}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyShortestSummary}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        {copiedSummary ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span>{copiedSummary ? 'Copied' : 'Copy Route'}</span>
                      </button>

                      <a
                        href={getDirectionsUrl(optimization)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <span>Directions</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  {/* Single-level hairline metric strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
                    <div>
                      <div className="text-xs text-slate-500">First Leg Distance</div>
                      <div className="mt-0.5 text-xl font-bold font-mono tabular-nums text-emerald-700">
                        {nearest.roadDistanceKm !== null
                          ? `${nearest.roadDistanceKm.toFixed(2)} km`
                          : `${nearest.haversineKm.toFixed(2)} km`}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Total Drive Time</div>
                      <div className="mt-0.5 text-xl font-bold font-mono tabular-nums text-slate-900">
                        {optimization.totalDurationMin !== null
                          ? `${optimization.totalDurationMin.toFixed(0)} min`
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Delivery Stops</div>
                      <div className="mt-1 text-sm font-semibold font-mono tabular-nums text-slate-800">
                        {optimization.route.filter((leg) => !leg.isReturnToOrigin).length} + return
                      </div>
                    </div>
                  </div>

                  {(parsed.productTitle || parsed.priceLine || optimization.unresolvedPincodes.length > 0) && (
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {parsed.productTitle && <span className="font-medium text-slate-800">{parsed.productTitle}</span>}
                        {parsed.priceLine && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{parsed.priceLine}</span>
                          </>
                        )}
                      </div>
                      {optimization.unresolvedPincodes.length > 0 && (
                        <span className="text-amber-700">
                          Unresolved pincodes: {optimization.unresolvedPincodes.join(', ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-6 text-center space-y-2">
                  <h2 className="text-base font-semibold text-slate-900">Ready to Optimize Bengaluru Routes</h2>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Select your current GPS location or enter a Bengaluru address on the left, paste your WhatsApp stock
                    alert, and plan a route through every matching pincode.
                  </p>
                </div>
              )}
            </section>

            {/* Multi-stop delivery route */}
            <DistanceTable
              route={optimization?.route || []}
              selectedPincode={selectedPincode}
              onSelectPincode={(pin) => void handleSelectPincode(pin)}
              isLoading={isOptimizing}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
