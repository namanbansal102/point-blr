import {useState} from 'react';
import {ClipboardPaste, Plus, RotateCcw, X} from 'lucide-react';
import type {ParsedStockAlert} from '../types';
import {SAMPLE_WHATSAPP_MESSAGE} from '../utils/whatsappParser';

interface WhatsAppInputProps {
  rawMessage: string;
  onChangeRawMessage: (text: string) => void;
  parsed: ParsedStockAlert;
  customPincodes: string[];
  removedPincodes: Set<string>;
  onAddCustomPincode: (pin: string) => void;
  onToggleRemovePincode: (pin: string) => void;
  activePincodes: string[];
}

export function WhatsAppInput({
  rawMessage,
  onChangeRawMessage,
  parsed,
  customPincodes,
  removedPincodes,
  onAddCustomPincode,
  onToggleRemovePincode,
  activePincodes,
}: WhatsAppInputProps) {
  const [newPin, setNewPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  function handleAddPin(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = newPin.trim();
    if (!/^560\d{3}$/.test(cleaned)) {
      setPinError('Enter a valid 6-digit Bengaluru pincode (560xxx).');
      return;
    }
    setPinError(null);
    onAddCustomPincode(cleaned);
    setNewPin('');
  }

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">2. Destination Stock Alert</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeRawMessage(SAMPLE_WHATSAPP_MESSAGE)}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>Load Sample Alert</span>
          </button>
          {rawMessage && (
            <button
              type="button"
              onClick={() => onChangeRawMessage('')}
              className="text-xs font-medium text-slate-500 hover:text-slate-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              title="Clear message"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      <textarea
        value={rawMessage}
        onChange={(e) => onChangeRawMessage(e.target.value)}
        rows={6}
        placeholder="Paste WhatsApp alert (e.g. * Bengaluru/Bangalore → 560024, 560028, ...)"
        aria-label="WhatsApp stock alert message"
        className="w-full p-3 text-xs leading-relaxed font-mono bg-white border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 resize-y"
      />
      <p className="text-xs text-slate-500">City names Bengaluru, Bangalore, and BLR are accepted.</p>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
          <span className="font-medium text-slate-900 tabular-nums">
            {activePincodes.length} Bengaluru pincodes active
          </span>
          {parsed.excludedCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-slate-500 tabular-nums">
                {parsed.excludedCount} non-Bengaluru excluded (
                {parsed.excludedRegions.map((r) => r.city).join(', ')})
              </span>
            </>
          )}
        </div>

        {(parsed.bengaluruPincodes.length > 0 || customPincodes.length > 0) && (
          <div className="max-h-28 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap gap-1.5">
            {Array.from(new Set([...parsed.bengaluruPincodes, ...customPincodes])).map((pin) => {
              const isRemoved = removedPincodes.has(pin);
              return (
                <button
                  key={pin}
                  type="button"
                  onClick={() => onToggleRemovePincode(pin)}
                  title={isRemoved ? 'Click to include pincode' : 'Click to exclude pincode'}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono tabular-nums border transition-colors ${
                    isRemoved
                      ? 'bg-slate-100 border-slate-200 text-slate-400 line-through'
                      : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300'
                  }`}
                >
                  <span>{pin}</span>
                  {!isRemoved && <X className="w-3 h-3 text-slate-400" />}
                </button>
              );
            })}
          </div>
        )}

        <form onSubmit={handleAddPin} className="flex gap-2">
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={newPin}
            onChange={(e) => {
              setNewPin(e.target.value);
              if (pinError) setPinError(null);
            }}
            placeholder="Add 560xxx pincode"
            aria-label="Add Bengaluru pincode"
            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
          <button
            type="submit"
            className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>
        {pinError && <p className="text-xs text-red-600">{pinError}</p>}
      </div>
    </section>
  );
}
