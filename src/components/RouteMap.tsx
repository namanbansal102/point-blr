import {useEffect, useRef} from 'react';
import L from 'leaflet';
import {Maximize2, Route} from 'lucide-react';
import type {OriginLocation, PincodeRouteResult, RouteGeometry} from '../types';

interface RouteMapProps {
  origin: OriginLocation | null;
  results: PincodeRouteResult[];
  selectedPincode: string | null;
  routeGeometry: RouteGeometry | null;
  isLoadingRoute: boolean;
  onSelectPincode: (pincode: string) => void;
}

export function RouteMap({
  origin,
  results,
  selectedPincode,
  routeGeometry,
  isLoadingRoute,
  onSelectPincode,
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [12.9716, 77.5946],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (!origin && results.length === 0) return;

    const selectedItem = results.find((r) => r.pincode === selectedPincode) || results[0] || null;
    const isNearestSelected = selectedItem?.rank === 1;

    // Draw route polyline first so markers render above it
    if (routeGeometry && routeGeometry.coordinates.length > 1) {
      L.polyline(routeGeometry.coordinates, {
        color: isNearestSelected ? '#059669' : '#2563EB',
        weight: 4.5,
        opacity: 0.9,
        dashArray: routeGeometry.fallback ? '6 6' : undefined,
      }).addTo(group);
    }

    // Origin marker
    if (origin) {
      const originIcon = L.divIcon({
        className: 'pinroute-origin-marker',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:#0F172A;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;">O</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([origin.lat, origin.lon], {icon: originIcon, zIndexOffset: 500});
      marker.bindPopup(
        `<div style="font-size:12px;line-height:1.4;">
          <div style="font-weight:600;color:#0F172A;">Dispatch Origin</div>
          <div style="color:#475569;margin-top:2px;">${origin.label}</div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#64748B;margin-top:4px;">${origin.lat.toFixed(5)}, ${origin.lon.toFixed(5)}</div>
        </div>`,
      );
      marker.addTo(group);
    }

    // Destination Bengaluru pincode markers
    for (const item of results) {
      const isWinner = item.rank === 1;
      const isSelected = item.pincode === selectedItem?.pincode;

      const bgColor = isWinner ? '#059669' : isSelected ? '#2563EB' : '#475569';
      const size = isWinner || isSelected ? 26 : 20;
      const fontSize = isWinner || isSelected ? 10 : 9;

      const icon = L.divIcon({
        className: 'pinroute-dest-marker',
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bgColor};border:2px solid #FFFFFF;box-shadow:0 2px 6px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-family:'JetBrains Mono',monospace;font-size:${fontSize}px;font-weight:600;">${item.rank}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([item.lat, item.lon], {
        icon,
        zIndexOffset: isWinner ? 450 : isSelected ? 400 : 100,
      });

      const distLabel =
        item.roadDistanceKm !== null ? `${item.roadDistanceKm.toFixed(2)} km road` : `${item.haversineKm.toFixed(2)} km direct`;

      marker.bindTooltip(`${item.pincode} · ${item.areaName} (${distLabel})`, {
        direction: 'top',
        offset: [0, -10],
      });

      marker.bindPopup(
        `<div style="font-size:12px;line-height:1.4;">
          <div style="font-weight:600;color:#0F172A;">#${item.rank} · ${item.pincode} (${item.areaName})</div>
          <div style="color:#475569;margin-top:2px;">${distLabel}${item.durationMin ? ` · ${item.durationMin} min` : ''}</div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#64748B;margin-top:4px;">${item.lat.toFixed(5)}, ${item.lon.toFixed(5)}</div>
        </div>`,
      );

      marker.on('click', () => {
        onSelectPincode(item.pincode);
      });

      marker.addTo(group);
    }

    // Fit bounds to active route if available, otherwise all points
    if (origin && selectedItem) {
      const bounds = L.latLngBounds([
        [origin.lat, origin.lon],
        [selectedItem.lat, selectedItem.lon],
      ]);
      if (routeGeometry && routeGeometry.coordinates.length > 1) {
        for (const pt of routeGeometry.coordinates) {
          bounds.extend(pt);
        }
      }
      map.fitBounds(bounds, {padding: [48, 48], maxZoom: 15});
    } else if (origin) {
      map.setView([origin.lat, origin.lon], 13);
    }
  }, [origin, results, selectedPincode, routeGeometry, onSelectPincode]);

  function handleFitAll() {
    const map = mapRef.current;
    if (!map || (!origin && results.length === 0)) return;
    const bounds = L.latLngBounds([]);
    if (origin) bounds.extend([origin.lat, origin.lon]);
    for (const r of results) {
      bounds.extend([r.lat, r.lon]);
    }
    if (bounds.isValid()) {
      map.fitBounds(bounds, {padding: [36, 36]});
    }
  }

  function handleFocusShortest() {
    const map = mapRef.current;
    const nearest = results[0];
    if (!map || !origin || !nearest) return;
    onSelectPincode(nearest.pincode);
    const bounds = L.latLngBounds([
      [origin.lat, origin.lon],
      [nearest.lat, nearest.lon],
    ]);
    if (routeGeometry && selectedPincode === nearest.pincode) {
      for (const pt of routeGeometry.coordinates) {
        bounds.extend(pt);
      }
    }
    map.fitBounds(bounds, {padding: [48, 48], maxZoom: 15});
  }

  const activeTarget = results.find((r) => r.pincode === selectedPincode) || results[0];

  return (
    <div id="route-map" className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div ref={containerRef} className="w-full h-[360px] bg-slate-100" />
    </div>
  );
}
