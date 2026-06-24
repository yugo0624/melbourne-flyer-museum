/**
 * scripts/fetch-events.js
 *
 * Ticketmaster Discovery API からメルボルンのイベント情報を取得し、
 * Firestore の "flyers" コレクションに保存するスクリプト。
 *
 * GitHub Actions (.github/workflows/update-events.yml) から
 * 1日おきに自動実行される想定。手元での動作確認は下記コマンドで可能:
 *
 *   cd scripts
 *   npm install
 *   TICKETMASTER_API_KEY=xxxx FIREBASE_SERVICE_ACCOUNT_JSON='{...}' node fetch-events.js
 */

const admin = require('firebase-admin');

const TICKETMASTER_API_KEY = process.env.TICKETMASTER_API_KEY;
const FIREBASE_SERVICE_ACCOUNT_JSON = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

if (!TICKETMASTER_API_KEY) {
  throw new Error('環境変数 TICKETMASTER_API_KEY が設定されていません');
}
if (!FIREBASE_SERVICE_ACCOUNT_JSON) {
  throw new Error('環境変数 FIREBASE_SERVICE_ACCOUNT_JSON が設定されていません');
}

admin.initializeApp({
  credential: admin.credential.cert(JSON.parse(FIREBASE_SERVICE_ACCOUNT_JSON)),
});
const db = admin.firestore();

// ---------------------------------------------------------------------------
// Ticketmasterの分類(segment/genre)を、アプリ側のカテゴリ名に変換する
// ---------------------------------------------------------------------------
function mapCategory(classification) {
  const segment = classification?.segment?.name || '';
  const genre = classification?.genre?.name || '';

  if (genre === 'Comedy') return 'Comedy';
  if (segment === 'Music') return 'Music';
  if (segment === 'Arts & Theatre') {
    if (genre === 'Theatre' || genre === 'Musical') return 'Theatre';
    return 'Art';
  }
  if (segment === 'Film') return 'Film';
  return 'Other';
}

function uniqueImages(images) {
  const seen = new Set();
  return (images || []).filter((image) => {
    if (!image?.url || seen.has(image.url)) return false;
    seen.add(image.url);
    return image.width && image.height;
  });
}

function pickBestImage(images, targetRatio) {
  const candidates = uniqueImages(images);
  if (candidates.length === 0) return null;

  const sorted = candidates.sort((a, b) => {
    const ratioScoreA = Math.abs(a.width / a.height - targetRatio);
    const ratioScoreB = Math.abs(b.width / b.height - targetRatio);
    const areaScoreA = a.width * a.height;
    const areaScoreB = b.width * b.height;

    return ratioScoreA - ratioScoreB || areaScoreB - areaScoreA;
  });

  return sorted[0].url;
}

function pickLargestImage(images) {
  const candidates = uniqueImages(images);
  if (candidates.length === 0) return null;

  return candidates.sort((a, b) => b.width * b.height - a.width * a.height)[0].url;
}

function getStartDate(event) {
  return event.dates?.start?.localDate || null;
}

function formatCurrency(currency) {
  if (!currency || currency === 'AUD') return 'A$';
  if (currency === 'USD') return 'US$';
  return `${currency} `;
}

function getPriceSummary(events) {
  const ranges = events.flatMap((event) => event.priceRanges || []);
  const numericRanges = ranges.filter(
    (range) => typeof range.min === 'number' || typeof range.max === 'number'
  );
  const maybeFreeByText = events.some((event) => {
    const text = [event.name, event.info, event.pleaseNote]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return /\bfree\b|free entry|free admission|no charge/.test(text);
  });

  if (numericRanges.length === 0) {
    return {
      price: maybeFreeByText ? 'Free entry' : 'View Event for tickets',
      priceMin: null,
      priceMax: null,
      priceCurrency: null,
      hasListedPrice: false,
      isFree: maybeFreeByText,
    };
  }

  const currency = numericRanges.find((range) => range.currency)?.currency || 'AUD';
  const values = numericRanges.flatMap((range) => [range.min, range.max]).filter((value) => typeof value === 'number');
  const min = Math.min(...values);
  const max = Math.max(...values);
  const symbol = formatCurrency(currency);
  const formatAmount = (value) => `${symbol}${Math.round(value)}`;

  return {
    price: min === 0 && max === 0 ? 'Free entry' : `${formatAmount(min)} - ${formatAmount(max)}`,
    priceMin: min,
    priceMax: max,
    priceCurrency: currency,
    hasListedPrice: true,
    isFree: min === 0 && max === 0,
  };
}

function normalizePriceAmount(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.round(number);
}

function extractOfferPrices(value, prices = []) {
  if (!value || typeof value !== 'object') return prices;

  if (Array.isArray(value)) {
    value.forEach((item) => extractOfferPrices(item, prices));
    return prices;
  }

  const offer = value.offers || value.offer;
  if (offer) extractOfferPrices(offer, prices);

  const currency = value.priceCurrency || value.currency || 'AUD';
  const low = normalizePriceAmount(value.lowPrice ?? value.minPrice ?? value.min);
  const high = normalizePriceAmount(value.highPrice ?? value.maxPrice ?? value.max);
  const single = normalizePriceAmount(value.price);

  if (low !== null || high !== null || single !== null) {
    prices.push({
      min: low ?? single ?? high,
      max: high ?? single ?? low,
      currency,
    });
  }

  Object.entries(value).forEach(([key, child]) => {
    if (/offer|price/i.test(key)) extractOfferPrices(child, prices);
  });

  return prices;
}

function extractJsonFromScript(html, pattern) {
  const matches = [];
  let match;
  while ((match = pattern.exec(html)) !== null) {
    const rawJson = match[1]
      .replace(/&quot;/g, '"')
      .replace(/&#x27;/g, "'")
      .replace(/&amp;/g, '&');
    try {
      matches.push(JSON.parse(rawJson));
    } catch {
      // Ignore non-JSON script content.
    }
  }
  return matches;
}

function priceSummaryFromRanges(ranges, source) {
  const numericRanges = ranges.filter(
    (range) => typeof range.min === 'number' || typeof range.max === 'number'
  );
  if (numericRanges.length === 0) return null;

  const currency = numericRanges.find((range) => range.currency)?.currency || 'AUD';
  const values = numericRanges.flatMap((range) => [range.min, range.max]).filter((value) => typeof value === 'number');
  const min = Math.min(...values);
  const max = Math.max(...values);
  const symbol = formatCurrency(currency);
  const formatAmount = (value) => `${symbol}${Math.round(value)}`;

  return {
    price: min === 0 && max === 0 ? 'Free entry' : `${formatAmount(min)} - ${formatAmount(max)}`,
    priceMin: min,
    priceMax: max,
    priceCurrency: currency,
    hasListedPrice: true,
    isFree: min === 0 && max === 0,
    priceSource: source,
  };
}

async function fetchPriceFromEventPage(sourceUrl) {
  if (!sourceUrl) return null;

  try {
    const response = await fetch(sourceUrl, {
      headers: {
        'user-agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
        accept: 'text/html,application/xhtml+xml',
      },
    });

    if (!response.ok) return null;

    const html = await response.text();
    const jsonLdBlocks = extractJsonFromScript(
      html,
      /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    );
    const nextDataBlocks = extractJsonFromScript(
      html,
      /<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/gi
    );
    const prices = [...jsonLdBlocks, ...nextDataBlocks].flatMap((block) => extractOfferPrices(block));

    return priceSummaryFromRanges(prices, 'event_page');
  } catch {
    return null;
  }
}

function isSaleEnded(event) {
  const statusCode = event.dates?.status?.code || '';
  const saleEnd = event.sales?.public?.endDateTime;

  if (['offsale', 'cancelled', 'canceled'].includes(statusCode)) return true;
  if (!saleEnd) return false;

  return new Date(saleEnd).getTime() < Date.now();
}

function isOnSale(event) {
  const statusCode = event.dates?.status?.code || '';
  const saleEnd = event.sales?.public?.endDateTime;
  const saleStart = event.sales?.public?.startDateTime;
  const now = Date.now();

  if (statusCode && statusCode !== 'onsale') return false;
  if (saleStart && new Date(saleStart).getTime() > now) return false;
  if (saleEnd && new Date(saleEnd).getTime() < now) return false;

  return statusCode === 'onsale' || !!saleEnd;
}

function getTicketStatus(events) {
  const hasOnSaleEvent = events.some(isOnSale);
  const allEnded = events.length > 0 && events.every(isSaleEnded);
  const statusCodes = [...new Set(events.map((event) => event.dates?.status?.code).filter(Boolean))];

  if (hasOnSaleEvent) {
    return {
      ticketStatus: 'available',
      ticketStatusLabel: 'Tickets available',
      ticketSaleEnded: false,
      ticketStatusCodes: statusCodes,
    };
  }

  if (allEnded) {
    return {
      ticketStatus: 'ended',
      ticketStatusLabel: 'Sales ended',
      ticketSaleEnded: true,
      ticketStatusCodes: statusCodes,
    };
  }

  return {
    ticketStatus: 'check',
    ticketStatusLabel: 'Check availability',
    ticketSaleEnded: false,
    ticketStatusCodes: statusCodes,
  };
}

function normalizeText(value) {
  return (value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function makeGroupId(event) {
  const venue = event._embedded?.venues?.[0];
  const base = [event.name, venue?.name || 'melbourne'].map(normalizeText).filter(Boolean).join('-');
  return base || event.id;
}

const TICKETMASTER_SEARCHES = [
  {},
  { keyword: 'music' },
  { keyword: 'theatre' },
  { keyword: 'comedy' },
  { keyword: 'art' },
  { keyword: 'exhibition' },
  { keyword: 'festival' },
  { keyword: 'tour' },
  { classificationName: 'music' },
  { classificationName: 'arts & theatre' },
  { classificationName: 'comedy' },
  { classificationName: 'film' },
];

function describeSearch(params) {
  const entries = Object.entries(params);
  if (entries.length === 0) return 'all events';
  return entries.map(([key, value]) => `${key}=${value}`).join(', ');
}

async function fetchTicketmasterPage(params, page) {
  const url = new URL('https://app.ticketmaster.com/discovery/v2/events.json');
  url.searchParams.set('apikey', TICKETMASTER_API_KEY);
  url.searchParams.set('city', 'Melbourne');
  url.searchParams.set('countryCode', 'AU');
  url.searchParams.set('size', '100');
  url.searchParams.set('page', String(page));
  url.searchParams.set('sort', 'date,asc');

  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });

  const response = await fetch(url.toString());
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Ticketmaster APIエラー: ${response.status} ${body}`);
  }
  const data = await response.json();
  return {
    events: data._embedded?.events || [],
    totalPages: Math.min(data.page?.totalPages || 1, 10),
  };
}

async function fetchEventsFromTicketmaster() {
  const byId = new Map();

  for (const params of TICKETMASTER_SEARCHES) {
    const label = describeSearch(params);
    const firstPage = await fetchTicketmasterPage(params, 0);

    firstPage.events.forEach((event) => byId.set(event.id, event));
    console.log(`${label}: page 1/${firstPage.totalPages}, ${firstPage.events.length} 件`);

    for (let page = 1; page < firstPage.totalPages; page += 1) {
      const result = await fetchTicketmasterPage(params, page);
      result.events.forEach((event) => byId.set(event.id, event));
      console.log(`${label}: page ${page + 1}/${firstPage.totalPages}, ${result.events.length} 件`);
    }
  }

  return [...byId.values()];
}

async function transformGroupedEvent(group) {
  const representative = group.events[0];
  const venue = representative._embedded?.venues?.[0];
  const dates = group.events.map(getStartDate).filter(Boolean).sort();
  const startDate = dates[0] || null;
  const endDate = dates[dates.length - 1] || null;
  const allImages = group.events.flatMap((event) => event.images || []);
  const apiPriceSummary = getPriceSummary(group.events);
  const pagePriceSummary = apiPriceSummary.hasListedPrice
    ? null
    : await fetchPriceFromEventPage(representative.url);
  const priceSummary = pagePriceSummary || apiPriceSummary;
  const ticketStatus = getTicketStatus(group.events);

  return {
    title: representative.name,
    category: mapCategory(representative.classifications?.[0]),
    venue: venue?.name || 'TBA',
    date: startDate && endDate && startDate !== endDate ? `${startDate} - ${endDate}` : startDate || 'TBA',
    startDate,
    endDate,
    dateCount: dates.length,
    ...priceSummary,
    ...ticketStatus,
    description: representative.info || representative.pleaseNote || '',
    imageUrl: pickBestImage(allImages, 0.72) || pickLargestImage(allImages),
    bannerUrl: pickBestImage(allImages, 16 / 9) || pickLargestImage(allImages),
    sourceUrl: representative.url || null,
    source: 'ticketmaster',
    sourceIds: group.events.map((event) => event.id),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
}

function groupEvents(events) {
  const groups = new Map();

  events.forEach((event) => {
    const id = makeGroupId(event);
    if (!groups.has(id)) {
      groups.set(id, { id, events: [] });
    }
    groups.get(id).events.push(event);
  });

  return [...groups.values()].sort((a, b) => {
    const dateA = getStartDate(a.events[0]) || '';
    const dateB = getStartDate(b.events[0]) || '';
    return dateA.localeCompare(dateB);
  });
}

async function deleteExistingTicketmasterFlyers() {
  const snapshot = await db.collection('flyers').where('source', '==', 'ticketmaster').get();

  if (snapshot.empty) return;

  const BATCH_SIZE = 400;
  for (let i = 0; i < snapshot.docs.length; i += BATCH_SIZE) {
    const batch = db.batch();
    snapshot.docs.slice(i, i + BATCH_SIZE).forEach((document) => {
      batch.delete(document.ref);
    });
    await batch.commit();
  }

  console.log(`既存のTicketmasterイベント ${snapshot.docs.length} 件を削除しました`);
}

async function main() {
  console.log('Ticketmaster Discovery API からメルボルンのイベントを取得します...');
  const events = await fetchEventsFromTicketmaster();
  console.log(`${events.length} 件のイベントを取得しました`);

  if (events.length === 0) {
    console.log('取得件数が0件のため、Firestoreへの書き込みは行いません');
    return;
  }

  const groupedEvents = groupEvents(events);
  console.log(`${groupedEvents.length} 件に統合しました`);

  await deleteExistingTicketmasterFlyers();

  // Firestoreは1回のバッチ書き込みで最大500件までという制限があるため、分割する
  const BATCH_SIZE = 400;
  for (let i = 0; i < groupedEvents.length; i += BATCH_SIZE) {
    const batch = db.batch();
    const chunk = groupedEvents.slice(i, i + BATCH_SIZE);
    for (const group of chunk) {
      const ref = db.collection('flyers').doc(group.id);
      batch.set(ref, await transformGroupedEvent(group), { merge: true });
    }
    await batch.commit();
    console.log(`${i + chunk.length} / ${groupedEvents.length} 件を保存しました`);
  }

  console.log('Firestoreへの保存が完了しました');
}

main().catch((error) => {
  console.error('処理中にエラーが発生しました:', error);
  process.exit(1);
});
