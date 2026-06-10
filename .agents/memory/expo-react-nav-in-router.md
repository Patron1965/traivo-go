---
name: expo-router with react-navigation tree
description: How to embed an existing react-navigation tree inside expo-router without converting all navigation calls
---

## Rule
When porting a react-navigation app into expo-router, keep the full navigator tree intact by wrapping it in `NavigationIndependentTree` from `@react-navigation/native`.

**Why:** expo-router wraps the entire app in its own NavigationContainer. A second NavigationContainer inside causes "nested container" error. `NavigationIndependentTree` explicitly signals an independent context and avoids this conflict — it's the official migration path.

**How to apply:**
- `app/_layout.tsx`: set up all non-navigation providers (auth, query, gestures, etc.) + render `<Slot />`
- `app/index.tsx`:
  ```tsx
  import { NavigationContainer, NavigationIndependentTree } from "@react-navigation/native";
  export default function Index() {
    return (
      <NavigationIndependentTree>
        <NavigationContainer ref={navigationRef}>
          <RootNavigator />
        </NavigationContainer>
      </NavigationIndependentTree>
    );
  }
  ```
- Delete `app/(tabs)/` — expo-router's file-based tabs are not needed
- `independent={true}` prop alone does NOT work with newer expo-router; must use the component wrapper
