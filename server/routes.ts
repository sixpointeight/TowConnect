import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { googleMapsService } from "./services/googleMapsService";
import { PlaceAutocompleteRequest, RouteRequest } from '@shared/types/maps';
import { getAutoSeoArticle, getAutoSeoImage, handleAutoSeoWebhook, renderAutoSeoArticle } from "./autoseo";

export async function registerRoutes(app: Express): Promise<Server> {
  app.post('/api/webhooks/autoseo', async (req, res) => {
    const result = await handleAutoSeoWebhook({
      method: req.method,
      authorization: req.get('authorization'),
      signature: req.get('x-autoseo-signature'),
      contentType: req.get('content-type'),
      rawBody: (req as typeof req & { rawBody?: Buffer }).rawBody,
    });
    res.status(result.statusCode).set(result.headers).send(result.body);
  });

  app.get('/api/autoseo/media/:id/:kind', async (req, res) => {
    try {
      const image = await getAutoSeoImage(req.params.id, req.params.kind);
      if (!image) return res.status(404).end();
      res.set('Content-Type', image.contentType).set('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(image.data);
    } catch (error) {
      console.error('AutoSEO image retrieval failed:', error);
      res.status(500).end();
    }
  });

  app.get('/blog/:slug', async (req, res) => {
    try {
      const article = await getAutoSeoArticle(req.params.slug);
      if (!article) return res.status(404).send('Article not found');
      res.type('html').send(renderAutoSeoArticle(article, req.params.slug));
    } catch (error) {
      console.error('AutoSEO article retrieval failed:', error);
      res.status(500).send('Unable to load article');
    }
  });

  // Google Maps API routes
  
  // Place Autocomplete endpoint
  app.post('/api/maps/places/autocomplete', async (req, res) => {
    try {
      const request: PlaceAutocompleteRequest = req.body;
      
      if (!request.input) {
        return res.status(400).json({ error: 'Input is required' });
      }
      
      const response = await googleMapsService.getPlaceAutocomplete(request);
      res.json(response);
    } catch (error) {
      console.error('Place Autocomplete API error:', error);
      res.status(500).json({ error: 'Failed to get place suggestions' });
    }
  });
  
  // Route calculation endpoint
  app.post('/api/maps/calculate-route', async (req, res) => {
    try {
      const request: RouteRequest = req.body;
      
      if (!request.pickupAddress || !request.dropoffAddress) {
        return res.status(400).json({ error: 'Pickup and dropoff addresses are required' });
      }
      
      const calculation = await googleMapsService.calculateRouteRates(request);
      res.json(calculation);
    } catch (error) {
      console.error('Route calculation API error:', error);
      res.status(500).json({ error: 'Failed to calculate route rates' });
    }
  });

  // Google Business Profile reviews endpoint
  app.get('/api/maps/reviews', async (req, res) => {
    try {
      const sort = req.query.sort === 'newest' ? 'newest' : 'most_relevant';
      const reviews = await googleMapsService.getBusinessReviews(sort);
      res.set('Cache-Control', 'public, max-age=3600').json(reviews);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to fetch Google reviews';
      const status = message.includes('not configured') ? 503 : 500;
      console.error('Google reviews API error:', error);
      res.status(status).json({ error: message });
    }
  });

  // use storage to perform CRUD operations on the storage interface
  // e.g. storage.insertUser(user) or storage.getUserByUsername(username)

  const httpServer = createServer(app);

  return httpServer;
}
