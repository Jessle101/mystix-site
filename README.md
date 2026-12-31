# mystix.games website

Plain files, no build step. Open `index.html` to view it.

- `index.html` Home, `play.html` Play, `contact.html` Contact
- `witches-and-wizards.html` the game page with reviews (`game.js`), `rating.js` the rating box on Play
- `chat.js` the live chat on the game page, its rules are kept outside this repository
- `account.html` Register, Log In and forgotten passwords (`login.js`). `account.js` is on every page: the buttons at the top and the login itself
- `vip.html` the four VIP goals (`vip.js`); `download.html` only forwards there
- **Accounts** are the Witches and Wizards ones, in Supabase. The review and VIP rules are kept outside this repository and in Supabase: a change on the page alone is not enough.
- `style.css` the look, `site.js` card turning and the contact form
- **Add a game:** copy the game card in `play.html` (marked with a comment), then change its picture, name, line, tags and link.
- **Contact messages** are saved in the `messages` table in Supabase (rules in `.github/server/contact.sql`). To also get them by email, make a free Web3Forms access key for support@mystix.games and paste it into `KEY` in `site.js`.

- **Name colours** come from the game's save, and a choice on the profile page is kept in `inks` (`names.sql`). Without those rules on the server the pages work as before, only without colours.
- **Status circles and one log-in at a time:** `mx_sit` in `presence.sql`, called about twice a minute by `account.js` and the game.

## Change notes
`.github/CHANGES.md` says what changed in every version, backend included. Add to it with every update.

## Database rules
`.github/server/` holds the database rules (SQL) that are live. Don't run them on the live database without checking first. `.github/tools/` holds the scripts that make the achievement list, icons and pictures from the game's files.

## Going live
1. A public repository holds these files, with GitHub Pages on for `main`.
2. In the repository's Settings > Pages, set the custom domain to `mystix.games`. Do this before step 3.
3. Where the domain's DNS is managed, add these and leave every MX, TXT and mail record alone:
   - A records for `@`: 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 (replacing any old A record for `@`)
   - CNAME for `www`: `jessle101.github.io`
4. When GitHub offers it, tick Enforce HTTPS. Steps 3 and 4 can each take up to 24 hours.

Fonts: Rye and Zilla Slab, from Google Fonts (SIL Open Font License).
