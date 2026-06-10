import React from "react";
import { NavigationContainer, NavigationIndependentTree } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
// @ts-ignore
import { navigationRef } from "@/lib/navigation";
// @ts-ignore
import { RootNavigator } from "@/navigation/RootNavigator";

export default function Index() {
  return (
    <NavigationIndependentTree>
      <NavigationContainer ref={navigationRef}>
        <RootNavigator />
        <StatusBar style="auto" />
      </NavigationContainer>
    </NavigationIndependentTree>
  );
}
