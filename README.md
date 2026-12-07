# Conduit website

Static site: plain HTML, CSS and vanilla JavaScript. No npm install and no build step.

## Run locally

Open `index.html` through any static server, for example:

    npx serve .

(`npx` is only used as a local viewer and is not a project dependency.)

## Before launch: placeholders to replace

- `index.html`: WhatsApp number `00000000000` (two links).
- `index.html`: direct email `hello@example.com` (shown in the contact section).
- `assets/js/main.js`: `CONTACT_EMAIL` constant.
- `index.html`, `sitemap.xml`, `robots.txt`: canonical domain `conduit-automation.pages.dev` if the final domain differs.
- Add an Open Graph image (1200x630 PNG or JPG) and reference it with `og:image`. None is included yet.

## Form: current behaviour

The inquiry form validates input in the browser and opens the visitor's email app with the details filled in. Nothing is sent to a server by the site, and the page does not claim the message was delivered.

## Activating real form submissions (later)

Choose one approach:

1. **Email provider behind a server endpoint (recommended).** Add a Cloudflare Pages Function at `functions/api/inquiry.js` that:
   - validates every field on the server (lengths, allowed values, email format);
   - checks a bot-protection token such as Cloudflare Turnstile, verified server-side;
   - rate-limits per IP;
   - sends the email through a provider such as Resend, using an API key stored only as a Cloudflare environment secret;
   - returns a clear success or failure message to the page.
   Then change the form to `fetch('/api/inquiry', { method: 'POST', ... })` and show success only on a 2xx response.
2. **Form service (no code).** Point the form `action` at a form-handling service and accept its terms and spam controls.

Never place API keys in HTML, JavaScript or git. Store them in the hosting provider's environment settings.

## Search and analytics

1. Confirm the domain, then add the site to Google Search Console and submit `sitemap.xml`. Results can take days to weeks.
2. Check Lighthouse in Chrome DevTools on desktop and mobile before publishing. Targets: performance 90 or higher, accessibility 95 or higher.

## Deployment (after owner approval of the exact site)

    git init
    git add .
    git commit -m "Initial site"
    gh repo create conduit-automation --public --source . --push

Then either connect the repository in the Cloudflare Pages dashboard (every push redeploys), or run:

    wrangler pages deploy . --project-name conduit-automation

Output directory: the repository root (there is no build command).
