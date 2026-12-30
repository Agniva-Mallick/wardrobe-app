# One-time setup (dashboards and tools)

Everything here is free and none of it asks for a card. Placeholders: `<ref>` is your
Supabase project ref (the subdomain of your project URL), `<pages>` is your Cloudflare Pages
project name (default `wardrobe-app`).

## 1. Docker Desktop (Windows 11, WSL 2 backend)

Needed for the local Supabase stack. Windows 11 Home 21H2+ is supported (WSL 2 only).

1. **Virtualization:** Task Manager → Performance → CPU → **Virtualization: Enabled**.
   If disabled: Settings → System → Recovery → Advanced startup → **Restart now** →
   Troubleshoot → Advanced options → **UEFI Firmware Settings** → Restart. Enable **Intel
   Virtualization Technology (VT-x)** or **SVM Mode** (AMD), usually under Advanced / CPU
   Configuration. Save (F10) and reboot.
2. **WSL 2:** PowerShell **as Administrator**: `wsl --install --no-distribution`, reboot,
   then `wsl --update` and `wsl --version` (needs 2.1.5+).
3. **Cap WSL memory** (optional, recommended with 16 GB RAM): create
   `%UserProfile%\.wslconfig` containing:
   ```ini
   [wsl2]
   memory=6GB
   ```
4. **Install** "Docker Desktop for Windows – AMD64" from docker.com. Keep **"Use WSL 2
   instead of Hyper-V"** checked. Sign out/in when asked.
5. First launch: accept the agreement (Personal plan is free); signing in is optional.
6. **Settings → General → uncheck "Start Docker Desktop when you sign in to your
   computer"** → Apply & restart.
7. Verify in a new terminal: `docker --version` and `docker run --rm hello-world`.
8. Daily: start Docker Desktop before `npx supabase start`. When done: `npx supabase stop`,
   then tray icon → Quit Docker Desktop. The first `supabase start` downloads a few GB of
   images.

## 2. GitHub

Create an empty repo `wardrobe-app`: **no** README, .gitignore or licence. Public is fine
(no secrets are committed) and works as a portfolio link.

## 3. Supabase (hosted = production only)

supabase.com → sign in with GitHub.

1. **New project:** your personal org, Free plan · Name `wardrobe-app` · Database password:
   **Generate**, save it in a password manager (needed for `supabase link`) · Region **South
   Asia (Mumbai)** · other options default.
2. **Project Settings → API Keys:** note the **Project URL** and the **publishable key**
   (`sb_publishable_…`, or "anon public" in older UIs). Never copy the secret/service_role
   key anywhere.
3. **Authentication → Sign In / Providers:** turn **Email off**. Open **Google**, enable it,
   paste the Client ID and secret from step 4, save. Its Callback URL is
   `https://<ref>.supabase.co/auth/v1/callback`.
4. **Authentication → URL Configuration** (after step 5 gives you the Pages URL):
   - Site URL: `https://<pages>.pages.dev`
   - Redirect URLs: `https://<pages>.pages.dev/**` and `https://*.<pages>.pages.dev/**`
     (preview deploys)
   - Remove any `http://localhost…` entry: local development uses the local stack, not this
     project.

A free project pauses after 7 days without activity. Resume it from the dashboard before a
demo (takes about a minute).

## 4. Google Cloud OAuth client

console.cloud.google.com (no billing account needed).

1. Create project `wardrobe-app`.
2. **Google Auth Platform** (older UI: "OAuth consent screen") → Get started: App name
   `Wardrobe` · support email = your Gmail · Audience **External** · contact email = your
   Gmail → Create.
3. **Branding:** Authorized domains → add `<ref>.supabase.co` (and, after step 5,
   `<pages>.pages.dev`). Privacy policy link: `https://<pages>.pages.dev/privacy`. **Don't
   upload a logo** (it triggers brand verification).
4. **Data Access → Add scopes:** `openid`, `.../auth/userinfo.email`,
   `.../auth/userinfo.profile`.
5. **Audience → Test users:** your Gmail and a second Google account (for the RLS check).
6. **Clients → Create client → Web application**, name `wardrobe-app web`:
   - Authorized JavaScript origins: `http://localhost:5173` and (after step 5)
     `https://<pages>.pages.dev`
   - Authorized redirect URIs:
     - `https://<ref>.supabase.co/auth/v1/callback` (hosted)
     - `http://127.0.0.1:54321/auth/v1/callback` (local Supabase)
   - Create, and **copy the client secret immediately** (newer consoles show it only once).
7. **Before sharing with friends** (after the phone checks): Audience → **Publish app**. With only those
   three basic scopes and no logo, no verification review is needed.

Where the Client ID/secret go:

- Hosted: Supabase dashboard → Google provider (step 3.3).
- Local: copy `supabase/.env.example` to **`supabase/.env`** (gitignored) and fill in
  `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`
  (keep `SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED=true`: local Google sign-in is off without
  it). Then `npm run db:stop` and `npm run db:start`. Not the root `.env`: Supabase CLI 3.x
  reads `supabase/.env`, and Vite reads root `.env*` files.

## 5. Cloudflare Pages

dash.cloudflare.com → sign up (free).

1. **Workers & Pages → Create → Pages → Connect to Git** → authorise GitHub → pick the repo.
   (If the screen defaults to Workers, look for the Pages option.)
2. Project name `wardrobe-app` (→ `wardrobe-app.pages.dev`; if taken, pick another and
   update `<pages>` everywhere) · Production branch `main` · Framework preset **React
   (Vite)** · Build command `npm run build` · Build output directory `dist`.
3. **Environment variables** (Production and Preview): `VITE_SUPABASE_URL` =
   `https://<ref>.supabase.co`, `VITE_SUPABASE_PUBLISHABLE_KEY` = the publishable key,
   `NODE_VERSION` = `24`. Set them BEFORE the first deploy: the build stops with an error
   when `VITE_SUPABASE_URL` is missing, because the Content-Security-Policy in `_headers` is
   generated from it.
4. Save and Deploy, then finish Supabase step 3.4 and Google step 4.6 with the Pages URL.

Note: preview deploys use the same (production) Supabase project.

The build installs dev dependencies, including the Supabase CLI's Linux binary (~100 MB from
npm). That's expected; don't set `NPM_CONFIG_OMIT=optional` to skip it, because the bundler
and Tailwind also ship their native parts as optional packages.
