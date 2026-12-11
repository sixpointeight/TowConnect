import { Client, UnitSystem } from '@googlemaps/google-maps-services-js';
import { 
  DistanceMatrixRequest, 
  DistanceMatrixResponse, 
  PlaceAutocompleteRequest, 
  PlaceAutocompleteResponse,
  RouteCalculation,
  RouteRequest,
  GoogleBusinessReviewsResponse,
  OFFICE_ADDRESS,
  RATES
} from '@shared/types/maps';

const BUSINESS_QUERY = '501 Towing & Roadside, 600 S East St, Benton, AR 72015';
const REVIEWS_CACHE_TTL_MS = 60 * 60 * 1000;

export class GoogleMapsService {
  private client: Client;
  private apiKey: string;
  private cachedPlaceId: string | null = null;
  private cachedReviews: { expiresAt: number; data: GoogleBusinessReviewsResponse } | null = null;

  constructor() {
    this.client = new Client({});
    this.apiKey = process.env.GOOGLE_MAPS_API_KEY || '';
    
    if (!this.apiKey) {
      console.warn('Google Maps API key not found. Set GOOGLE_MAPS_API_KEY environment variable.');
    }
  }

  async getDistanceMatrix(request: DistanceMatrixRequest): Promise<DistanceMatrixResponse> {
    try {
      const response = await this.client.distancematrix({
        params: {
          origins: request.origins,
          destinations: request.destinations,
          units: UnitSystem.imperial, // Use miles
          key: this.apiKey,
        },
      });

      return response.data;
    } catch (error) {
      console.error('Error calling Distance Matrix API:', error);
      throw new Error('Failed to calculate distance');
    }
  }

  async getPlaceAutocomplete(request: PlaceAutocompleteRequest): Promise<PlaceAutocompleteResponse> {
    try {
      const response = await this.client.placeAutocomplete({
        params: {
          input: request.input,
          key: this.apiKey,
          ...(request.location && {
            location: `${request.location.lat},${request.location.lng}`,
            radius: request.radius || 50000, // Default 50km radius
          }),
        },
      });

      return response.data;
    } catch (error) {
      console.error('Error calling Place Autocomplete API:', error);
      throw new Error('Failed to get place suggestions');
    }
  }

  async calculateRouteRates(request: RouteRequest): Promise<RouteCalculation> {
    try {
      // Calculate three legs of the journey
      // Leg 1: Office to Pickup (Enroute)
      // Leg 2: Pickup to Dropoff (Loaded)
      // Leg 3: Dropoff back to Office (Deadhead)

      const distanceMatrix = await this.getDistanceMatrix({
        origins: [OFFICE_ADDRESS, request.pickupAddress, request.dropoffAddress],
        destinations: [OFFICE_ADDRESS, request.pickupAddress, request.dropoffAddress],
      });

      // Extract distances from the matrix
      // Matrix indices: 0=Office, 1=Pickup, 2=Dropoff
      const enrouteElement = distanceMatrix.rows[0]?.elements[1]; // Office to Pickup
      const loadedElement = distanceMatrix.rows[1]?.elements[2];  // Pickup to Dropoff
      const deadheadElement = distanceMatrix.rows[2]?.elements[0]; // Dropoff to Office

      if (!enrouteElement || !loadedElement || !deadheadElement) {
        throw new Error('Unable to calculate all route segments');
      }

      if (enrouteElement.status !== 'OK' || loadedElement.status !== 'OK' || deadheadElement.status !== 'OK') {
        throw new Error('One or more addresses could not be found');
      }

      // Convert from meters to miles
      const enrouteMiles = enrouteElement.distance.value / 1609.34;
      const loadedMiles = loadedElement.distance.value / 1609.34;
      const deadheadMiles = deadheadElement.distance.value / 1609.34;

      // Calculate costs for each leg
      const enrouteRate = enrouteMiles * RATES.ENROUTE;
      const loadedRate = loadedMiles * RATES.LOADED;
      const deadheadRate = deadheadMiles * RATES.DEADHEAD;

      // Total cost including hookup fee
      const totalCost = enrouteRate + loadedRate + deadheadRate + RATES.HOOKUP;

      return {
        enrouteMiles: Math.round(enrouteMiles * 100) / 100, // Round to 2 decimal places
        loadedMiles: Math.round(loadedMiles * 100) / 100,
        deadheadMiles: Math.round(deadheadMiles * 100) / 100,
        enrouteRate: Math.round(enrouteRate * 100) / 100,
        loadedRate: Math.round(loadedRate * 100) / 100,
        deadheadRate: Math.round(deadheadRate * 100) / 100,
        hookupFee: RATES.HOOKUP,
        totalCost: Math.round(totalCost * 100) / 100,
      };
    } catch (error) {
      console.error('Error calculating route rates:', error);
      throw new Error('Failed to calculate route rates');
    }
  }

  private async resolvePlaceId(): Promise<string> {
    if (process.env.GOOGLE_PLACE_ID) {
      return process.env.GOOGLE_PLACE_ID;
    }
    if (this.cachedPlaceId) {
      return this.cachedPlaceId;
    }

    const url = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(
      BUSINESS_QUERY
    )}&inputtype=textquery&fields=place_id&key=${encodeURIComponent(this.apiKey)}`;

    const res = await fetch(url);
    const data = await res.json();

    if (data.status !== 'OK' || !data.candidates?.[0]?.place_id) {
      throw new Error(data.error_message || `Unable to resolve Google Place ID (${data.status})`);
    }

    this.cachedPlaceId = data.candidates[0].place_id as string;
    return this.cachedPlaceId;
  }

  async getBusinessReviews(sort: 'most_relevant' | 'newest' = 'most_relevant'): Promise<GoogleBusinessReviewsResponse> {
    if (!this.apiKey) {
      throw new Error('Google Maps API key not configured');
    }

    if (this.cachedReviews && Date.now() < this.cachedReviews.expiresAt) {
      return this.cachedReviews.data;
    }

    const placeId = await this.resolvePlaceId();
    const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(
      placeId
    )}&fields=name,rating,user_ratings_total,reviews,url&reviews_sort=${sort}&key=${encodeURIComponent(
      this.apiKey
    )}`;

    const detailsRes = await fetch(detailsUrl);
    const detailsData = await detailsRes.json();

    if (detailsData.status !== 'OK' || !detailsData.result) {
      throw new Error(detailsData.error_message || `Google Places Details error (${detailsData.status})`);
    }

    const result = detailsData.result;
    const payload: GoogleBusinessReviewsResponse = {
      businessName: result.name || '501 Towing & Roadside',
      rating: typeof result.rating === 'number' ? result.rating : 0,
      userRatingsTotal: typeof result.user_ratings_total === 'number' ? result.user_ratings_total : 0,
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

    this.cachedReviews = {
      expiresAt: Date.now() + REVIEWS_CACHE_TTL_MS,
      data: payload,
    };

    return payload;
  }
}

export const googleMapsService = new GoogleMapsService();