# Changelog

All notable changes to bs2tw are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-27

### Added

- **UI: first-run guide.** The start screen explains the three steps and what does and doesn't
  change, with a **Try it on the demo site** button.
- **UI: overwrite protection.** Converting into a folder that already has files asks first:
  replace an earlier conversion or use a new folder. Folders bs2tw didn't create are never
  replaced. The CLI gets `--replace` for the same fresh start.
- **UI: progress** while converting (file by file) and during the visual check (screenshot by
  screenshot).
- **UI: Open folder and Open in browser** buttons after converting, and **Run visual check**
  as the next step.
- **UI: recent folders**, remembered options, and Enter to convert from any field.
- **Visual check: automatic setup.** Loading screens are detected and waited for, and the
  main pages (the home page and the pages it links to, up to 6) are chosen automatically in
  the UI.

### Changed

- **UI:** less common settings moved under **Advanced options**, each with a plain-language
  explanation; summary cards say what their number means and jump to the matching report
  section; kept class names can show the exact CSS/JS lines; the layout works in narrow windows.

### Security

- Pages of the site being converted are now sandboxed even when opened in their own tab from
  the preview. Before, a script in the converted site could read the UI's session token that way.

## [0.1.0] - 2026-12-27

First release.

### Added

- **Conversion** of Bootstrap 5 sites (HTML, PHP, Blade, Twig, ERB, Handlebars) to inline
  Tailwind CSS v4 utilities.
  - Component classes are mapped by context, for example a column inside a row.
  - Conflicts between classes are resolved the way Bootstrap's `!important` utilities would.
  - Only class attributes are edited. Template code is left byte for byte unchanged.
- **Tailwind theme** generated from the site's `--bs-*` variables, with Bootstrap's colour
  shades, hover colours and contrast text. It also includes a compatibility layer for the
  browser defaults Bootstrap's reboot sets.
- **A small runtime** in place of Bootstrap's JavaScript: collapse and accordion, dropdown,
  modal, offcanvas, tabs, alerts and toasts. A `window.bootstrap` shim fires the usual
  `*.bs.*` events.
- **Theme-friendly site handling.**
  - Bootstrap CSS bundled into a theme's own stylesheets is detected and removed, even when
    autoprefixed or minified.
  - Bootstrap class names that the site's own CSS or JavaScript uses are kept beside the
    Tailwind classes.
  - Third-party folders with their own `package.json` or `bower.json` are skipped.
  - The Tailwind CSS is linked even on pages that never linked `bootstrap.css`.
- **Report** (`bs2tw-report.md` and `.json`) listing anything needing manual work, plus
  the kept classes, removed Bootstrap rules and skipped folders.
- **CLI** commands: `convert`, `build`, `compare` (before/after screenshots with pixel
  diffs) and `ui`.
- **Local web UI** with the report, per-file diffs, side-by-side previews, visual diff and a
  snippet playground. It only accepts connections from this machine and needs a per-session
  token.

[Unreleased]: https://github.com/steveshead/bootstrap_to_tailwind/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/steveshead/bootstrap_to_tailwind/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/steveshead/bootstrap_to_tailwind/releases/tag/v0.1.0
