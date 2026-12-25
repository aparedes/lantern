import { AppInfo } from "@lantern/types";

/** Always with a dot: anything without one is only looking for an app. */
const BUNDLE_ID = /^[\w-]+(\.[\w-]+)+$/;

/** The apps that have every word of the search in their name or in their bundle id. */
export const searchApps = (apps: AppInfo[], search: string) => {
  const words = search.toLowerCase().split(/\s+/);

  return apps.filter(({ name, bundleId }) => {
    const text = `${name} ${bundleId}`.toLowerCase();

    return words.every((word) => text.includes(word));
  });
};

/** What was typed, when it can be the bundle id of an app that is not listed: a system app. */
export const findUnlistedApp = (apps: AppInfo[], search: string): AppInfo | undefined => {
  const bundleId = search.trim();
  if (!BUNDLE_ID.test(bundleId) || apps.some((app) => app.bundleId === bundleId)) return undefined;

  return { bundleId, name: bundleId };
};
