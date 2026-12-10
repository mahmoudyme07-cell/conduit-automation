# Security notes

Applied: no secrets in the repo; no inline scripts or event handlers; no external resources except the form endpoint (api.web3forms.com, allowed in connect-src and form-action); client-side validation plus Web3Forms server-side spam filtering and a honeypot field; honest form status; semantic HTML and keyboard navigation; `prefers-reduced-motion` respected.

Automated checks run before delivery: every page present, one h1, title + meta description + Open Graph, internal links and anchors resolve, exact contact details present, no placeholder text, no external URLs, balanced tags.

To add later: hCaptcha on the form if spam gets through; review `_headers` once the domain is final.

Deploys: Cloudflare Workers Builds deploys `main` automatically using `wrangler.jsonc`. No Cloudflare token is stored in this repository.
