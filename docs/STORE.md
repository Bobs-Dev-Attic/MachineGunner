# Google Play: release checklist and form answers

Not legal advice: the ⚖ items are for a lawyer to confirm. Status as of 2026-12-09 (v0.60.16).

## Builds (README → Builds)
- Upload the **play** flavour's bundle (`app-play-release.aab`). CI builds and signs it on a
  `v*` tag once the upload-key secrets are set (`ANDROID_UPLOAD_KEYSTORE_B64`,
  `ANDROID_UPLOAD_KEY_PASSWORD`, optionally `ANDROID_UPLOAD_KEY_ALIAS`). Enrol in Play App
  Signing. The Play build has no self-updater, no install permission and makes no network
  requests.
- Package `com.bobsdevattic.machinegunner`, app label "Machine Gunner"; store title to match
  (check stores and trademark registers for the name first).

## Privacy policy
[docs/PRIVACY.md](PRIVACY.md). Publish it at a public URL (e.g. GitHub Pages or the repository
page) and give that URL in Play Console → App content → Privacy policy.

## Data safety form (Play build)
- Does the app collect or share user data? **No.**
- Data is stored on the device only (options, progress, scores) and never transmitted; that is
  not "collection" under Play's definition.
- Encryption in transit / deletion request: not applicable (nothing collected).
- Ads: **no**. In-app purchases: **no**. Account: **none**.

## Content rating (IARC questionnaire): answer honestly
- Category: Game. Violence: **realistic** human violence, **blood**, injured and burning
  soldiers, death screams, bodies; animals (attack dogs) killed. No sexual content, no drugs,
  no gambling, no user interaction or sharing, no location.
- Expect **PEGI 18 / ESRB Mature 17+ / USK 18**. Target audience: **18+ only** (not the
  Families programme). Mention the photosensitivity warning in the store description.

## In-game warnings
- First launch: photosensitivity and violence warning (`#warning`, once); repeated in How to
  play.

## Licences and credits
- Open-source notices: Options → OPEN-SOURCE LICENCES (`public/licenses.txt`, regenerate with
  `node scripts/licenses.mjs` after changing dependencies). The game itself: `LICENSE` (all
  rights reserved).
- ⚖ **AI-generated audio — MiniMax H3 Community License** (research of 2026-12-09, from
  GitHub mirrors of the licence; the Hugging Face original could not be opened from the build
  environment, read it before launch: huggingface.co/MiniMaxAI/MiniMax-H3, `LICENSE` and
  `docs/QA-about-License.md`):
  - **Territory:** the licence is granted for a territory that *excludes the United States,
    the European Union, the United Kingdom and South Korea*, and clause V.4 forbids using,
    distributing or displaying the model's **outputs** outside it. Distributing the game in
    those countries (or generating audio there) appears to need a commercial licence from
    MiniMax (Comfy is its official reseller). **This is the main open legal question for a
    worldwide release.** Options: a commercial licence; replacing the MiniMax-generated audio
    before launch; or excluding those countries in Play Console.
  - Commercial use is otherwise allowed below US$20M yearly revenue.
  - Attribution: commercial products are to display "MiniMax H3" (done in the sound credits
    and the licences screen).
  - Acceptable-use policy: disclose machine-generated content (done, same places); no
    impersonation of real people's voices; "use for military purposes" (read as actual
    military use, not a war game, but confirm).
  - Qwen3-VL text encoder: Apache-2.0, nothing on outputs. ComfyUI: GPL-3.0, doesn't extend
    to generated audio.
- Old BBC / YouTube audio: gone from the game since v0.60.4; the 49 GitHub releases that
  contained it (v0.48.1–v0.60.3) are listed for deletion in REVIEW.md (P0-1); the files remain
  in git history.

## Trademarks
- "Jeep" is a registered trademark: the game says "scout car" since v0.60.16 (file names inside
  the app are not player-facing).
