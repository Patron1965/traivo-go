---
name: PDF/CSV report export (fltapp)
description: Durable constraints for the Traivo Go document-export feature — expo-file-system version trap, Swedish-Excel CSV rules, and Expo Go native-version matching.
---

# Report export (lib/export.ts + lib/report-html.ts)

Exports are client-side only: PDF via `expo-print` (HTML → `printToFileAsync` → move to friendly name → `expo-sharing.shareAsync`), CSV via `expo-file-system` write + share. Web falls back to `Print.printAsync` / Blob download.

## expo-file-system v18 vs v19 — upgrade hazard
**fltapp pins `expo-file-system` to v18**, whose legacy IO API (`cacheDirectory`, `writeAsStringAsync`, `moveAsync`, `getInfoAsync`, `deleteAsync`, `EncodingType.UTF8`) lives on the **main entry** (`import * as FileSystem from 'expo-file-system'`). The repo root also hoists a separate **v19** copy (pulled in by another package) — ignore it; Metro resolves fltapp's v18.
**Why:** In v19 (SDK 54 default) the legacy API moved to `expo-file-system/legacy`; the main entry switched to the new `File`/`Directory`/`Paths` classes. Bumping fltapp to v19 would break every `import * as FileSystem from 'expo-file-system'` across the app at runtime (typecheck may still pass against whichever copy resolves).
**How to apply:** Do not upgrade fltapp's expo-file-system without either keeping v18 or rewriting all usages to `/legacy` (or the new API). `require('expo-file-system')` from repo root reports the wrong (v19) version — always resolve from inside `artifacts/fltapp`.

## CSV is for Swedish Excel
`toCsv()` uses `;` as the delimiter (not `,`) and `shareCsv()` prepends a UTF-8 BOM (`\uFEFF`).
**Why:** Swedish Excel locale treats `,` as the decimal separator, so comma-delimited CSVs land in one column; the BOM makes Excel render å/ä/ö correctly.

## CSV formula-injection guard
`toCsv()` apostrophe-prefixes any string cell whose first non-space char is `= + - @` (or a leading tab/CR). Numbers are passed through untouched so negatives keep their value.
**Why:** Customer names, addresses, descriptions, review notes etc. are user-controlled and would execute as formulas in Excel/Sheets without the guard (CSV injection). Caught in code review.

## Expo Go native-version match
`expo-print` and `expo-sharing` must stay at the versions in `node_modules/expo/bundledNativeModules.json` (SDK 54: `~15.0.8` / `~14.0.8`) or they crash in Expo Go. See `expo-go-native-module-version-match.md`.
