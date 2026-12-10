# Conduit Automation

Static multi-page site (plain HTML/CSS/JS, no build step).

Pages: index.html, services.html, pricing.html, about.html, contact.html

## Edit
- Text: edit the `.html` files (content is inside `<main>`).
- Offer: one product, the Lead Follow-up System for US home-service businesses. Prices ($497 setup, $79/month care, $249 founding price) appear on index.html and pricing.html, so change both together.
- Style: `assets/styles.css`. Behaviour: `assets/main.js`.

## Deploy (Cloudflare)
`wrangler.jsonc` holds the settings, so `npx wrangler deploy` is enough. `.assetsignore` keeps `.git`, plan.json, docs and config out of the site.

Automatic deploys: in the Cloudflare dashboard, open Workers & Pages, select `conduit-automation`, then Settings, Builds, Connect, and pick this repository with branch `main`. After that, every push to `main` goes live. The build command stays empty and the deploy command is `npx wrangler deploy`.

## The contact form
The form sends inquiries through Web3Forms (free plan: 250 submissions a month, built-in spam filtering).

To switch it on:
1. Go to web3forms.com, enter the email address that should receive inquiries, and get the access key they email you.
2. In `contact.html`, paste the key into `<input type="hidden" name="access_key" value="">`.
3. Deploy, then send one test inquiry and check that it arrives (also check spam).

The access key only lets this form send to your own inbox, so it is safe in public HTML. While the key is empty, the form still validates and offers prefilled email and WhatsApp links instead. `_headers` already allows `https://api.web3forms.com` in `connect-src` and `form-action`. A hidden `botcheck` box is a honeypot for bots.
