# mystix.games website

Plain files, no build step. Open `index.html` to view it.

- `index.html` Home, `play.html` Play, `contact.html` Contact
- `witches-and-wizards.html` the game page with reviews (`game.js`), `rating.js` the rating box on Play
- `chat.js` the live chat on the game page, its rules are kept outside this repository
- `account.html` Register, Log In and forgotten passwords (`login.js`). `account.js` is on every page: the buttons at the top and the login itself
- `download.html` the locked downloads (`download.js`)
- **Accounts** are the Witches and Wizards ones, in Supabase. The review and download rules (hours, discoveries, stars) are kept outside this repository and in Supabase: a change on the page alone is not enough.
- **Put a file on the Download page:** add a row to the `downloads` table in Supabase: game `witches-and-wizards`, system `windows`, `mac`, `linux`, `android` or `ios`, and an https link. A public link can be shared by anyone who has it.
- `style.css` the look, `site.js` card turning and the contact form
- **Add a game:** copy the game card in `play.html` (marked with a comment), then change its picture, name, line, tags and link.
- **Contact messages** are saved in the `messages` table in Supabase (rules in `.github/server/contact.sql`). To also get them by email, make a free Web3Forms access key for support@mystix.games and paste it into `KEY` in `site.js`.

## Working on v1.30 together
The next version is on the branch `v1.30`. `main` is the live website, so nothing goes there until v1.30 is released.
1. Fetch first, and make your own branch from `v1.30`, for example `v1.30-yourname`.
2. Open a pull request into `v1.30`, not into `main`. Please don't push to `v1.30` or force-push.
3. This repository is public: no keys, passwords, email addresses or private notes.

`.github/server/` holds the database rules (SQL). **Don't run them on the live database:** they are applied once, with the release. New in v1.30: `ranks.sql` (medals), `mx_bots` in `bots.sql` (several bots for one lobby), and 5 more flairs and pictures in `flairs.sql`. The order is flairs, cards, bots, pages, ranks. The rules for the admin check and reviews (`reviews.sql`) and for the live chat (`chat.sql`) are not in this repository, and the others need them.

The scripts in `.github/tools/` make the achievement list, icons and pictures from the game's files. Their paths fit our project folder, so adjust them before running.

## Going live
1. A public repository holds these files, with GitHub Pages on for `main`.
2. In the repository's Settings > Pages, set the custom domain to `mystix.games`. Do this before step 3.
3. Where the domain's DNS is managed, add these and leave every MX, TXT and mail record alone:
   - A records for `@`: 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 (replacing any old A record for `@`)
   - CNAME for `www`: `jessle101.github.io`
4. When GitHub offers it, tick Enforce HTTPS. Steps 3 and 4 can each take up to 24 hours.

Fonts: Rye and Zilla Slab, from Google Fonts (SIL Open Font License).
