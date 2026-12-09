# Ledger · personal finance

A private household spending dashboard with two modes. Opening `index.html` locally runs the offline app. A Vercel build with all three public configuration variables enables Auth0 sign-in and Convex live sync. In shared mode the PDF parser runs in the browser. Saving sends the reviewed merchant name, date, amount, account label, category, transaction kind and an opaque transaction ID. Custom categories and budgets also sync. PDFs, raw bank descriptions, merchant rules, statement filenames and grouping metadata stay on the device. During hosted restore, confirm a short label for every unrecognized merchant before any changes are sent. The shared ledger is readable by your Convex project administrators; this is not end-to-end encryption.

## Connect the household

1. **Create a free Convex project.** On a computer with Node 22 or later and Git installed, clone this repository, open its folder, run `npm ci`, then `npx convex dev`. Sign in when prompted, choose your team, and create or select the personal-finance project. This creates an ignored local deployment configuration. If the initial push asks for missing auth settings, leave the terminal open and complete steps 2–4, then rerun `npx convex dev --once`.
2. **Create an Auth0 Single Page Application.** In Auth0, create a tenant and application of type **Single Page Web Applications**. Copy its **Domain** and **Client ID**. Enable a login method for each spouse. In User Management, provision the two users or have them sign up, and copy their exact **User IDs**, including prefixes such as `auth0|`. The backend authorizes only these IDs. A client secret is unnecessary.
3. **Get a stable app URL.** Import this GitHub repository into Vercel. Use **Other**, the repository root, Node 22 or later, and the build/output settings from `vercel.json`. An initial deployment without variables runs the local-only mode. Copy the stable production address, for example `https://your-project.vercel.app`. In Auth0 Application Settings set **Allowed Callback URLs** to that address with a trailing slash, **Allowed Logout URLs** and **Allowed Web Origins** to its origin. Use the root URL to open Ledger. Add explicit development URLs separately if needed.
4. **Configure Convex authentication.** In the Convex dashboard, select the deployment, open **Settings → Environment Variables**, and set the values below. Set them separately on development and production. Deploy functions to development with `npx convex dev --once`, and to production with `npx convex deploy` from the project folder. The latter command asks for confirmation. Copy the **production deployment URL** ending in `.convex.cloud`.

   | Convex variable | Value |
   | --- | --- |
   | AUTH0_DOMAIN | Your Auth0 issuer, including HTTPS and a trailing slash, e.g. https://your-tenant.us.auth0.com/ |
   | AUTH0_CLIENT_ID | The SPA application’s client ID |
   | HOUSEHOLD_USER_IDS | The two exact Auth0 user IDs, separated by a comma |

5. **Connect the frontend.** In Vercel **Settings → Environment Variables**, add the following to **Production**, then redeploy. All three values are public frontend configuration. Keep deployment credentials, passwords, backups and personal statements out of GitHub.

   | Vercel variable | Value |
   | --- | --- |
   | VITE_CONVEX_URL | Production deployment URL, e.g. https://your-deployment.convex.cloud (no trailing slash) |
   | VITE_AUTH0_DOMAIN | Auth0 hostname only, e.g. your-tenant.us.auth0.com |
   | VITE_AUTH0_CLIENT_ID | Same SPA client ID as above |

6. **Try synthetic data first.** Open the production URL in two browser profiles, one per spouse. Sign in, add a small manual test entry on one device and check it appears on the other. Change its category and verify both devices update. Verify that a signed-out or non-allowlisted account cannot view records. To keep your production household empty for a real backup migration, do the trial on a separate development deployment (or start with the backup and test a category edit instead).
7. **Move existing data once.** Back up the downloadable app locally. In an empty signed-in household, choose **Restore** and select that backup. This uploads the ledger records to Convex. Open the second device and let it sync. Later imports use **Import statement** and **Save selected entries**. Shared restores require an empty household. Each save is atomic, limited to 2,000 changed records, and subject to Convex transaction limits. Keep the original backup. The app subscribes to the household as one small dataset; larger ledgers will need pagination. Shared editing requires connectivity.

The frontend is deployed by Vercel on GitHub pushes. After changes under `convex/`, rerun `npx convex deploy` to deploy the matching backend. The downloadable HTML always retains its offline mode.

Official guides: [Convex CLI](https://docs.convex.dev/cli), [Auth0 with Convex](https://docs.convex.dev/auth/auth0), [Vercel with Convex](https://docs.convex.dev/production/hosting/vercel).
