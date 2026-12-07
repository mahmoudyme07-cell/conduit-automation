# Conduit Automation

Static multi-page site (plain HTML/CSS/JS, no build step).

Pages: index.html, services.html, pricing.html, about.html, contact.html

## Edit
- Text: edit the `.html` files (content is inside `<main>`).
- Pricing: `pricing.html` (values carry `data-monthly` / `data-yearly`); the prices are SUGGESTED launch prices, change them freely.
- Style: `assets/styles.css`. Behaviour: `assets/main.js`.

## Deploy (Cloudflare)
`wrangler deploy --assets=. --name <name> --compatibility-date 2026-12-01` (`.assetsignore` keeps `.git`, plan.json and docs out).

## The contact form
It validates in the browser but is NOT connected to any mail service, and it says so. To receive submissions you need a backend or a form service (e.g. a Cloudflare Worker + an email API key stored as a secret, or a hosted form provider). Never put keys in this repo.
