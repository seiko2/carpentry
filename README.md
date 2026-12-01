# DVD Furniture Workshop

A responsive storefront for David Shisha's furniture and custom commissions. Customer designs are stored privately. The workshop office at `/admin/` manages quotes, sales, finance, people, leave and visitor reports.

## Workshop setup

- Sign in as `seiko`. The hosted bootstrap password comes from the secret `ADMIN_INITIAL_PASSWORD`. Set your permanent password at first login.
- **Catalogue & prices** accepts whole UGX amounts. Leave a price blank to collect custom requests. Set a price to enable checkout on that piece. Previous orders retain their agreed prices.
- **Checkout settings** controls pickup location and hours, delivery fee, and payment instructions. A blank fee enables pickup only. A zero fee enables free delivery.
- **Design requests** lets you download the uploaded reference and issue a priced quote with an expiry date. Give the client their private quote link. Accepting the quote creates an order.
- **Orders / Finance** records manual payments, balances and expenses. Checkout does not charge a mobile-money account or card.
- **People & leave** manages employee details and leave decisions.
- **Visitor analytics** counts storefront visits and anonymous browser identifiers. A person using multiple browsers can appear more than once.

## Edit in VS Code

Use Node 22.13+ (or Node 24). Run `npm run dev` and open the printed URL. To use local admin login, set ADMIN_INITIAL_PASSWORD in the terminal environment before the first sign-in. The local database and private uploads live in the ignored .local directory. No packages are required.

Run `npm run build` followed by `npm test`. Tests use an isolated, in-memory SQLite database and object store.

| File | What to edit |
| --- | --- |
| public/index.html | Hero, workshop biography, public contact number, design form |
| public/store.css | Brand palette, responsive layouts, animation |
| public/store.js | Product gallery, cart, checkout and quote status interface |
| shop.js | PRODUCT PRICE DEFAULTS and CHECKOUT SETTINGS for new databases, checkout calculations |
| admin.js and public/admin/ | Protected office workflows |
| drizzle/ | Versioned SQL migrations |
| worker.js and auth.js | Routing, request limits, sessions and password rotation |

The hosted application uses a Worker, a D1 SQL database and a private R2 bucket with bindings DB and FILES. The build embeds the web assets into the Worker. Source changes in GitHub need to be built and published to the hosting service. Private customer data and production credentials belong in the hosting environment.

## Customer sign-in

The hosted customer account page is /account/. ChatGPT uses the hosting service identity. Google, email and X use an Auth0 Regular Web Application with Authorization Code and PKCE. A customer session never grants office permissions. Guest shopping remains available.

In Auth0, enable your Google, database (email/password), and X/Twitter connections on the application. Register the exact workshop URL ending in /api/customer/callback as an Allowed Callback URL. Configure production Google and X credentials in their Auth0 connections, and configure an email sender for verification and password resets. In the host environment set AUTH0_DOMAIN (hostname only), AUTH0_CLIENT_ID, AUTH0_CLIENT_SECRET (secret), and AUTH0_CONNECTION_GOOGLE, AUTH0_CONNECTION_EMAIL and AUTH0_CONNECTION_TWITTER to the enabled connection names. Redeploy the environment. Any unconfigured provider is marked as awaiting setup.

The host's site audience controls access before the account page loads. Public storefront access is needed for customers who wish to enter without first authenticating to ChatGPT.
