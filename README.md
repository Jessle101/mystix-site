# mystix.games website

Plain files, no build step. Open `index.html` to view it.

- `index.html` Home, `play.html` Play, `contact.html` Contact
- `witches-and-wizards.html` the game page with reviews (`game.js`), `rating.js` the rating box on Play
- `chat.js` the live chat on the game page, rules in `../chat.sql`. The top of that file explains removing messages, reading reports, banning and the blocked words
- `account.html` Register, Log In and forgotten passwords (`login.js`). `account.js` is on every page: the buttons at the top and the login itself
- `download.html` the locked downloads (`download.js`)
- **Accounts** are the Witches and Wizards ones, in Supabase. The review and download rules (hours, discoveries, stars) are in `../reviews.sql`, already applied: change them there and in Supabase, not only on the page.
- **Put a file on the Download page:** add a row to the `downloads` table in Supabase: game `witches-and-wizards`, system `windows`, `mac`, `linux`, `android` or `ios`, and an https link. A public link can be shared by anyone who has it.
- `style.css` the look, `site.js` card turning and the contact form
- **Add a game:** copy the game card in `play.html` (marked with a comment), then change its picture, name, line, tags and link.
- **Contact messages** are saved in the `messages` table in Supabase (rules in `../contact.sql`). To also get them by email, make a free Web3Forms access key for support@mystix.games and paste it into `KEY` in `site.js`.

## Going live
1. A public repository holds these files, with GitHub Pages on for `main`.
2. In the repository's Settings > Pages, set the custom domain to `mystix.games`. Do this before step 3.
3. Where the domain's DNS is managed, add these and leave every MX, TXT and mail record alone:
   - A records for `@`: 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 (replacing any old A record for `@`)
   - CNAME for `www`: `jessle101.github.io`
4. When GitHub offers it, tick Enforce HTTPS. Steps 3 and 4 can each take up to 24 hours.

Fonts: Rye and Zilla Slab, from Google Fonts (SIL Open Font License).
