# Contributing to bs2tw

Thanks for helping. Bug reports with a small HTML sample are the most useful contribution of all.

Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Reporting a conversion problem

Open an issue with:

- the Bootstrap markup (the smallest snippet that shows the problem; the UI's
  **Try a snippet** tab is a quick way to find it),
- what bs2tw produced and what you expected,
- for visual differences, a screenshot from the UI's **Visual diff** tab or from `bs2tw compare`.

Please don't attach a commercial theme's files; a snippet is enough.

## Setup

Requires Node 22 or later, and Google Chrome for the browser tests and visual comparisons.

```sh
git clone https://github.com/steveshead/bootstrap_to_tailwind.git
cd bootstrap_to_tailwind
npm install
npm test
```

Useful scripts:

| Command | What it does |
|---|---|
| `npm test` | Unit, project and browser tests (`node --test`) |
| `npm run demo` | Converts `examples/demo-site` into `examples/demo-site-tw` and builds the CSS |
| `npm run ui` | Starts the local UI |

## Where things live

| Path | Responsibility |
|---|---|
| `src/maps/utilities.js` | Bootstrap utility classes → Tailwind (`STATIC` map, spacing, responsive infixes) |
| `src/maps/components.js` | Component classes, mapped by context (`grid`, `buttons`, `forms`, `tables`, `cards`, `navs`, `dropdowns`, `overlays`, `misc`) |
| `src/classify.js` | Conflict resolution that mimics Bootstrap's `!important` utilities |
| `src/convert.js` | Rewrites one document; template code (PHP, Blade, Twig, …) is masked and never edited |
| `src/theme.js` | Tailwind `@theme` from the site's `--bs-*` variables, plus the reboot compatibility layer |
| `src/index.js` | Whole-site conversion: vendor folders, embedded Bootstrap CSS, CSS build, report |
| `src/runtime/bs2tw.js` | Small replacement for Bootstrap's JavaScript |
| `src/server.js`, `src/ui/` | Local UI |

## Making a change

1. **Add a failing test first.** Mapping fixes go in `test/convert.test.js` (assert on the
   classes produced); site-level behaviour in `test/project.test.js`; runtime behaviour in
   `test/runtime.test.js`.
2. **Match Bootstrap's rendering, not just its intent.** Tailwind utilities often set extra
   properties (for example, `text-sm` also sets line-height). Use an arbitrary value when the
   named utility differs from Bootstrap's CSS.
3. **Check visually** when a change affects layout or colours:

   ```sh
   npm run demo
   node bin/bs2tw.js compare examples/demo-site examples/demo-site-tw
   ```

   The demo pages currently differ by well under 1% of pixels at every width; keep it that way,
   and say in the pull request if a change moves those numbers.
4. **Never edit template code.** Only class attribute values are changed, by source offset, so
   PHP/Blade/Twig expressions survive byte for byte. Add a test if your change touches parsing.

## Pull requests

- Keep each pull request to one fix or feature, with its tests.
- `npm test` must pass; CI runs it on Node 22 and 24.
- Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md) for anything users will notice.
- Describe the before and after, ideally with the Bootstrap snippet you tested.

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
