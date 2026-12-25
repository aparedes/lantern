import { describe, expect, it } from "bun:test";
import { findUnlistedApp, searchApps } from "../../webapp/searchApps";

const apps = [
  { bundleId: "com.example.shop", name: "Shop" },
  { bundleId: "com.example.shop.debug", name: "Shop (debug)" },
  { bundleId: "dk.dsb.DSB", name: "DSB" },
  { bundleId: "com.apple.TestFlight", name: "TestFlight" },
];

describe("searchApps", () => {
  const search = (text: string) => searchApps(apps, text).map(({ bundleId }) => bundleId);

  it("finds the apps with every word in their name or in their bundle id", () => {
    expect(search("")).toHaveLength(4);
    expect(search("dsb")).toEqual(["dk.dsb.DSB"]);
    expect(search("example")).toEqual(["com.example.shop", "com.example.shop.debug"]);
    expect(search("debug  SHOP ")).toEqual(["com.example.shop.debug"]);
    expect(search("testflight")).toEqual(["com.apple.TestFlight"]);
    expect(search("shop dsb")).toEqual([]);
  });
});

describe("findUnlistedApp", () => {
  it("takes a whole bundle id for an app of its own", () => {
    expect(findUnlistedApp(apps, " com.android.settings ")).toEqual({
      bundleId: "com.android.settings",
      name: "com.android.settings",
    });
    // The start of a listed one can be another app
    expect(findUnlistedApp(apps, "com.example")?.bundleId).toBe("com.example");
  });

  it("has nothing for a listed app, nor for what is only a search", () => {
    for (const text of ["", "shop", "com.", "com.example shop", "com.example.shop"]) {
      expect(findUnlistedApp(apps, text)).toBeUndefined();
    }
  });
});
