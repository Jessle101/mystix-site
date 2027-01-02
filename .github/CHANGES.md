# Website change notes

Newest first. For both developers and both Claudes: add an entry with every update, backend included. The website shares its version name with the game (`witches-and-wizards`, notes in `CHANGELOG.md` on the version's branch). No page shows a version number.

## Version 1.61, patch (2 January 2027), website only: terms at sign-up

- **`login.js` (`?v=1.614`):** the paragraph about multiplayer bots is gone from sign-up. `AGREE` takes its place in `register` and `newcomer` (Google, Discord and GitHub): a box that starts unticked, with links to the terms and the privacy policy. Unticked, the form stops with `UNREAD` before anything is sent. Only the page checks it, the server does not, and nothing is stored. The bots setting in profiles is unchanged.
- **`privacy.html` and `terms.html`:** the privacy policy says that bots can use a player's username, picture and flair, and both say that they can change at any time. New date.
- **Way back:** `main` at `305217b`, with a new `?v=`.

## Version 1.61, patch (2 January 2027), website only: layout of the account pages

- **PC, from 900px:** Register and Log In put the form on the left and Google, Discord and GitHub on the right. Register has two fields to a row. A player's own profile and a public profile have two columns, except a public one with no achievements yet.
- **Phone, up to 700px:** the account cards are tighter, and the three log-in buttons share one row.
- **`login.js` (`?v=1.613`):** `lay(look)` sets the card's class: `split`, `split reg` or `two`. `screen` takes it as its last argument. `profile` and `player` sort their parts into `.l1`, `.l2` and `.r`. The buttons of `ways` now go before `#oops`. What the forms check and send is unchanged.
- **`style.css` (`?v=1.613` on every page):** the block at the end. No database or game change.
- **Other pages:** Play, Leaderboard, VIP and Contact already used the space well, so they are as they were.
- **Not tested:** a real log-in, a real phone. Profiles were checked with made-up data only. **Way back:** `main` at `0a780fb`, with a new `?v=`.

## Version 1.61, patch (2 January 2027), with game build 138: public profiles

- **`login.js` (`?v=1.611`), `player`:** no Global Chat comments on a public profile, and a "View all" button after the last achievement. **Database:** migration `v161_profile` (`mx_page` in `pages.sql`: `chat` is gone, `all` is new). **Way back:** `main` at `8b4a69f`.

## Version 1.51, patch (1 January 2027), with game build 133: add Google, Discord and GitHub to an account

- **Profile:** "Add Google log-in" and so on, for every account (`link`, `linked` in `login.js`, `?v=1.513`). It starts only from a live log-in. Supabase refuses one that another player has (`identity_already_exists`). The game's profile points here.
- **Database:** migration `v151_link` (`mx_login` and `mx_no_join` in `login.sql`). **Supabase setting:** Allow manual linking is on.
- **Not tested:** a real Google, Discord or GitHub being added. **Way back:** turn Allow manual linking off, `main` at `759658a`.

## Version 1.51, patch (1 January 2027), with game build 131: log-in and accounts

Branch `v1.51`. The game has the same changes, see the top of `CHANGELOG.md` on its `v1.51` branch.

- **Database:** migration `v151_login` = `.github/server/login.sql`. `ww_finish` takes a username only, `mx_login` says if the account has a password, `mx_friends` and `mx_friend` need a date of birth, and `mx_no_join` lets the real owner of an address in when a sign-up with it was never verified.
- **Supabase settings:** Confirm email is on. The template "Magic link or OTP" holds the 6-digit code.
- **`login.js`:** `newcomer` asks for a username only. `ways` shows "Add email and password" on a profile without a password, `addLogin`, `moved` and `added` do it after the code. `born` goes back to the friends page when it came from there.
- **`friends.js`:** asks for the date of birth first.
- **Cache:** `login.js?v=1.512`, `friends.js?v=1.512`.
- **Way back:** `main` at `3bfc7ea`, with Confirm email off again.

## Version 1.51 (1 January 2027), with game build 127

Branch `v1.51`. The game's own changes are at the top of `CHANGELOG.md` on its `v1.51` branch.

- **Profile, favorite runes:** Afraid is gone from the game, so it is gone from the list in `login.js` too. A profile that had it picked just shows the others. `login.js?v=1.51` in `account.html`.
- **Checked, nothing else to change:** no page names a card, class, relic or rune that changed, and there are no new achievements.
- **Words:** the game calls permanent effects Enchantments now. No page used the old words.
- **Save fields:** a run can have `adapt`, `adapted`, `ench` and `enchOwn`, and a card `vampiric`. The fields that `mx_stats` and `mx_ach` read kept their meaning.
- **Database:** no change.
- **Way back:** `main` at `a69903d`.

## Version 1.50 (1 January 2027), with game build 126

Branch `v1.50-new`. The game's own changes are in `CHANGELOG.md` on its `v1.50-new` branch (on top of builds 123 to 125, Versions 1.48 and 1.49, which needed nothing here).

- **Checked, nothing to change on the pages:** no page names a card, a class or a family, and there are no new achievements. "Beat a final boss with every class" (`jackofalltrades` in `ach.js`) counts one class more in the game, with the same words and the same id.
- **Classes:** the save key `necromancer` is the class "I'm a Fun Guy" now, and the new Necromancer is `lich`. A page that ever shows class names has to use these keys. Records in the save stay with their key.
- **New in the game only:** Mythix runes, permanent effects and a training, and champion buildings and spells. Nothing here lists them.
- **Save fields:** a Necromancer's run has a new list, `run.grave`. Cards can have `lastlaugh`, `adopted`, `boomerang`, `gilded` and `soulmates`, and a run `flung`, `tossed` and `souls`. The fields that `mx_stats` and `mx_ach` read kept their meaning.
- **Database:** no change.
- **Way back:** `main` at `a3255d2`.

## Version 1.47 (31 December 2026), with game build 120

Branch `v1.47`. The game's own changes are in `CHANGELOG.md` on its `v1.47` branch.

- **Text:** Mystic items are called Mythix in the game now, so "Myth Confirmed" in `ach.js` says "Mythix bonus". The ids are the same.
- **Cache:** `ach.js?v=1.47` in `account.html` and `leaderboard.html`.
- **Checked, nothing to change:** no page names a card, class or Commander that was renamed. No new achievements, and the save fields the website reads (`mx_stats`, `mx_ach`) kept their meaning. The new class shows up by itself in anything read from the save.
- **Database:** no change.
- **Pictures:** `witch.png` and `wizard.png` are the website's own pair and stay as they are. The game's title screen has new ones.
- **Way back:** `main` at `027ba78`.

## Version 1.46 (31 December 2026), with game build 119

The version called 1.50 until now. Branch `v1.46`.

- **Achievements:** `ach.js` has all 66 now. Game build 116 added 11 that were missing here. A public profile that lists an achievement `ach.js` doesn't know stops while drawing (`medal()` in `login.js` reads `ACH[id][0]`), so this list must follow the game's `reference/achievements.json` with every update.
- **Icons:** those 11 use icons that were in `ach/` already. `.github/tools/make_ach.py` draws their own from the game; it needs Playwright and Chromium.
- **Text:** "Too Close" says Main Castle, as in the game.
- **Database:** `mx_ach_rank` in `.github/server/pages.sql` lists the 11 new ids, so they count on the leaderboard and sort by difficulty. The live database gets it as migration `v146_achievements`; see the list of migrations in Supabase to check that it ran. Until then the pages work, and the new ones only don't count there. Counts are refreshed when a player saves.
- **Cache:** `ach.js?v=1.46` in `account.html` and `leaderboard.html`. Raise `?v=` on every page that loads a file you change.
- **Way back:** `main` at `2446ce6`.

## 30 December 2026, between 1.36 and 1.46

- Full screen sits left of "Download this Game", centered under the game, with a download icon (`2446ce6`).
- Google, Discord and GitHub log-in: the buttons show for each provider that is on in Supabase (`login.js`), with logos. New people give a name and date of birth first (`ww_finish` in `oauth.sql`). An account with a password keeps using its password.
- Privacy policy and terms pages, social links in every footer.
- Status line on public profiles, and log-out after a day without activity (`mx_line`, `mx_sit`).

## Version 1.36 (30 December 2026)

- Friends, direct messages, Global Chat, admin page, search, status circles, one website log-in and one game at a time, VIP by itself, Download this Game for everyone.
- Database files: `names.sql`, `social.sql`, `presence.sql`, `oauth.sql`, `search.sql`, `flairs.sql`. Migrations `v136_names`, `v136_social`, `site_search`, `admins_earn_vip_flair`, `v136_presence`, `v136_oauth`, `v136_profile_line`.
