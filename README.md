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
The form sends inquiries through Web3Forms (free plan: 250 submissions a month, built-in spam filtering).

To switch it on:
1. Go to web3forms.com, enter the email address that should receive inquiries, and get the access key they email you.
2. In `contact.html`, paste the key into `<input type="hidden" name="access_key" value="">`.
3. Deploy, then send one test inquiry and check that it arrives (also check spam).

The access key only lets this form send to your own inbox, so it is safe in public HTML. While the key is empty, the form still validates and offers prefilled email and WhatsApp links instead. `_headers` already allows `https://api.web3forms.com` in `connect-src` and `form-action`. A hidden `botcheck` box is a honeypot for bots.
