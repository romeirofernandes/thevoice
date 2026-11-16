# SEO and agent discovery

applied [Addy Osmani's SEO skill](https://github.com/addyosmani/web-quality-skills/blob/main/skills/seo/SKILL.md), with [Google's JavaScript SEO guidance](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics). the user requested the exact HTML title `the voice`, so all routes retain that brand title rather than adding keyword suffixes.

## shipped

- route-specific descriptions, canonical links, Open Graph and Twitter large-image metadata, explicit image dimensions and alt text
- a dedicated 1200 × 630 PNG at `/og.png`, generated from the existing hand artwork and local brand font
- crawler-readable HTML for home, documentation, and the workspace before client JavaScript renders. this is a static content fallback, not React hydration or full component SSR
- accurate SoftwareSourceCode/TechArticle structured data without ratings, usage counts, or invented commercial claims
- robots.txt and a sitemap containing home and docs. the interactive workspace is noindex and excluded from the sitemap
- real production 404 responses and canonical redirects for trailing slashes
- agent-copy controls, `/llms.txt`, `/llms-full.txt`, and a bundled read-only stdio MCP. llms.txt is an optional discovery proposal, not a ranking guarantee

## deployment configuration

set `SITE_URL` to the actual public HTTPS origin before building and in the production runtime. static builds use it for absolute canonical and preview URLs; the Node runtime uses the configured origin or the incoming request origin for local testing. behind a proxy, configure SITE_URL explicitly. no production domain has been invented or provisioned by this change.

## verified

Lighthouse 13.6.0 SEO audits ran against the production Node reference for `/` and `/docs`. both scored 100/100 for the automated technical SEO subset. the exact audit results are in [verification/seo-audit.json](verification/seo-audit.json). structured-data eligibility still requires the appropriate external validators; the Lighthouse structured-data check is manual and its null score is not a validation pass.

HTTP checks confirmed successful page, PNG, robots, sitemap, and Markdown responses, actual documentation content without executing JavaScript, absolute preview-image metadata, and a 404 for an unknown route. unit checks cover title, canonical links, social image, JSON-LD syntax, and workspace index controls.

## still external

public deployment, domain verification, Search Console submission, rich-result eligibility, social-platform cache refreshes, search indexing, field Core Web Vitals, and rankings cannot be established from this local audit. the score is not a prediction of search traffic. preview images will be fetchable by external services once the site is publicly deployed with the correct origin.
