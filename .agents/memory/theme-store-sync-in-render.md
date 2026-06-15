---
name: Theme store sync must happen in render body
description: Why fltapp's BrandingContext mutates theme.ts module stores during render, not in a post-render effect
---

# Theme store sync must happen in the provider render body

`artifacts/fltapp/constants/theme.ts` keeps module-local stores (text-scale,
high-contrast, dark) that the `FontSize`/`Colors` getters resolve against.
`BrandingContext` must push the current values into those stores **synchronously
in its render body** (e.g. `setTextScale(...)`, `setHighContrastStore(...)`,
`setDarkMode(...)`), before returning its children — NOT in a post-render
`useEffect`.

**Why:** `useThemedStyles` factories run during each consumer's render and read
the getters directly. A parent renders before its children, so a render-body
write means children read the fresh values on the *same* commit. If you sync in
a `useEffect` instead, the effect fires *after* children have already rendered
with the old store values, so toggling text size / contrast appears to do
nothing until the next unrelated re-render. An earlier attempt that synced in
effects (plus a `setBrandingState({...prev})` re-render hack) failed review for
exactly this reason. The writes are idempotent assignments with no state updates
or I/O, so doing them in render is safe here.

**How to apply:** Any new theme dimension backed by a module store in `theme.ts`
follows the same pattern — add a setter, call it in the BrandingContext render
body, and add the value to the `useThemedStyles` dependency array so consumers
recompute. Layout tokens (Spacing/BorderRadius/IconSize) are intentionally NOT
scaled; only typography (FontSize) and Colors respond.
