import type {ParsedRegionSummary, ParsedStockAlert} from '../types';

export const SAMPLE_WHATSAPP_MESSAGE = ``;

export function parseWhatsAppStockAlert(rawText: string): ParsedStockAlert {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let productTitle: string | null = null;
  let priceLine: string | null = null;
  let productUrl: string | null = null;

  const bengaluruSet = new Set<string>();
  const excludedRegions: ParsedRegionSummary[] = [];
  let hasExplicitRegionLines = false;

  for (const line of lines) {
    if (!productTitle && (line.startsWith('🛒') || /Nothing|iPhone|Samsung|OnePlus|Pixel/i.test(line)) && !line.includes('→')) {
      productTitle = line.replace(/^🛒\s*/, '').trim();
      continue;
    }

    if (!priceLine && (line.startsWith('💵') || /^Price:/i.test(line))) {
      priceLine = line.replace(/^💵\s*Price:\s*/i, '').replace(/^Price:\s*/i, '').trim();
      continue;
    }

    if (!productUrl && (line.startsWith('📦') || line.includes('http://') || line.includes('https://'))) {
      const urlMatch = line.match(/https?:\/\/\S+/);
      if (urlMatch) {
        productUrl = urlMatch[0];
      }
      continue;
    }

    // Match structured region lines using Bengaluru, Bangalore, or BLR as the city name.
    const regionMatch = line.match(/^[*\-•]?\s*([A-Za-z][A-Za-z\s.]+?)\s*(?:→|->|:)\s*(.+)$/);
    if (regionMatch) {
      hasExplicitRegionLines = true;
      const city = regionMatch[1].trim();
      const pincodes = regionMatch[2].match(/\b\d{6}\b/g) || [];
      const uniquePins = Array.from(new Set(pincodes));

      if (/^b[ae]ngal[uo]r[eu]?$/i.test(city) || /^blr$/i.test(city)) {
        for (const pin of uniquePins) {
          if (/^560\d{3}$/.test(pin)) {
            bengaluruSet.add(pin);
          }
        }
      } else if (uniquePins.length > 0) {
        excludedRegions.push({
          city,
          count: uniquePins.length,
          pincodes: uniquePins,
        });
      }
    }
  }

  // Fallback: if user pasted raw pincodes without "* Bengaluru →", extract all 560xxx pincodes
  if (!hasExplicitRegionLines || bengaluruSet.size === 0) {
    const raw560Matches = rawText.match(/\b560\d{3}\b/g) || [];
    for (const pin of raw560Matches) {
      bengaluruSet.add(pin);
    }
  }

  const excludedCount = excludedRegions.reduce((acc, r) => acc + r.count, 0);

  return {
    productTitle,
    priceLine,
    productUrl,
    bengaluruPincodes: Array.from(bengaluruSet),
    excludedRegions,
    excludedCount,
  };
}
