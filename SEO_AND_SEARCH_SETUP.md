# SEO, Global Accessibility & Search Engine Setup Guide

This guide explains how the site owner can connect **KIRENGA CARGO CARRIERS** to search engines and a custom domain after deployment.

> **Important status note:** This website has **not** yet been submitted to Google Search Console or Bing Webmaster Tools, and no verification tokens are hardcoded in the repository. Search rankings cannot be guaranteed and depend on domain authority, genuine operational content, backlinks, and indexing health.

---

## 1. What Is Already Implemented in the Application

- **Clean indexable routes**: `/`, `/services`, `/destinations`, `/fleet`, `/track`, `/book`, `/about`, `/contact`, `/terms`, `/privacy`, `/shipping-policy`, and dedicated country corridor pages:
  - `/kenya-cargo-services`
  - `/uganda-cargo-services`
  - `/tanzania-cargo-services`
  - `/rwanda-cargo-services`
  - `/drc-cargo-services`
- **Dynamic metadata & Schema.org JSON-LD**: Every public page updates `<title>`, meta description, canonical URL, OpenGraph tags, Twitter Card tags, and JSON-LD (`Organization`, `WebSite`, `BreadcrumbList`, and `Service` where applicable).
- **Crawl discovery endpoints**:
  - `GET /robots.txt` — allows public pages, disallows private portals/APIs/`?invite=` links, and references `/sitemap.xml`.
  - `GET /sitemap.xml` — dynamically lists the 16 public SEO routes using `SITE_URL` (or the incoming request host).
- **Legacy 301 redirects**: Common legacy paths (such as `/home`, `/tracking`, `/booking`, `/about-us`, `/contact-us`) redirect cleanly to their canonical routes.
- **Private route protection**: `X-Robots-Tag: noindex, nofollow, noarchive` headers are returned on `/api/`, `/login`, `/admin`, `/staff`, `/driver`, `/customer`, `/register`, and `?invite=` URLs. Client-side private views also switch `<meta name="robots">` to `noindex, nofollow, noarchive`.
- **Accessibility & Core Web Vitals**:
  - Skip-to-content link, visible gold `:focus-visible` keyboard outlines, and `prefers-reduced-motion` support.
  - Accessible navigation labels, `aria-expanded` toggles on mobile menu and FAQ accordions, and explicit `<label htmlFor>` associations on the Contact form.
  - Hero banner image loads eagerly (`loading="eager"`), while below-the-fold images lazy-load (`loading="lazy" decoding="async"`).

---

## 2. Environment Variables for Production

Set the following variables in your hosting environment (do **not** commit secrets to Git):

| Variable | Example | Purpose |
| --- | --- | --- |
| `SITE_URL` | `https://kirengacargo.com` | Canonical base URL used by `/robots.txt` and `/sitemap.xml`. |
| `INDEXNOW_KEY` | *(optional random hex/alphanumeric string)* | Enables `GET /<INDEXNOW_KEY>.txt` for Bing/IndexNow ownership verification. |

If `INDEXNOW_KEY` is unset, no fake key file is exposed.

---

## 3. Connecting a Custom Domain (e.g., `kirengacargo.com`)

1. Purchase and manage DNS for your domain (e.g., `kirengacargo.com`) with a DNS provider such as Cloudflare, Namecheap, or Google Domains / Squarespace.
2. In your hosting dashboard (Vercel, Cloud Run, etc.), add both `kirengacargo.com` and `www.kirengacargo.com`, choosing one as primary (redirecting the other with HTTP 301).
3. Add the exact `A`, `AAAA`, or `CNAME` DNS records provided by your host and confirm HTTPS/SSL certificate provisioning completes.
4. Set `SITE_URL=https://kirengacargo.com` (no trailing slash) in your production environment variables and redeploy.
5. Verify in a browser:
   - `https://kirengacargo.com/robots.txt`
   - `https://kirengacargo.com/sitemap.xml`

---

## 4. Google Search Console Verification & Sitemap Submission

1. Go to [Google Search Console](https://search.google.com/search-console/).
2. Choose **Domain property** (recommended) for `kirengacargo.com`.
3. Copy the `TXT` verification record Google gives you and add it to your domain DNS records.
   - Alternatively, if using a **URL prefix** property, add the HTML `<meta name="google-site-verification" content="YOUR_TOKEN" />` tag to `index.html` using the exact token provided by Google.
4. Click **Verify** after DNS propagates.
5. Open **Sitemaps**, enter `sitemap.xml`, and click **Submit**.
6. Use **URL Inspection** to test the homepage and country corridor pages (e.g., `/kenya-cargo-services`).

---

## 5. Bing Webmaster Tools & IndexNow

1. Go to [Bing Webmaster Tools](https://www.bing.com/webmasters/).
2. You can import your verified site directly from Google Search Console, or verify via DNS `TXT` record / HTML meta tag.
3. Submit `https://kirengacargo.com/sitemap.xml` under **Sitemaps**.
4. *(Optional)* Enable **IndexNow**:
   - Generate an IndexNow API key (32+ alphanumeric characters).
   - Set `INDEXNOW_KEY=<your-key>` in your server environment variables and redeploy.
   - Confirm `https://kirengacargo.com/<your-key>.txt` returns HTTP 200 containing only `<your-key>`.
   - Notify `https://api.indexnow.org/indexnow` whenever you publish major route or page updates.

---

## 6. Performance & Accessibility Audits

After deploying on your production domain:

1. Run [Google PageSpeed Insights](https://pagespeed.web.dev/) on both **Mobile** and **Desktop** profiles for `/` and key country pages.
2. Check Core Web Vitals (**LCP**, **INP**, **CLS**), image compression, and font loading.
3. Confirm keyboard-only navigation works smoothly (press `Tab` on load to verify the **Skip to main content** link appears).
4. Review the live Firestore routes and offices lists so country pages reflect real, up-to-date corridors and facility information.
