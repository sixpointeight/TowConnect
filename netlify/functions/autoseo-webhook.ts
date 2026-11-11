import type { Handler } from '@netlify/functions';
import { handleAutoSeoWebhook } from '../../server/autoseo';

export const handler: Handler = async (event) => {
  const rawBody = event.body
    ? Buffer.from(event.body, event.isBase64Encoded ? 'base64' : 'utf8')
    : undefined;
  return handleAutoSeoWebhook({
    method: event.httpMethod,
    authorization: event.headers.authorization,
    signature: event.headers['x-autoseo-signature'],
    contentType: event.headers['content-type'],
    rawBody,
  });
};