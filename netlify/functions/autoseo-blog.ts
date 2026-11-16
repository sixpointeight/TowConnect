import type { Handler } from '@netlify/functions';
import { getAutoSeoArticle, renderAutoSeoArticle } from '../../server/autoseo';

export const handler: Handler = async (event) => {
  const slug = event.queryStringParameters?.slug || '';
  try {
    const article = await getAutoSeoArticle(slug);
    if (!article) return { statusCode: 404, body: 'Article not found' };
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
      body: renderAutoSeoArticle(article, slug),
    };
  } catch (error) {
    console.error('AutoSEO article retrieval failed:', error);
    return { statusCode: 500, body: 'Unable to load article' };
  }
};