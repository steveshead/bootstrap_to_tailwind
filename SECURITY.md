# Security policy

## Supported versions

bs2tw is pre-1.0. Security fixes are made on the `main` branch only; please make sure you can
reproduce a problem there before reporting it.

## Reporting a vulnerability

Please **don't open a public issue** for a security problem.

Report it privately through GitHub instead: open the repository's **Security** tab and choose
**Report a vulnerability**. Include what an attacker could do, the steps to reproduce it, and the
bs2tw commit you tested (`git rev-parse --short HEAD`).

You can expect an acknowledgement within a week. Once a fix is ready, it will be released on
`main` and the advisory published, crediting you unless you'd rather not be named.

## What's in scope

bs2tw reads websites from disk and writes converted copies. The parts most worth scrutiny:

- **The local UI (`bs2tw ui`).** It is meant to be reachable only from your own machine. It binds
  to 127.0.0.1, rejects requests whose `Host` header isn't localhost (against DNS rebinding),
  requires a per-session token on every API call, and refuses to serve files outside the site and
  output folders. The converted site's pages are served with a Content-Security-Policy sandbox,
  so whether shown in a preview frame or opened in their own tab, their scripts get no origin of
  their own and can't read the UI. A way around any of these, for example a web page you visit
  reading your files through the UI, is a vulnerability.
- **Conversion.** Converting a site must only change class attributes in the output copy. Writing
  outside the chosen output folder, changing the source folder, or executing code from the site
  being converted is a vulnerability.
- **The runtime (`bs2tw.js`)** that replaces Bootstrap's JavaScript in converted pages, for
  example if it turns page content into executable script.

## Out of scope

- **`bs2tw compare` and the Visual diff tab run the site's own JavaScript** in Chrome to take
  screenshots, the same as opening the pages in a browser. Only compare sites you trust.
- The UI's folder browser can list any folder your user account can read. This is by design and
  needs the session token, which only the UI page has. Likewise, "Open folder" opens only the
  current conversion's output folder.
- Vulnerabilities in the websites you convert, or in Bootstrap, Tailwind CSS and other
  dependencies themselves. Report those to their projects; do tell us if bs2tw makes one worse.
