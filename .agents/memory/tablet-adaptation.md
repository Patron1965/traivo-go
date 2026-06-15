---
name: Tablet adaptation (additive tablet-only layer)
description: How the iPad/tablet layouts coexist with the unchanged phone flows in fltapp, and the non-obvious RN-web pointer/keyboard rules behind it.
---

# Tablet adaptation — additive layer over the phone path

Tablet support in `fltapp` is an **additive layer** gated entirely on `useDeviceType().isTabletLandscape`. The phone portrait flow must stay byte-identical.

## The core rule
Every tablet branch must resolve back to the original phone value when not tablet-landscape. Pattern used in `OrdersScreen`:
`displayOrders = isTabletLandscape ? tabletOrders : filteredOrders`. The phone path keeps reading `filteredOrders`; the tablet derived list (search/filter/sort) is a separate `tabletOrders` useMemo. Card press still `navigation.navigate('OrderDetail')` on phone, and only sets local `selectedOrderId` (split detail pane) on tablet.

**Why:** the task scope forbids any phone behavior/visual change; a single shared list with tablet filters applied would leak filtering into phone.

**How to apply:** when adding any tablet feature, branch on `isTabletLandscape` and make the false-branch equal the pre-existing phone value. Also clear tablet-only state (select mode, selected ids) in a `useEffect` keyed on `isTabletLandscape` so rotating back to portrait never surfaces stale highlights.

## RN-web pointer hover is free on touch
`Pressable` `onHoverIn`/`onHoverOut` only fire for a real pointer (web/trackpad); on touch/native they never fire. So hover affordances can be wired **unconditionally** without a device check and the phone stays identical. `react-native`'s `PressableStateCallbackType` has no `hovered` field — use `onHoverIn/Out` + local `useState`, not a `style={({hovered})=>...}` callback (that won't typecheck).

## Keyboard shortcuts are web-only best-effort
Native iOS/iPad exposes no general document-level key event stream to JS, so hardware-keyboard shortcuts (`useKeyboardShortcuts`) are web/preview-only and a no-op on a native build. The on-screen toolbar is the supported input path on native. Guard the hook with `Platform.OS === 'web'` + `typeof document !== 'undefined'`.

## Embedded pane gets the TAB navigation — stack-only nav methods crash
When `OrderDetailScreen` runs as the embedded pane it is handed `OrdersScreen`'s navigation prop, which is the **bottom-tab** navigator. Stack-only helpers (`navigation.replace`, `push`, `pop`, `popToTop`) do NOT exist on a tab navigation object and do NOT bubble the way `navigate()` does — calling them throws at runtime (e.g. completing an order auto-advances via `replace`, parent/dependency links use `push`). Only `navigate()` bubbles to a parent stack and is safe everywhere. Fix: branch on `embedded` and, instead of stack navigation, call an `onNavigateToOrder(id|null)` callback that moves the parent's `selectedOrderId` (null lets the auto-select effect pick a fallback). Keep the stack helpers on the non-embedded branch.

## OrderDetailScreen embedded-pane query gating
`OrderDetailScreen` is reused as BOTH the stack screen (route params) and an embedded pane (props: `embedded`/`embeddedOrderId`), resolving `orderId = embeddedOrderId ?? route?.params?.orderId`. When no order is selected `orderId` is null, so **every** `orderId`-interpolated query must set `enabled: orderId != null` — otherwise the key becomes `/api/mobile/orders/null/...` and (with `refetchInterval`) polls 404s forever in the empty state.
