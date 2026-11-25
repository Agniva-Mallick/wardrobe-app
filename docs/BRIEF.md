# Product brief (original, 2026-11-25)

> This is the kickoff brief as written by the project owner. Changes agreed after it
> are in [PLAN.md](PLAN.md); **where the two differ, PLAN.md wins.**

## The product

A mobile-first app (installable PWA first, Play Store later) where people **digitise their
wardrobe and get outfit suggestions for real occasions**, built for Indian closets and
Indian occasions.

Target users: Indian college students and young professionals, any gender.

What makes it different from existing apps (Alta, Whering, Acloset, Indyx):

1. **Indian occasions and clothes are first-class:** kurtas, sarees, sherwanis and lehengas;
   haldi, mehendi, sangeet, Durga Puja, Diwali, college fests and interviews.
2. **Setup takes almost no effort.** Most wardrobe apps lose users during setup, so adding
   clothes must be fast.
3. **It tracks the real-life state of each item.** It knows what's in the laundry, at the
   istriwala, or lent to a friend, and never suggests those.
4. **It avoids repeats.** It remembers what you wore and to which occasion.
5. Later: shopping that builds on what you already own, a friends layer, and a learned
   ranking model.

## Phase 1: the MVP

### 1. Auth and profile

- Google sign-in through Supabase Auth. **No phone OTP** (SMS costs money).
- Profile fields: display name, city (geocoded to lat/lon for weather), optional style
  preferences.

### 2. Closet

- **Add one item:** camera or gallery → photo pipeline → quick tagging form → save.
- **Bulk add:** pick many photos at once, then tag each with a fast card UI (one card per
  item, big tap targets, smart defaults, "next" to move on). Goal: ~30 items in under
  10 minutes.
- **Item fields:** category, subcategory, colours (auto-detected, editable), pattern, fabric,
  style family (western / ethnic / fusion), formality (1–5), warmth (1–3), occasion tags,
  favourite.
- Closet grid with filters (category, colour, status, style family), plus item detail, edit
  and delete.
- **Status per item:** `clean | in_laundry | at_ironing | lent | stored` (stored =
  off-season). Changing status takes one tap.
- **Wash cycle:** each item has a `wears_before_wash` default by category (t-shirt 1, shirt 1,
  jeans 4, jacket 8, …; in config). When an item reaches its limit after being worn, ask
  whether to move it to laundry.

### 3. Photo pipeline (client-side, free, private)

- Resize the longest side and make a 256px thumbnail; encode as WebP. _(Sizes changed, see
  PLAN.md.)_
- Re-encode through canvas so **EXIF data, including GPS, is stripped** (privacy
  requirement).
- Detect colours on the device: downsample, k-means, ignore near-background pixels, map to a
  fixed list of ~20 named colours (black, white, grey, navy, blue, sky blue, red, maroon,
  pink, orange, mustard, yellow, olive, green, teal, purple, brown, beige, cream, denim).
  The user can correct it.
- Upload to a **private** Supabase Storage bucket at `{user_id}/{item_id}.webp`, served
  through signed URLs.
- Storage behind a `PhotoStore` interface so the backend can change without touching the UI.
- Background removal is Phase 2. Don't build it now.

### 4. Outfit engine v1 (rule-based, pure TypeScript)

A standalone module in `src/engine/` with no UI or Supabase imports, fully unit-tested with
Vitest, all weights and thresholds in a config file.

- **Inputs:** occasion, date, weather for that date, the user's items, wear history,
  preferences.
- **Templates:** `[top, bottom, footwear]`, `[one-piece or ethnic set, footwear]`, plus an
  optional layer when cold, plus an optional accessory.
- **Hard filters:** only `clean` items; the occasion's formality range and allowed style
  families; weather rules (no heavy/warm items when hot, no suede when rain is likely, add a
  layer below the configured temperature).
- **Scoring** (each component 0–1, weighted):
  - Colour harmony: neutrals (black, white, grey, navy, beige, cream, denim) go with
    anything; at most one bold pattern; reward analogous or complementary hues.
  - Closeness of formality to the occasion's target.
  - Weather/fabric fit: cotton and linen when hot and humid.
  - Freshness: penalise recently worn items, especially those worn to the same occasion type
    within N days.
  - User preference: favourites and past likes.
- **Output:** top 3 outfits, diversified so no two share more than one item, each with 2–3
  short reasons ("Navy kurta + white churidar: neutral base, cotton for 32°C humidity, not
  worn in 3 weeks").
- **Occasion config** (editable), each with formality range, allowed style families and
  preferred templates: college/class, office, interview, casual hangout, date, party, college
  fest, gym, travel, home puja/family function, wedding functions (haldi, mehendi, sangeet,
  ceremony, reception), festivals (Durga Puja, Diwali, Eid, Holi, Christmas, other).
- **Log every suggestion** to `suggestion_events` with feature values, score, rank and the
  user's action (`shown | worn | liked | skipped`), for training a ranking model later.

### 5. Screens (mobile-first, bottom tab nav)

- **Today:** pick an occasion (default "college") → weather card → 3 outfit suggestions →
  "Wore it" / 👍 / Skip / "Shuffle".
- **Closet:** grid, filters, add and bulk add, item detail.
- **Plan:** pick a date and occasion → suggestions → save a planned outfit; list upcoming
  events.
- **Profile:** city, preferences, sign out, closet stats (most/least worn, "not worn in 60+
  days"; stretch).

"Wore it" logs the wear, updates `last_worn_at`, `wear_count` and `wears_since_wash`, and
triggers the wash-cycle prompt.

### 6. Weather

- Open-Meteo forecast and geocoding (free, no key) behind a `WeatherProvider` interface.
- Open-Meteo's free API is for non-commercial use: switch providers before monetising.

## Later phases (design so these fit)

- **Phase 2, effortless setup:** on-device background removal and auto-tagging (category,
  fabric, pattern). **Never send user photos to free-tier LLM APIs that may use inputs for
  training or human review**; prefer open-source on-device models. Also: import from
  order-confirmation emails; capture items from daily outfit selfies.
- **Phase 3, closet-aware shopping:** gap analysis ("a white sneaker unlocks 9 new outfits"),
  affiliate product suggestions (Amazon, Flipkart, networks covering Myntra/Ajio), "share a
  product link → do I own something similar, how many outfits would it unlock?". **No
  scraping.**
- **Phase 4, friends:** lend/borrow, event groups with dress-code coordination, "which one?"
  polls.
- **Phase 5:** learned ranking model trained on `suggestion_events`; Play Store via TWA.

## Tech stack (free tiers only)

| Layer         | Choice                                          | Notes                                                                          |
| ------------- | ----------------------------------------------- | ------------------------------------------------------------------------------ |
| Frontend      | React + TypeScript (strict) + Vite              |                                                                                |
| Styling       | Tailwind CSS                                    | mobile-first, accessible                                                       |
| PWA           | vite-plugin-pwa                                 | manifest, icons, offline shell, installable on Android and iOS                 |
| Data fetching | TanStack Query                                  |                                                                                |
| Routing       | React Router                                    |                                                                                |
| Backend       | Supabase: Postgres, Auth (Google), Storage, RLS | Edge Functions only if logic must run on the server                            |
| Migrations    | Supabase CLI, SQL in `supabase/migrations/`     |                                                                                |
| Hosting       | **Cloudflare Pages**                            | **Not Vercel:** Hobby plan forbids commercial use; we'll add affiliate revenue |
| Tests         | Vitest (engine and utils)                       |                                                                                |
| Code quality  | ESLint + Prettier                               |                                                                                |

## Starting data model (refined in PLAN.md)

- `profiles`: id (= auth user id), display_name, city, lat, lon, style_prefs jsonb, timestamps
- `items`: id, user_id, name, category, subcategory, colors text[], color_hex text[], pattern,
  fabric, style_family, formality, warmth, occasion_tags text[], status, wears_before_wash,
  wears_since_wash, wear_count, last_worn_at, favorite, photo_path, thumb_path, timestamps
- `outfits` + `outfit_items` (outfit_id, item_id, role)
- `wear_logs` (id, user_id, outfit_id nullable, worn_on, occasion, note) + `wear_log_items`
- `planned_events`: id, user_id, date, occasion, title, outfit_id nullable, note
- `suggestion_events`: id, user_id, created_at, occasion, weather jsonb, item_ids uuid[],
  features jsonb, score, rank, action

Categories cover men's and women's Indian and western wear without assuming gender:

- **Topwear:** shirt, t-shirt, polo, top, blouse, kurta, kurti
- **Bottomwear:** jeans, trousers, chinos, shorts, skirt, palazzo, churidar, pyjama, dhoti
- **One-piece / sets:** dress, jumpsuit, saree, lehenga set, salwar suit, kurta set, sherwani
- **Layers:** jacket, blazer, hoodie, sweater, Nehru jacket, shawl
- **Footwear:** sneakers, formal shoes, loafers, sandals, kolhapuri, juttis, heels, slippers
- **Accessories:** watch, belt, bag, cap, sunglasses, jewellery

**Row Level Security on every table:** users read and write only their own rows. The service
role key never appears in frontend code. Commit `.env.example`; never commit real keys.

Include demo data (~30 items) so the engine and UI can be tested without real photos.

## Phase 1 is done when

I can sign in with Google on my phone and install the app to my home screen. I can add 30
items in about 10 minutes using bulk add. I get 3 sensible outfits for "college tomorrow" and
for "sangeet on Saturday", with reasons. When I tap "Wore it", that shirt isn't suggested
again tomorrow, and items in the laundry never show up. Everything is deployed at a public
URL and runs entirely on free tiers.
