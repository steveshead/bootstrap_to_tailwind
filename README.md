# bs2tw — Bootstrap 5 → Tailwind CSS v4

[![Tests](https://github.com/steveshead/bootstrap_to_tailwind/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/steveshead/bootstrap_to_tailwind/actions/workflows/test.yml)

Converts a Bootstrap 5 website (HTML, PHP, Blade, Twig, …) to Tailwind CSS v4: class attributes
are rewritten to Tailwind utilities, a matching Tailwind theme is generated, and Bootstrap's
JavaScript is replaced by a small runtime.

```sh
npm install
npm run ui                                         # opens the converter in your browser
node bin/bs2tw.js convert path/to/site --build      # or from the command line: writes path/to/site-tw
node bin/bs2tw.js compare path/to/site path/to/site-tw   # visual before/after diff
```

## The UI

`npm run ui` (or `bs2tw ui --port 4321`) starts a local server on 127.0.0.1 and opens your browser.
Nothing is uploaded anywhere.

- **Convert a site:** choose a folder (type a path, use Browse…, or pick a recent one) and
  convert. The defaults suit most sites; the less common settings are under **Advanced options**,
  each explained in a line. Progress is shown file by file. If the output folder already holds
  files, you're asked first: replace an earlier conversion, or write to a new folder. bs2tw
  never replaces a folder it didn't create. Afterwards:
  - **Open folder** / **Open in browser** take you straight to the converted site.
  - **Report:** what needs manual work. The summary cards jump to the matching section, and
    locations open the file diff at that line.
  - **Files:** a line-by-line diff of each file, with changed classes highlighted.
  - **Side-by-side preview:** the original and converted pages, live, at phone, tablet or
    full width.
  - **Visual diff:** screenshots of the main pages (the home page and pages it links to) in
    Chrome, with every changed pixel highlighted. Loading screens are waited for automatically.
    For PHP sites, run both versions on local servers and compare their addresses.
- **Try a snippet:** paste Bootstrap markup and get the Tailwind version as you type, with
  interactive previews of both.
- **First time?** The start screen explains the three steps and has a **Try it on the demo
  site** button.

The server only accepts requests addressed to localhost, and every API call needs a token
generated for that session. Pages of the site being converted, whether in a preview frame or
opened in their own tab, are served with a sandbox policy, so their scripts can't read the UI
or reach the API.

The demo (`npm run demo`) converts `examples/demo-site`. Its pages match the Bootstrap
original to within ~0.25% of pixels at 375 / 768 / 1280px.

## What it does

- **Rewrites only class attributes.** Formatting, comments and template code are kept as they
  were. PHP/Blade/Twig/ERB code is masked before parsing, so `<?= $x ?>` inside a class is left
  untouched and listed in the report.
- **Converts utilities and components.** Spacing (Bootstrap `3` = 1rem → Tailwind `4`), display,
  flex, colors, borders, the grid (gutters, `row-cols`, offsets), buttons, forms (floating labels,
  input groups, validation), cards, tables, alerts, badges, list groups, nav/tabs/pills, the
  navbar (it follows the `navbar-expand-*` breakpoint), dropdowns, modals, offcanvas, accordion,
  breadcrumb, pagination, progress, spinners and toasts.
- **Takes context into account:** button size inside `btn-group-sm`, children of a `.row`,
  dark navbars, `form-floating` labels, and so on.
- **Follows Bootstrap's precedence.** Bootstrap utilities are `!important`, so
  `card-body p-0` gives `p-0`: the overridden class is dropped instead of relying on CSS order.
- **Generates a Tailwind theme from Bootstrap:** its breakpoints (576/768/992/1200/1400),
  theme colors with their derived hover/active/subtle shades, and the type scale. It picks up
  `--bs-*` overrides from your site's CSS.
- **Adds a reboot compatibility layer**, so unclassed `h1`, `p`, `ul`, `a`, `table` and form
  elements look as they did under Bootstrap.
- **Keeps JavaScript working.** State classes (`active`, `show`, `collapsed`) stay in the markup
  and are styled with variants like `[&.active]:bg-primary`. `bs2tw.js` handles the
  `data-bs-*` attributes (collapse, dropdown, modal, tabs, offcanvas, alerts, toasts), fires
  Bootstrap's events (`shown.bs.modal`, …) and provides `window.bootstrap`.
- **Writes a report** (`bs2tw-report.md`) of what still needs manual work: unmapped classes,
  template expressions, carousels/tooltips/popovers, and selectors in your own CSS/JS that use
  classes which were removed.

## Options

| Flag | |
|---|---|
| `--out <dir>` | Output folder (default `<site>-tw`). The source is never modified. |
| `--build` | Compile `bs2tw/bs2tw.css` with Tailwind. Later: `bs2tw build <dir>`. |
| `--keep-classes` | Keep Bootstrap component class names next to the Tailwind ones, for your own CSS/JS that targets `.card`, `.btn`, … |
| `--asset-url /assets/bs2tw` | Link the CSS/JS by absolute URL instead of relative paths. Useful when PHP partials are included from different folders. |
| `--no-reboot` | Leave out the reboot compatibility layer. |
| `--exclude a,b` | Extra folders to copy unchanged. Folders with their own `package.json`/`bower.json` are skipped automatically. |
| `--replace` | If `--out` holds an earlier conversion, delete it first so no old files remain. Refused for folders bs2tw didn't create. |

`compare` takes two folders of `.html` files or two URLs (for PHP, run both versions on local
servers and use `--pages index.php,about.php`). It uses your installed Chrome and waits for
loading screens automatically; `--wait <ms>` adds a fixed delay for other intro animations.

## Not converted (flagged in the report)

Carousel, tooltips/popovers (they need a positioning library), scrollspy, site-wide
`data-bs-theme="dark"`, and class names built at runtime by template code or JavaScript.

## Tests

`npm test` runs the converter unit tests, plus browser tests that convert the demo site and
click through its tabs, dropdown, modal, accordion, mobile navbar and alerts.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT — see [LICENSE](LICENSE).
