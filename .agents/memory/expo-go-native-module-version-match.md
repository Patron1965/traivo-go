---
name: Expo Go requires JS deps to match the SDK's bundled native versions
description: Why native-backed packages crash in Expo Go when their JS version drifts from expo/bundledNativeModules.json, and how to fix.
---

# Expo Go native-module version matching

Expo Go ships a FIXED set of compiled native modules for its SDK. A JS package
that is a different **major** version than the one Expo Go bundles can reference a
native view/module the runtime doesn't register → runtime crash, even though
`tsc` and Metro bundling both pass.

**Tell:** a red-screen `Invariant Violation: View config not found for component
'<X>'` (or a missing-native-module error) on the device, while dev typecheck and
bundling are clean. It bites in **Expo Go specifically** — a custom dev/EAS build
compiles the JS package's own native code, so the mismatch wouldn't appear there.

**Concrete case:** `@shopify/flash-list` v1 used a native `AutoLayoutView`; v2 is
a native rewrite that removed it. SDK 54's Expo Go bundles flash-list 2.0.2, so a
v1 (1.7.3) JS bundle crashed with "View config not found for component
AutoLayoutView". Fix = upgrade JS to the bundled version and drop
`estimatedItemSize` (v2 auto-measures; the prop is gone).

**Source of truth:** `node_modules/expo/bundledNativeModules.json` lists the exact
version Expo Go expects per package; `expo start` also prints mismatches at boot.
Align native-backed deps to it (the equivalent of `expo install <pkg>`).

**Caveat — don't mass-upgrade blindly:** not every mismatch crashes. Minor drifts
often work (e.g. expo-secure-store kept working across a minor — login/session was
fine). Fix the package whose feature actually crashes. `expo-file-system` and
`expo-av` majors carry breaking API changes, and `react-native-maps` is
intentionally pinned at 1.18.0 here (see replit.md) — leave those unless they are
the thing failing.
