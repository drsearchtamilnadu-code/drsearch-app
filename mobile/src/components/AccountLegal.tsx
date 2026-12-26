import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { LEGAL } from "../lib/api";
import { MenuGroup, MenuRow, SectionHeader } from "./ui";

/** Privacy, terms and account deletion: required in-app by Google Play. */
export function AccountLegal() {
  return (
    <>
      <SectionHeader title="Privacy and account" />
      <MenuGroup>
        <MenuRow icon="shield-checkmark-outline" label="Privacy policy" onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)} />
        <MenuRow icon="document-outline" label="Terms of use" onPress={() => WebBrowser.openBrowserAsync(LEGAL.terms)} />
        <MenuRow icon="trash-outline" label="Delete account" onPress={() => router.push("/delete-account")} last />
      </MenuGroup>
    </>
  );
}
