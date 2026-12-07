# Security notes

Applied: no secrets in the repo; no inline scripts or event handlers; no external resources; client-side validation only (the server side does not exist yet); honest form status; semantic HTML and keyboard navigation; `prefers-reduced-motion` respected.

Automated checks run before delivery: every page present, one h1, title + meta description + Open Graph, internal links and anchors resolve, exact contact details present, no placeholder text, no external URLs, balanced tags.

To add later: a backend for the form (rate limit, spam protection, server-side validation), security headers file (`_headers`) once the domain is final.
