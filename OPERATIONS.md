# Lotl Squad shop and sign-in

Editing this checkout does not update the
public website. The old deployment instructions cover the informational site.
The shop needs its own environment, persistent database and new server command.

## Set up Google sign-in for a preview

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/clients)
   using the Google account that should control the project. Select or create
   the Lotl Squad project. If asked to get started, enter the app name and
   support address, select External, enter a contact email and review the terms.
   Keep the project in testing while trying it. Add your email in Audience under Test users.
2. In Clients choose Create client, Web application. Use the name Lotl Squad preview.
   Add two authorized JavaScript origins, `http://localhost` and
   `http://localhost:5057`. Leave redirect URIs blank. The button uses Google's
   popup and a JavaScript callback. See [Google's guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).
3. Copy only the client ID ending in `.apps.googleusercontent.com`. No client
   secret, downloaded credentials file or Google API key is used.
4. Stop the old preview on port 5057 in its own terminal. In this folder run
   the following command, replacing the sample with the client ID.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\preview.ps1 -ClientId 'REPLACE.apps.googleusercontent.com'
```

5. Visit [My profile](http://localhost:5057/account) in a browser. Use localhost
   exactly. Open a fresh sign-in page after five minutes. The PC must be able to
   reach Google's public certificate service over HTTPS. A network failure
   returns 503. Check the client ID, allowed origins and device clock if sign-in fails.
6. For multiple preview admins, put one Gmail address per line in the private
   file `instance/preview-admins.txt` and restart the preview. Each approved
   address binds to its Google account ID on first verified sign-in. Removing
   the line and restarting revokes that grant. The file is ignored by Git and
   disabled in tunnel mode. Sign in separately with each account to check access.
   Alternatively, to grant access by Google ID, sign in with the owner's Google account and open
   Account details and copy the numeric ID. Stop the preview with Ctrl+C.
   Restart with the following command, replacing the example ID with your own.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\preview.ps1 -OwnerId '123456789012345678901'
```

7. Sign in again and choose Manage products. New users never automatically
   become administrators. Use a second account to verify that access is denied.
   The two settings persist in locally ignored files under `instance/`.
   To revoke ID-based access, clear `instance/preview-owner.txt` and restart. Signing in on a
   second device revokes the first session. All sessions expire after eight
   hours or a restart. Profiles and favorites survive restarts.

## Publish a product

Use Add product, choose a photo from the gallery and save a Draft. Review
the name, description and USD price. Available shows the listing with an
email inquiry option. Sold out and Archive suppress checkout. Draft hides it.
There are at most 100 listings. Visitors may see cached changes for a few minutes.

A [Stripe Payment Link](https://docs.stripe.com/payment-links) is optional.
Create a fixed-price link in Stripe, test it in the Stripe sandbox and verify
the product, amount, currency, shipping, tax and purchase limit there. Paste
the matching hosted URL into the listing only when ready. The checkout
amount comes from Stripe. The app does not validate the amount against Stripe,
store card numbers, track orders, process refunds or update stock. Check the
Stripe dashboard before fulfillment. For a unique item, use email until
availability is confirmed. Disable an old link in Stripe before withdrawing
a listing. Hiding a button cannot invalidate an already shared link.

## Data and backups

SQLite stores Google subject ID, verified email, display name, session
identifier, saved product references and catalog entries. Account deletion
removes the profile and favorites from the active database. Treat backups as
private customer data. Keep them out of the checkout, static files and public
folders. Set a retention period and review the customer privacy notice before
opening sign-in to others. Use a restricted local data directory on a backed-up
disk. The database size limit is 32,768 pages (128 MiB with 4 KiB pages).
Keep free space for temporary files. To back up a running database, set
`LOTL_DATABASE` to the absolute database path in the current shell, then run

```powershell
.\.venv\Scripts\python.exe -c "import os,sqlite3,datetime,pathlib; p=pathlib.Path(os.environ['LOTL_DATABASE']).resolve(strict=True); dest=p.with_name(p.name+'.'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f')+'.bak'); source=sqlite3.connect(p.as_uri()+'?mode=ro',uri=True); target=sqlite3.connect(dest); source.backup(target); print(dest,target.execute('PRAGMA integrity_check').fetchone()); target.close(); source.close()"
```

Expect `ok`. Copy the backup to private backup storage. For restoration, stop
the app, preserve the current data, restore into a fresh path, set the database
path to that copy and verify the catalog and test login before reopening.

## Manual release checklist

For an informational launch while account setup is pending, use tunnel mode
with a fresh production database, an empty Google client ID and empty owner
and preview-admin settings. The site shows Contact us in the navigation;
profiles, favorites, product administration and payments remain pending.
The shop displays archived examples until inventory is published. Complete
the Google steps below before enabling sign-in for visitors.

- Use a separate production Google web client with the JavaScript origin
  `https://lotlsquad.com`. The new runner redirects www to the bare domain.
  Configure the production audience, branding and current privacy information in
  Google Auth Platform. Confirm each owner's Google ID with the production client.
  Supply only those verified IDs in `LOTL_OWNER_SUB`, separated by commas.
- Use a fresh virtual environment outside the running release, install the
  reviewed requirements and run the tests. The Windows preview used locally
  available packages because installation was offline. Verify again with the
  production versions. Never replace the active virtual environment in place.
- Make a reviewed snapshot with only `application.py`, `lotl.py`, `serve.py`,
  `store.py`, `identity.py`, `guard.py`, `glossary_items.json`, the reviewed
  HTML templates, `static/css/main.css`, `static/signin.js`, `static/web/*.webp`
  `static/audio/squad-up-lounge-loop.mp3` and `static/images/favicon-32x32.png`. Record hashes and the source revision.
  The December informational release scripts have a different file list.
- Set `LOTL_TUNNEL=1`, `LOTL_DATABASE` (absolute path outside the release),
  `LOTL_GOOGLE_ID` and `LOTL_OWNER_SUB` only in the service environment.
  Use a fresh production database. Do not copy sample profiles. No background
  Git fetch, auto-update or GitHub workflow is needed.
- Back up the launcher and database. Only during an approved cutover, stop the
  old site and start the new snapshot's `serve.py` with its own Python
  environment. Keep Cloudflare Tunnel pointed at `127.0.0.1:5000`. Never
  forward a router port. The old direct Waitress command omits the new limits.
- Verify both domains, sign-in and sign-out, owner access, ordinary user denial,
  favorites, cookie security and cache headers. If checks fail, stop the new
  process, restore the old launcher and restart it. Keep the new database
  separate for investigation. Update the deployment KB with the actual snapshot,
  backup paths, checks and rollback once a cutover happens.

## Traffic limits and Cloudflare

The experimental embryo viewer is built from the reviewed release's lab sources
with Node: `node lab/build-single.mjs lab/embryo-built.html`. Include the
generated file in the release manifest. It is served at `/lab/embryo/` with
the same response bandwidth budget as static assets, a page-specific script CSP
and a noindex header. To move it, set `LOTL_EMBRYO_PATH=/new/path/` in the
launcher and restart. The original default address redirects to the new path
while preserving query parameters. The generated file has to be rebuilt for
each reviewed release.

The app is designed for one Waitress process. It uses four threads, up to 48
connections, a 20-second idle timeout and 16 KiB request body and header limits.
Per-visitor and shared in-memory request limits allow short bursts. For static
files the shared target is 1 MiB/s after a 4 MiB burst, with 256 KiB/s per
visitor after 2 MiB. These are app-level budgets. They cannot cap incoming
network traffic, CPU or total memory. Under overload legitimate requests can
also get 429. Monitor errors and adjust with real traffic. Limits reset on
restart. Only the loopback tunnel mode uses CF-Connecting-IP. Verify that header
reaches the origin, or everyone behind the tunnel may share the same limit.

Cloudflare provides [automatic DDoS mitigation](https://developers.cloudflare.com/ddos-protection/).
The following additional dashboard rules are suggestions, not applied settings.

- In Security, create a [rate limiting rule](https://developers.cloudflare.com/waf/rate-limiting-rules/)
  matching `http.request.uri.path eq "/login"`. As a starting point block for
  10 seconds after 5 requests per IP in 10 seconds, subject to the plan.
- [HTML is not cached by default](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/).
  In Cache Rules, make only the following public paths eligible for cache and
  honor origin headers. Keep shop changes quick by excluding shop HTML here.
  Never turn on a blanket cache rule. Check that account and administration URLs
  have no cache hits and return `private, no-store`. Purge cached public files
  after a release if older content is still visible.

```text
(http.host eq "lotlsquad.com" and http.request.uri.path in {"/" "/index.html" "/gallery.html" "/care.html" "/glossary.html" "/rent.html"})
```

If traffic or downtime tolerance outgrows the PC, move the reviewed service and
database to managed hosting and retire the tunnel only after verifying the new origin.
