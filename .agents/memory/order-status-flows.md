---
name: Order status flows (lib vs OrderDetail)
description: Two intentionally-different status-advance engines coexist; do not "unify" them blindly.
---

# Two status-advance engines coexist on purpose

There are two separate next-status engines in the Expo app, and they advance the
same status to DIFFERENT next states by design:

- `lib/orderStatus.ts` (`getNextStatus`/label/icon) + `lib/nextStep.ts`: the
  **simplified field-driver flow** used by the Home "Nästa steg" hero and the
  Orders quick-advance. e.g. `planerad_resurs → dispatched`,
  `en_route → in_progress`, `in_progress → utford`.
- `screens/OrderDetailScreen.tsx` local `getNextStatus` + `FIELD_DRIVER_SEQUENCE`
  / `DRIVER_STATUS_SEQUENCE` + `normalizeStatus`: a **richer dual-sequence model**
  (field-driver vs driver). It steps through more intermediate states, e.g.
  `planerad_resurs → planerad_las`, `en_route → on_site`,
  `in_progress → completed`.

**Why:** the Home/Orders surfaces want one obvious next tap; the detail screen
exposes the full phase-gated progression. They were deliberately kept separate —
an architect ruling explicitly said NOT to rewrite OrderDetail's phase-gated
logic, and the task that unified status only scoped "Home & Orders advance
identically", never OrderDetail.

**How to apply:** if you change a transition in `lib/orderStatus.ts`, do NOT
assume OrderDetail follows — and do NOT swap OrderDetail to import the lib flow
to "deduplicate"; that silently collapses its intermediate steps
(planerad_las / on_site) and changes the in_progress terminal (completed vs
utford). Touch each engine on purpose. Legacy pre-departure statuses
(`ny`/`planerad`/`skapad`/`planerad_pre`) are back-office states that normally
never reach a driver's my-orders, but both engines now handle them so quick
advance is never a silent no-op. Keep terminal-status lists
(`TERMINAL_STATUSES`, nextStep `FINISHED_STATUSES`, Orders `isFinishedOrder`) in
sync — `impossible` and `failed` must count as finished everywhere or a dead
order shows up as "på tur".
