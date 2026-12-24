# Lotl Squad

This checkout contains the new shop and account preview. The public site still
uses a separate snapshot. Git pushes and edits here do not deploy anything.

- The foundation and photos came from `sampanes/Lotl_Squad` at `7e5e96fc0f25388d791829f6f7548ab3a8dcd2af` plus the local collection.
- Care and glossary content came from `sampanes/kk_lotlsquad` at `bad87c0cbf8887f24260d1378d973e37e12a976b`. Two missing illustrations are omitted. The care guide still needs a full specialist review.
- The new SQLite store, verified Google sign-in and optional hosted payment links replace the experimental 2023 backend. Product photos come from the existing gallery. The two initial listings are archival.
- This folder's `main` tracks `origin/main` at `https://github.com/sampanes/Lotl_Squad.git`.

## Local preview

In a new checkout with Python 3.11 or newer, from this folder in PowerShell

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-test.txt
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
powershell -NoProfile -ExecutionPolicy Bypass -File .\preview.ps1
```

Visit [the shop](http://localhost:5057/shop.html) and [your profile](http://localhost:5057/account).
Stop the preview with Ctrl+C in its terminal. No Google ID is needed for public pages.
The tests include an admin and customer walkthrough using the site's rendered
forms, a temporary database and simulated Google identities. Only tests need lxml.
Use [the setup and operations guide](OPERATIONS.md) to enable sign-in,
grant product management, manage Stripe links, back up the data and prepare a manual release.

Keep credentials, account IDs, databases, backup copies and local configuration
out of Git. The preview stores its private state in the ignored `instance/` folder.
GitHub Actions secrets are not automatically available to this Windows process.
Check staged files before publishing. Ignore rules do not remove already tracked files.
