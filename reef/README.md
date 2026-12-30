# The reef: break the fish

<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="../assets/readme/reef-dark-phone.svg">
  <source media="(max-width: 600px)" srcset="../assets/readme/reef-light-phone.svg">
  <source media="(prefers-color-scheme: dark)" srcset="../assets/readme/reef-dark.svg">
  <img alt="The board: every page in the reef as a level, with its calls and tokens, and an empty one for yours" src="../assets/readme/reef-light.svg" width="100%">
</picture>

Every folder here is one small web page that once beat a browser agent, or could. pilotfish has to get through all of
them, in a real Chrome, on every pull request.

**Found a page pilotfish cannot handle? That is a catch, and we want it.** Send it, and it stays here with your name on it.

## Send a catch

1. Copy the difficult part of the page into `reef/<short-name>/page.html`. Strip it down to what makes it hard, use
   made-up names and text, and keep it self-contained: no network, no real site's name, logo or data.
2. Add `reef/<short-name>/case.json`:

   ```json
   {
     "title": "The button lives in a shadow root",
     "by": "your-github-login",
     "why": "One sentence on what makes it hard.",
     "steps": [{ "click": "Add to basket" }],
     "expect": "Basket: 1 item"
   }
   ```

   A step is `{ "click": "<visible name>" }` or `{ "type": "<field label>", "text": "<what to type>" }`. `expect` is text
   the page shows only when every step worked.
3. Run `npm run reef`. If it fails, you have a catch: open the pull request as it is, and say that it fails.
   You do not have to fix it. If you can, even better.

No time for a pull request? [Open a "Break the fish" issue](https://github.com/gAI-ventures/pilotfish-ai/issues/new?template=break-the-fish.yml).

## Ranks

<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="../assets/readme/ranks-dark-phone.svg">
  <source media="(max-width: 600px)" srcset="../assets/readme/ranks-light-phone.svg">
  <source media="(prefers-color-scheme: dark)" srcset="../assets/readme/ranks-dark.svg">
  <img alt="Remora, Reef scout, Navigator, Pilot" src="../assets/readme/ranks-light.svg" width="100%">
</picture>

| Rank | How |
| --- | --- |
| Remora | Your first merged pull request, of any kind. |
| Reef scout | A page of yours in the reef. |
| Navigator | You fixed something a page in the reef caught. |
| Pilot | Three catches or fixes in the reef, or a page made cheaper on the [scoreboard](../docs/SCOREBOARD.md) with nothing broken. |

Ranks count problems found and solved, not pull requests. Splitting one change into five earns nothing extra. A
maintainer adds yours to [CONTRIBUTORS.md](../CONTRIBUTORS.md) when your pull request is merged.
