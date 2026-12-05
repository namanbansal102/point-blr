import {useMemo, useState} from 'react';
import {ArrowUpDown, Download, Route, Search} from 'lucide-react';
import type {DeliveryRouteLeg} from '../types';

interface DistanceTableProps {
  route: DeliveryRouteLeg[];
  selectedPincode: string | null;
  onSelectPincode: (pincode: string) => void;
  isLoading: boolean;
}

export function DistanceTable({route, selectedPincode, onSelectPincode, isLoading}: DistanceTableProps) {
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<'route' | 'leg' | 'direct'>('route');

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? route.filter(
          (r) =>
            (r.toPincode || '').includes(q) ||
            r.toAreaName.toLowerCase().includes(q) ||
            r.toLabel.toLowerCase().includes(q) ||
            r.fromLabel.toLowerCase().includes(q),
        )
      : [...route];

    list.sort((a, b) => {
      if (sortMode === 'route') {
        return a.order - b.order;
      }
      if (sortMode === 'direct') {
        return a.directDistanceKm - b.directDistanceKm;
      }
      return a.effectiveDistanceKm - b.effectiveDistanceKm;
    });

    return list;
  }, [route, search, sortMode]);

  function handleExportCsv() {
    if (route.length === 0) return;
    const headers = [
      'Stop',
      'From_Pincode',
      'From_Location',
      'Destination_Pincode',
      'Destination_Area',
      'Destination',
      'Latitude',
      'Longitude',
      'Leg_Road_Distance_km',
      'Drive_ETA_min',
      'Leg_Direct_Distance_km',
      'Return_To_Origin',
    ];
    const rows = route.map((r) => [
      r.order,
      r.fromPincode || '',
      `"${r.fromLabel.replace(/"/g, '""')}"`,
      r.toPincode || '',
      `"${r.toAreaName.replace(/"/g, '""')}"`,
      `"${r.toLabel.replace(/"/g, '""')}"`,
      r.toLat,
      r.toLon,
      r.roadDistanceKm ?? '',
      r.durationMin ?? '',
      r.directDistanceKm,
      r.isReturnToOrigin,
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bengaluru-pincode-distances.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div id="pincode-matrix" className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Recommended Delivery Route</h3>
          <p className="text-xs text-slate-500">
            Nearest-next stop order, visiting each resolved pincode once and returning to the origin
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter pincode or area..."
              aria-label="Filter pincodes"
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 w-48"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              setSortMode((prev) => (prev === 'route' ? 'leg' : prev === 'leg' ? 'direct' : 'route'))
            }
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <span>
              Order: {sortMode === 'route' ? 'Delivery Route' : sortMode === 'leg' ? 'Leg Distance' : 'Direct Distance'}
            </span>
          </button>

          {route.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="divide-y divide-slate-100">
          {Array.from({length: 6}).map((_, i) => (
            <div key={i} className="px-4 py-3 flex items-center justify-between gap-4 animate-pulse">
              <div className="h-4 w-8 bg-slate-100 rounded" />
              <div className="h-4 w-16 bg-slate-100 rounded" />
              <div className="h-4 w-44 bg-slate-100 rounded flex-1" />
              <div className="h-4 w-24 bg-slate-100 rounded" />
              <div className="h-4 w-20 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : route.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-slate-500">
          Run route optimization to create a multi-stop delivery route.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-4">Stop</th>
                <th className="py-2.5 px-3">From</th>
                <th className="py-2.5 px-3">Destination</th>
                <th className="py-2.5 px-3 text-right">Leg Distance</th>
                <th className="py-2.5 px-3 text-right">Drive ETA</th>
                <th className="py-2.5 px-3 text-right">Direct (km)</th>
                <th className="py-2.5 px-4 text-right">Stop</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredAndSorted.map((row) => {
                const destinationPincode = row.toPincode;
                const isSelected = destinationPincode !== null && destinationPincode === selectedPincode;
                return (
                  <tr
                    key={`${row.order}-${row.toPincode || 'origin'}`}
                    onClick={() => {
                      if (destinationPincode) onSelectPincode(destinationPincode);
                    }}
                    className={`${destinationPincode ? 'cursor-pointer' : ''} transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70'
                        : row.isReturnToOrigin
                          ? 'bg-slate-50 text-slate-600'
                          : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-mono tabular-nums font-semibold text-slate-700">
                      {row.isReturnToOrigin ? 'Return' : `#${row.order}`}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 max-w-[220px] truncate" title={row.fromLabel}>
                      {row.fromPincode ? `${row.fromPincode} · ` : 'Starting point · '}
                      {row.fromLabel}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 max-w-[320px]" title={row.toLabel}>
                      <div className="font-semibold">
                        {row.toPincode ? `${row.toPincode} · ` : ''}
                        {row.toAreaName}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">{row.toLabel}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {row.roadDistanceKm !== null
                        ? `${row.roadDistanceKm.toFixed(2)} km road`
                        : `${row.directDistanceKm.toFixed(2)} km direct`}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {row.durationMin !== null ? `${row.durationMin.toFixed(0)} min` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                      {row.directDistanceKm.toFixed(2)} km
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {destinationPincode ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectPincode(destinationPincode);
                          }}
                          className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                            isSelected ? 'text-blue-700' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Route className="w-3.5 h-3.5" />
                          <span>{isSelected ? 'Active' : 'Inspect'}</span>
                        </button>
                      ) : (
                        <span className="text-slate-500">Finish</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
