import { Handler } from '@netlify/functions';

const BUSINESS_QUERY = '501 Towing & Roadside, 600 S East St, Benton, AR 72015';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

interface CachedReviews {
  expiresAt: number;
  payload: unknown;
}

let cachedReviews: CachedReviews | null = null;
let cachedPlaceId: string | null = null;

async function resolvePlaceId(apiKey: string): Promise<string> {
  if (process.env.GOOGLE_PLACE_ID) {
    return process.env.GOOGLE_PLACE_ID;
  }
  if (cachedPlaceId) {
    return cachedPlaceId;
  }

  const url = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(
    BUSINESS_QUERY
  )}&inputtype=textquery&fields=place_id&key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url);
  const data = await res.json();

  if (data.status !== 'OK' || !data.candidates?.[0]?.place_id) {
    throw new Error(data.error_message || `Unable to resolve Google Place ID (${data.status})`);
  }

  cachedPlaceId = data.candidates[0].place_id as string;
  return cachedPlaceId;
}

export const handler: Handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Content-Type': 'application/json',
    'Cache-Control': 'public, max-age=3600, s-maxage=3600',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 503,
      headers: { ...headers, 'Cache-Control': 'no-store' },
      body: JSON.stringify({ error: 'Google Maps API key not configured' }),
    };
  }

  if (cachedReviews && Date.now() < cachedReviews.expiresAt) {
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(cachedReviews.payload),
    };
  }

  try {
    const placeId = await resolvePlaceId(apiKey);
    const sort = event.queryStringParameters?.sort === 'newest' ? 'newest' : 'most_relevant';

    const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(
      placeId
    )}&fields=name,rating,user_ratings_total,reviews,url&reviews_sort=${sort}&key=${encodeURIComponent(
      apiKey
    )}`;

    const detailsRes = await fetch(detailsUrl);
    const detailsData = await detailsRes.json();

    if (detailsData.status !== 'OK' || !detailsData.result) {
      throw new Error(
        detailsData.error_message || `Google Places Details error (${detailsData.status})`
      );
    }

    const result = detailsData.result;
    const payload = {
      businessName: result.name || '501 Towing & Roadside',
      rating: typeof result.rating === 'number' ? result.rating : 0,
      userRatingsTotal:
        typeof result.user_ratings_total === 'number' ? result.user_ratings_total : 0,
      googleMapsUrl:
        result.url ||
        'https://www.google.com/maps/search/?api=1&query=501+Towing+%26+Roadside+Benton+AR',
      reviews: Array.isArray(result.reviews)
        ? result.reviews.map((r: any) => ({
            authorName: r.author_name || 'Google User',
            authorUrl: r.author_url,
            profilePhotoUrl: r.profile_photo_url,
            rating: typeof r.rating === 'number' ? r.rating : 5,
            relativeTimeDescription: r.relative_time_description || '',
            text: typeof r.text === 'string' ? r.text : '',
            time: typeof r.time === 'number' ? r.time : 0,
          }))
        : [],
      fetchedAt: new Date().toISOString(),
    };

    cachedReviews = {
      expiresAt: Date.now() + CACHE_TTL_MS,
      payload,
    };

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(payload),
    };
  } catch (error) {
    console.error('Error fetching Google Business reviews:', error);
    return {
      statusCode: 500,
      headers: { ...headers, 'Cache-Control': 'no-store' },
      body: JSON.stringify({
        error: error instanceof Error ? error.message : 'Failed to fetch Google reviews',
      }),
    };
  }
};

