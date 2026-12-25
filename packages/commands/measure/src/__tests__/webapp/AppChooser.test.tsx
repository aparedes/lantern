import { afterEach, describe, expect, it, jest } from "bun:test";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { AppInfo } from "@lantern/types";
import { AppChooser } from "../../webapp/components/AppChooser";

/** Android only knows the id of an app. */
const android = (bundleId: string, isRunning?: true): AppInfo => ({
  bundleId,
  name: bundleId,
  isRunning,
});

const shop = android("com.example.shop");
const debugShop = android("com.example.shop.debug");
const firefox = android("org.mozilla.firefox");

const renderChooser = (props: Partial<React.ComponentProps<typeof AppChooser>> = {}) => {
  const onChoose = jest.fn();
  const onRefresh = jest.fn();
  const getChooser = (newProps: typeof props) => (
    <AppChooser
      apps={[shop, debugShop, firefox]}
      appsError={null}
      deviceName="Pixel 7"
      onChoose={onChoose}
      onRefresh={onRefresh}
      {...props}
      {...newProps}
    />
  );
  const { rerender, unmount } = render(getChooser({}));

  return {
    onChoose,
    onRefresh,
    unmount,
    update: (newProps: typeof props) => rerender(getChooser(newProps)),
  };
};

const getSearch = () => screen.getByRole<HTMLInputElement>("combobox");
const search = (value: string) => fireEvent.change(getSearch(), { target: { value } });
const press = (key: string) => fireEvent.keyDown(getSearch(), { key });

const getOption = (bundleId: string) =>
  document.getElementById(`app-${bundleId}`) ?? expect.unreachable(`${bundleId} is not listed`);

/** The apps under each title. */
const getGroups = () =>
  Object.fromEntries(
    screen
      .queryAllByRole("group")
      .map((group) => [
        group.getAttribute("aria-label"),
        [...group.querySelectorAll("[role=option]")].map(({ id }) => id.replace("app-", "")),
      ])
  );

/** The app that Enter would start, as it is shown and as a screen reader is told. */
const getActiveApp = () => {
  const [active, ...others] = screen.queryAllByRole("option", { selected: true });
  expect(others).toEqual([]);
  expect(getSearch().getAttribute("aria-activedescendant")).toBe(active?.id ?? null);

  return active?.id.replace("app-", "");
};

describe("<AppChooser />", () => {
  afterEach(() => {
    jest.useRealTimers();
    Reflect.deleteProperty(document, "hidden");
  });

  it("proposes the open app, that only takes Enter to start", () => {
    const { onChoose } = renderChooser({ apps: [{ ...debugShop, isRunning: true }, shop] });

    expect(getGroups()).toEqual({
      "Open on Pixel 7": ["com.example.shop.debug"],
      Installed: ["com.example.shop"],
    });
    expect(getActiveApp()).toBe("com.example.shop.debug");
    expect(document.activeElement).toBe(getSearch());

    press("Enter");
    expect(onChoose.mock.calls).toEqual([["com.example.shop.debug"]]);
  });

  it("proposes nothing as long as no app is open", () => {
    const { onChoose } = renderChooser();

    expect(getGroups()).toEqual({
      "Open on Pixel 7": [],
      Installed: ["com.example.shop", "com.example.shop.debug", "org.mozilla.firefox"],
    });
    expect(screen.getByText("Open the app there, and it shows up here.")).toBeTruthy();
    expect(getActiveApp()).toBeUndefined();

    press("Enter");
    expect(onChoose).not.toHaveBeenCalled();
  });

  it("starts the app that is clicked", () => {
    const { onChoose } = renderChooser();
    fireEvent.click(getOption("org.mozilla.firefox"));

    expect(onChoose.mock.calls).toEqual([["org.mozilla.firefox"]]);
  });

  it("starts the best match of a search", () => {
    const { onChoose } = renderChooser({ apps: [{ ...shop, isRunning: true }, firefox] });
    search("fire");

    // Nothing to say about the open app when it is not what is looked for
    expect(getGroups()).toEqual({ Installed: ["org.mozilla.firefox"] });
    expect(getActiveApp()).toBe("org.mozilla.firefox");
    press("Enter");
    expect(onChoose.mock.calls).toEqual([["org.mozilla.firefox"]]);
  });

  it("starts the app whose id is typed in full, not an open one that starts the same", () => {
    const { onChoose } = renderChooser({ apps: [{ ...debugShop, isRunning: true }, shop] });
    search("com.example.shop");
    expect(getGroups()["Open on Pixel 7"]).toEqual(["com.example.shop.debug"]);

    press("Enter");
    expect(onChoose.mock.calls).toEqual([["com.example.shop"]]);
  });

  it("starts an app that is not listed by its id", () => {
    const { onChoose } = renderChooser();
    search("com.android.settings");

    expect(getGroups()).toEqual({ "Not one of the installed apps": ["com.android.settings"] });
    press("Enter");
    expect(onChoose.mock.calls).toEqual([["com.android.settings"]]);
  });

  it("says so when nothing matches", () => {
    const { onChoose } = renderChooser();
    search("nothing");

    expect(screen.getByRole("status").textContent).toContain("No installed app matches “nothing”");
    press("ArrowDown");
    press("Enter");
    expect(onChoose).not.toHaveBeenCalled();
  });

  it("goes from app to app with the arrow keys, as far as the ends", () => {
    renderChooser();
    const goTo = (key: string) => {
      press(key);
      return getActiveApp();
    };

    expect(goTo("ArrowDown")).toBe("com.example.shop");
    expect(goTo("ArrowUp")).toBe("com.example.shop");
    expect(goTo("ArrowDown")).toBe("com.example.shop.debug");
    expect(goTo("ArrowDown")).toBe("org.mozilla.firefox");
    expect(goTo("ArrowDown")).toBe("org.mozilla.firefox");
    expect(goTo("ArrowUp")).toBe("com.example.shop.debug");
  });

  it("follows the pointer, until another search has its own best match", () => {
    renderChooser();
    fireEvent.pointerMove(getOption("org.mozilla.firefox"));
    expect(getActiveApp()).toBe("org.mozilla.firefox");

    search("o");
    expect(getActiveApp()).toBe("com.example.shop");
  });

  it("stays on the picked app when another one is opened meanwhile", () => {
    const { update } = renderChooser();
    press("ArrowDown");
    press("ArrowDown");
    expect(getActiveApp()).toBe("com.example.shop.debug");

    update({ apps: [{ ...firefox, isRunning: true }, shop, debugShop] });
    expect(getGroups()["Open on Pixel 7"]).toEqual(["org.mozilla.firefox"]);
    expect(getActiveApp()).toBe("com.example.shop.debug");
  });

  it("shows the name of an app next to its id where it has one", () => {
    renderChooser({ apps: [{ bundleId: "dk.dsb.DSB", name: "DSB Rejseplan" }, shop] });

    expect(getOption("dk.dsb.DSB").textContent).toBe("DSB Rejseplandk.dsb.DSB");
    expect(getOption("com.example.shop").textContent).toBe("com.example.shop");
  });

  it("waits for the device to answer", () => {
    const { update } = renderChooser({ apps: null, deviceName: null });
    expect(screen.getByRole("status").textContent).toBe("Looking at what is on the device…");
    expect(getGroups()).toEqual({});

    update({ apps: [] });
    expect(screen.getByRole("status").textContent).toContain("No app is installed");
  });

  it("says why the apps cannot be listed, and keeps the ones it knows", () => {
    const { update } = renderChooser({ apps: null, appsError: "device not found" });
    expect(screen.getByRole("alert").textContent).toContain("device not found");
    expect(screen.queryByRole("status")).toBeNull();
    // Its id is enough to start an app
    search("com.example.shop");
    expect(getActiveApp()).toBe("com.example.shop");

    search("");
    update({ apps: [shop], appsError: "device not found" });
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(getGroups().Installed).toEqual(["com.example.shop"]);

    update({ apps: [shop], appsError: null });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("asks for what is open on the device again and again, while it is looked at", () => {
    jest.useFakeTimers();
    let isHidden = false;
    // Hides the one of its prototype, until it is deleted
    Object.defineProperty(document, "hidden", { get: () => isHidden, configurable: true });
    const { onRefresh, update, unmount } = renderChooser();
    const waitFor = (time: number) => act(() => jest.advanceTimersByTime(time));

    waitFor(2000);
    // Not even something new on the page puts it off
    update({ apps: [shop], onRefresh: () => onRefresh() });
    expect(onRefresh).toHaveBeenCalledTimes(0);
    waitFor(1000);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    waitFor(6000);
    expect(onRefresh).toHaveBeenCalledTimes(3);

    isHidden = true;
    waitFor(6000);
    expect(onRefresh).toHaveBeenCalledTimes(3);
    isHidden = false;
    waitFor(3000);
    expect(onRefresh).toHaveBeenCalledTimes(4);

    unmount();
    waitFor(6000);
    expect(onRefresh).toHaveBeenCalledTimes(4);
  });

  it("keeps the focus in the search when an app is pressed", () => {
    renderChooser();

    // `fireEvent` returns false for an event whose default (moving the focus) was prevented
    expect(fireEvent.mouseDown(getOption("com.example.shop"))).toBe(false);
    expect(within(getOption("com.example.shop")).queryByRole("button")).toBeNull();
  });
});
