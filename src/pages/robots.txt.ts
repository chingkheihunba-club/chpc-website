import type { APIRoute } from 'astro';
import { site } from '../config';

// The score-update pages are not blocked here on purpose: crawlers must be able to fetch them to see
// their noindex tag (and the X-Robots-Tag header set in netlify.toml).
export const GET: APIRoute = ({ site: siteUrl }) => {
  const body = site.launched
    ? `User-agent: *\nAllow: /\n\nSitemap: ${new URL('sitemap-index.xml', siteUrl)}\n`
    : `User-agent: *\nDisallow: /\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain' } });
};
