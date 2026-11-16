import type { Handler } from '@netlify/functions';
import { getAutoSeoImage } from '../../server/autoseo';

export const handler: Handler = async (event) => {
  const id = event.queryStringParameters?.id || '';
  const kind = event.queryStringParameters?.kind || '';
  try {
    const image = await getAutoSeoImage(id, kind);
    if (!image) return { statusCode: 404, body: '' };
    return {
      statusCode: 200,
      headers: {
        'Content-Type': image.contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
      body: image.data.toString('base64'),
      isBase64Encoded: true,
    };
  } catch (error) {
    console.error('AutoSEO image retrieval failed:', error);
    return { statusCode: 500, body: '' };
  }
};