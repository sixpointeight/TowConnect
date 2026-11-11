import { createHmac, timingSafeEqual } from "crypto";
import { neon } from "@neondatabase/serverless";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif"]);

type AutoSeoArticle = {
  event?: string;
  id?: number;
  title?: string;
  slug?: string;
  published_url?: string | null;
  metaDescription?: string;
  content_html?: string;
  content_markdown?: string;
  heroImageUrl?: string | null;
  heroImageAlt?: string | null;
  infographicImageUrl?: string | null;
  keywords?: string[];
  metaKeywords?: string | null;
  faqSchema?: Array<{ question: string; answer: string }> | null;
  languageCode?: string;
  sourceArticleId?: number | null;
  status?: string;
  publishedAt?: string;
  updatedAt?: string;
  createdAt?: string;
};

type DownloadedImage = { data: string; contentType: string } | null;

function getSiteUrl(): string {
  return (process.env.SITE_URL || process.env.URL || "https://fiveoonetowing.com").replace(/\/+$/, "");
}

function getSql() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured");
  return neon(process.env.DATABASE_URL);
}

async function ensureArticlesTable() {
  const sql = getSql();
  await sql`CREATE TABLE IF NOT EXISTS autoseo_articles (
    autoseo_id BIGINT PRIMARY KEY,
    slug TEXT NOT NULL,
    article JSONB NOT NULL,
    hero_image_base64 TEXT,
    hero_image_content_type TEXT,
    infographic_image_base64 TEXT,
    infographic_image_content_type TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  return sql;
}

async function downloadImage(imageUrl: string | null | undefined): Promise<DownloadedImage> {
  if (!imageUrl) return null;

  let url = new URL(imageUrl);
  let response: Response;
  for (let redirects = 0; ; redirects += 1) {
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.hostname === "localhost" ||
      url.hostname.endsWith(".localhost") ||
      url.hostname.endsWith(".local") ||
      url.hostname.endsWith(".internal")
    ) {
      throw new Error("Image URLs must use a public HTTPS host");
    }

    response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(15000) });
    if (response.status < 300 || response.status >= 400) break;
    if (redirects >= 4) throw new Error("Image URL exceeded the redirect limit");
    const location = response.headers.get("location");
    if (!location) throw new Error("Image redirect did not include a destination");
    url = new URL(location, url);
  }
  if (!response.ok) throw new Error(`Image download failed with status ${response.status}`);

  const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  const contentLength = Number(response.headers.get("content-length") || 0);
  if (!contentType || !IMAGE_TYPES.has(contentType) || contentLength > MAX_IMAGE_BYTES) {
    throw new Error("Image has an unsupported type or size");
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error("Image exceeds the 8 MB limit");
  return { data: bytes.toString("base64"), contentType };
}

function verifySignature(signature: string, rawBody: Buffer, secret: string): boolean {
  if (!/^[a-f\d]{64}$/i.test(signature)) return false;
  const supplied = Buffer.from(signature, "hex");
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function jsonResponse(statusCode: number, body: Record<string, unknown>) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function handleAutoSeoWebhook(input: {
  method: string;
  authorization?: string;
  signature?: string;
  contentType?: string;
  rawBody?: Buffer;
}) {
  if (input.method !== "POST") return jsonResponse(405, { error: "Method not allowed" });

  const token = process.env.AUTOSEO_WEBHOOK_TOKEN;
  if (!token) {
    console.error("AUTOSEO_WEBHOOK_TOKEN is not configured");
    return jsonResponse(500, { error: "Webhook is not configured" });
  }
  if (input.authorization !== `Bearer ${token}`) return jsonResponse(401, { error: "Unauthorized" });
  if (!input.contentType?.toLowerCase().includes("application/json")) {
    return jsonResponse(415, { error: "Content-Type must be application/json" });
  }
  if (!input.rawBody) return jsonResponse(400, { error: "Request body is required" });
  if (input.signature && !verifySignature(input.signature, input.rawBody, token)) {
    return jsonResponse(401, { error: "Invalid signature" });
  }

  let article: AutoSeoArticle;
  try {
    article = JSON.parse(input.rawBody.toString("utf8")) as AutoSeoArticle;
  } catch {
    return jsonResponse(400, { error: "Invalid JSON body" });
  }

  if (article.event === "test") return jsonResponse(200, { url: `${getSiteUrl()}/test` });
  if (article.event !== "article.published" && article.event !== "article.updated") {
    return jsonResponse(400, { error: "Unsupported event" });
  }
  if (!Number.isSafeInteger(article.id) || (article.id ?? 0) <= 0) {
    return jsonResponse(400, { error: "A positive integer article id is required" });
  }
  if (!article.title || !article.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(article.slug)) {
    return jsonResponse(400, { error: "A title and URL-friendly slug are required" });
  }
  if (typeof article.content_html !== "string") {
    return jsonResponse(400, { error: "content_html is required" });
  }

  try {
    const [heroImage, infographicImage] = await Promise.all([
      downloadImage(article.heroImageUrl),
      downloadImage(article.infographicImageUrl),
    ]);
    const siteUrl = getSiteUrl();
    const heroImageUrl = heroImage ? `${siteUrl}/api/autoseo/media/${article.id}/hero` : null;
    const infographicImageUrl = infographicImage ? `${siteUrl}/api/autoseo/media/${article.id}/infographic` : null;
    let contentHtml = article.content_html;
    if (article.heroImageUrl && heroImageUrl) {
      contentHtml = contentHtml.split(article.heroImageUrl).join(heroImageUrl);
    }
    if (article.infographicImageUrl && infographicImageUrl) {
      contentHtml = contentHtml.split(article.infographicImageUrl).join(infographicImageUrl);
    }
    const storedArticle: AutoSeoArticle = {
      ...article,
      heroImageUrl,
      infographicImageUrl,
      content_html: contentHtml,
    };
    const sql = await ensureArticlesTable();
    await sql`INSERT INTO autoseo_articles (
      autoseo_id, slug, article, hero_image_base64, hero_image_content_type,
      infographic_image_base64, infographic_image_content_type
    ) VALUES (
      ${article.id}, ${article.slug}, ${JSON.stringify(storedArticle)}::jsonb,
      ${heroImage?.data ?? null}, ${heroImage?.contentType ?? null},
      ${infographicImage?.data ?? null}, ${infographicImage?.contentType ?? null}
    ) ON CONFLICT (autoseo_id) DO UPDATE SET
      slug = EXCLUDED.slug,
      article = EXCLUDED.article,
      hero_image_base64 = EXCLUDED.hero_image_base64,
      hero_image_content_type = EXCLUDED.hero_image_content_type,
      infographic_image_base64 = EXCLUDED.infographic_image_base64,
      infographic_image_content_type = EXCLUDED.infographic_image_content_type,
      updated_at = NOW()`;

    return jsonResponse(200, { url: `${siteUrl}/blog/${encodeURIComponent(article.slug)}` });
  } catch (error) {
    console.error("AutoSEO webhook delivery failed:", error);
    return jsonResponse(500, { error: "Failed to store article" });
  }
}

export async function getAutoSeoArticle(slug: string): Promise<AutoSeoArticle | undefined> {
  const sql = await ensureArticlesTable();
  const rows = await sql`SELECT article FROM autoseo_articles WHERE slug = ${slug} LIMIT 1`;
  return rows[0]?.article as AutoSeoArticle | undefined;
}

export async function getAutoSeoImage(id: string, kind: string) {
  if (!/^\d+$/.test(id) || (kind !== "hero" && kind !== "infographic")) return undefined;
  const sql = await ensureArticlesTable();
  const rows = kind === "hero"
    ? await sql`SELECT hero_image_base64 AS data, hero_image_content_type AS content_type FROM autoseo_articles WHERE autoseo_id = ${id} LIMIT 1`
    : await sql`SELECT infographic_image_base64 AS data, infographic_image_content_type AS content_type FROM autoseo_articles WHERE autoseo_id = ${id} LIMIT 1`;
  if (!rows[0]?.data || !rows[0]?.content_type) return undefined;
  return { data: Buffer.from(rows[0].data as string, "base64"), contentType: rows[0].content_type as string };
}

export function renderAutoSeoArticle(article: AutoSeoArticle, slug: string): string {
  const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
  })[char]!);
  const title = escapeHtml(article.title || "Article");
  const description = escapeHtml(article.metaDescription || "");
  const canonicalUrl = `${getSiteUrl()}/blog/${encodeURIComponent(slug)}`;
  const hero = article.heroImageUrl
    ? `<img class="hero" src="${escapeHtml(article.heroImageUrl)}" alt="${escapeHtml(article.heroImageAlt || "")}">`
    : "";

  return `<!doctype html><html lang="${escapeHtml(article.languageCode || "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; script-src 'none'; object-src 'none'; base-uri 'none'"><title>${title}</title><meta name="description" content="${description}"><link rel="canonical" href="${escapeHtml(canonicalUrl)}"><meta property="og:type" content="article"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><style>body{margin:0;color:#242b2a;font:18px/1.7 Georgia,serif}main{max-width:760px;margin:48px auto;padding:0 24px}h1{font:700 42px/1.15 system-ui,sans-serif}.hero{display:block;width:100%;height:auto;max-height:520px;object-fit:cover}article img{max-width:100%;height:auto}@media(max-width:600px){main{margin:28px auto}h1{font-size:34px}}</style></head><body><main><h1>${title}</h1>${hero}<article>${article.content_html || ""}</article></main></body></html>`;
}