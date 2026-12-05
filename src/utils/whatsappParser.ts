import type {ParsedRegionSummary, ParsedStockAlert} from '../types';

export const SAMPLE_WHATSAPP_MESSAGE = `✅ Available Locations
🛒 Nothing 4A | 8GB | 256GB | Blue (1 pc)
💵 Price: ₹34,789 (MRP ₹62,999)
📦 URL: https://www.zepto.com/pn/nothing-4a-8gb-256gb-blue/pvid/03770cef-e694-48c3-aea7-8f15a72031b6?marketplaceType=SUPERSAVER

* Bengaluru → 560024, 560028, 560029, 560032, 560034, 560035, 560037, 560038, 560043, 560049, 560051, 560060, 560061, 560062, 560064, 560066, 560067, 560068, 560070, 560075, 560076, 560078, 560087, 560094, 560098, 560099, 560100, 560102, 560103
* Chennai → 600002, 600004, 600012, 600015, 600017, 600026, 600034, 600042, 600045, 600048, 600061, 600100, 600117, 603202
* Gurugram → 122001, 122006
* Hyderabad → 500003, 500007, 500008, 500010, 500013, 500014, 500017, 500018, 500019, 500020, 500024, 500027, 500028, 500029, 500032, 500033, 500035, 500037, 500039, 500043, 500047, 500049, 500050, 500055, 500056, 500061, 500062, 500068, 500070, 500072, 500074, 500076, 500079, 500081, 500083, 500084, 500089, 500090, 500094, 500098, 501505, 502032, 502325
* Kochi → 682021, 682024, 682025, 682030, 682042, 683104
* Mumbai → 400012, 400014, 400053, 400058, 400064, 400601, 400607, 400610, 400615, 410206, 410209
* SAS Nagar → 140507, 140603

🕐 Checked 719 stores, in stock in 107 pincodes.
⚠️ 52 of 771 stores were not checked (no answer).`;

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

    // Match structured region lines like "* Bengaluru → 560024, 560028..." or "Bengaluru: 560024, ..."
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
