import {useMemo, useState} from 'react';
import {ArrowUpDown, Download, Route, Search} from 'lucide-react';
import type {PincodeRouteResult} from '../types';

interface DistanceTableProps {
  results: PincodeRouteResult[];
  selectedPincode: string | null;
  onSelectPincode: (pincode: string) => void;
  isLoading: boolean;
}

export function DistanceTable({results, selectedPincode, onSelectPincode, isLoading}: DistanceTableProps) {
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<'road' | 'direct'>('road');

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? results.filter(
          (r) =>
            r.pincode.includes(q) ||
            r.areaName.toLowerCase().includes(q) ||
            r.displayLabel.toLowerCase().includes(q),
        )
      : [...results];

    list.sort((a, b) => {
      if (sortMode === 'direct') {
        return a.haversineKm - b.haversineKm;
      }
      return a.effectiveDistanceKm - b.effectiveDistanceKm;
    });

    return list;
  }, [results, search, sortMode]);

  function handleExportCsv() {
    if (results.length === 0) return;
    const headers = [
      'Rank',
      'Pincode',
      'Area',
      'Latitude',
      'Longitude',
      'Road_Distance_km',
      'Drive_ETA_min',
      'Direct_Haversine_km',
      'Source',
    ];
    const rows = results.map((r) => [
      r.rank,
      r.pincode,
      `"${r.areaName.replace(/"/g, '""')}"`,
      r.lat,
      r.lon,
      r.roadDistanceKm ?? '',
      r.durationMin ?? '',
      r.haversineKm,
      r.source,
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
          <h3 className="text-sm font-semibold text-slate-900">Bengaluru Pincode Distance Matrix</h3>
          <p className="text-xs text-slate-500">
            All posted Bengaluru pincodes ranked by shortest distance from origin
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
            onClick={() => setSortMode((prev) => (prev === 'road' ? 'direct' : 'road'))}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <span>Sort: {sortMode === 'road' ? 'Road Distance' : 'Direct Distance'}</span>
          </button>

          {results.length > 0 && (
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
      ) : results.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-slate-500">
          Run route optimization to rank all Bengaluru pincodes by shortest road and direct distance.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-4">Rank</th>
                <th className="py-2.5 px-3">Pincode</th>
                <th className="py-2.5 px-3">Bengaluru Locality</th>
                <th className="py-2.5 px-3">Coordinates</th>
                <th className="py-2.5 px-3 text-right">Road Distance</th>
                <th className="py-2.5 px-3 text-right">Drive ETA</th>
                <th className="py-2.5 px-3 text-right">Direct (km)</th>
                <th className="py-2.5 px-4 text-right">Route</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredAndSorted.map((row) => {
                const isWinner = row.rank === 1;
                const isSelected = row.pincode === selectedPincode;
                return (
                  <tr
                    key={row.pincode}
                    onClick={() => onSelectPincode(row.pincode)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70'
                        : isWinner
                          ? 'bg-emerald-50/40 hover:bg-emerald-50/70'
                          : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-mono tabular-nums font-semibold text-slate-700">
                      #{row.rank}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-slate-900">
                      {row.pincode}
                      {isWinner && (
                        <span className="ml-2 text-[11px] font-sans font-semibold text-emerald-700">
                          Nearest
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 max-w-[220px] truncate" title={row.displayLabel}>
                      {row.areaName}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                      {row.lat.toFixed(4)}, {row.lon.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {row.roadDistanceKm !== null ? `${row.roadDistanceKm.toFixed(2)} km` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {row.durationMin !== null ? `${row.durationMin.toFixed(0)} min` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                      {row.haversineKm.toFixed(2)} km
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectPincode(row.pincode);
                        }}
                        className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                          isSelected ? 'text-blue-700' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Route className="w-3.5 h-3.5" />
                        <span>{isSelected ? 'Active' : 'Inspect'}</span>
                      </button>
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
