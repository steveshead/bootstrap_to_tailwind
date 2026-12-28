## What this changes

<!-- One fix or feature per pull request. Link the issue it addresses, e.g. "Fixes #12". -->

## Before and after

<!-- For conversion changes: the Bootstrap snippet you tested, and the Tailwind output before and after. -->

```html
<!-- Bootstrap input -->
```

```html
<!-- Output before -->
```

```html
<!-- Output after -->
```

## Visual check

<!-- For changes that can affect layout or colours, paste the results of:
       npm run demo
       node bin/bs2tw.js compare examples/demo-site examples/demo-site-tw
     Say if any page moves by more than a small fraction of a percent. -->

## Checklist

- [ ] Added or updated tests (`test/convert.test.js`, `test/project.test.js` or `test/runtime.test.js`)
- [ ] `npm test` passes
- [ ] Template code (PHP, Blade, Twig, …) is still left byte for byte unchanged
- [ ] Updated the README if behaviour or options changed
- [ ] Added a line under **Unreleased** in `CHANGELOG.md` for user-visible changes
