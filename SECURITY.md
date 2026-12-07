# Security notes

This site is static. It has no accounts, no payments, no database and no server code. Most items in the project security checklist therefore do not apply yet, and they are listed below with their status.

## Applied

| # | Item | How it is applied | How it was tested |
|---|------|-------------------|-------------------|
| 5 | CSRF / CORS | No state-changing requests exist. CORS is not enabled. `form-action 'self'` restricts any future form target. | Code review of `index.html` and `_headers`. |
| 6 | Injection / XSS | No `innerHTML` or `eval`. All user input is read with `.value` and written with `textContent`. Strict CSP with no inline scripts or inline styles. | Code review. Search for `innerHTML`, `eval` and inline handlers found none. |
| 6 | Strict CSP | `default-src 'self'`, no `unsafe-inline`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`. | Code review. Not yet tested in a browser for console violations. |
| 10 | Headers | CSP, HSTS (with preload), X-Content-Type-Options, X-Frame-Options, Referrer-Policy and Permissions-Policy set in `_headers`. | Code review. Headers must be confirmed on the live URL after deployment. |
| 9 | Secrets | No keys, tokens or credentials in the repository or client code. WhatsApp and email values are public placeholders. | Repository search for common key patterns before commit. |
| 9 | HTTPS / HSTS | HSTS header set. Cloudflare Pages serves HTTPS by default. | Confirm on the live URL after deployment. |
| 2 (partial) | Abuse of the form | The form sends nothing to a server. A honeypot field silently discards basic bot submissions. | Code review. Honeypot logic tested by reading `main.js`. |
| 1 (client side) | Input validation | Browser-side checks for length, email format, required choices and control characters. Browser validation is not trusted; the server endpoint in the README must repeat it. | Code review. |

## Not applicable yet

- **1 Server validation of amounts and prices**: no server and no prices. The budget field is a fixed list and is not used for charging.
- **2 Rate limiting, password reset**: no login or reset. Contact-form rate limiting belongs to the future endpoint (see README).
- **3 Passwords, 4 Sessions, 7 Authorisation on objects, 8 Uploads, 11 Payments, 12 Logging, 13 Dependencies**: no accounts, storage, payments, server or packages. There are no npm dependencies to audit.

## Known gaps and future work

- The contact form does not deliver messages. Before accepting real submissions, implement the server endpoint described in the README, with server-side validation, bot protection, per-IP rate limiting and secrets in environment variables only.
- Once the endpoint exists, log errors without personal data and alert on spikes of 4xx and 5xx responses.
- Placeholder WhatsApp and email values must be replaced before launch.
- Lighthouse, cross-browser and multi-width checks were not run in this session; they must be completed before publishing.
