# AutoSEO Webhook Setup

## Configure the endpoint

Set these environment variables for the Netlify site (and locally when running the Express server):

- `DATABASE_URL`: the existing Neon/Postgres connection string.
- `AUTOSEO_WEBHOOK_TOKEN`: the shared secret configured in AutoSEO. Set it in Netlify's environment variables; do not commit the value.
- `SITE_URL`: `https://fiveoonetowing.com` (optional if Netlify's `URL` is set correctly).

Configure the same token in AutoSEO and set its webhook URL to:

```text
https://fiveoonetowing.com/api/webhooks/autoseo
```

The endpoint accepts `article.published`, `article.updated`, and `test` POST events. It requires the exact `Authorization: Bearer <token>` header. If `X-AutoSEO-Signature` is sent, it must be the hexadecimal HMAC-SHA256 of the original request body bytes, using the same token as the HMAC secret. A test event responds with `https://fiveoonetowing.com/test` and does not access the database.

## Storage and published pages

On the first non-test delivery, the handler runs `CREATE TABLE IF NOT EXISTS autoseo_articles`; it does not alter or remove any existing tables, columns, data, or policies. Articles are upserted by the AutoSEO article ID. Hero and infographic images are downloaded and stored as image data in that table, then served from this site at `/api/autoseo/media/:id/:kind` rather than hotlinked. Images must be public HTTPS image URLs and no larger than 8 MB each.

Successful deliveries return the full canonical article URL, `https://fiveoonetowing.com/blog/<slug>`. That path serves the stored article HTML. Any database, image-download, or persistence failure returns HTTP 500 so AutoSEO can retry.