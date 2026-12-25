import React, { useEffect, useEffectEvent, useState } from "react";
import { AppInfo } from "@lantern/types";
import { BreakableText, PlayArrowIcon, SearchIcon } from "@lantern/web-reporter-ui";
import { SocketData } from "../../socket/socketInterface";
import { findUnlistedApp, searchApps } from "../searchApps";

/** How often to look at what is open on the device, in ms. */
const REFRESH_INTERVAL = 3000;

const LIST_ID = "apps";
const getOptionId = (bundleId: string) => `app-${bundleId}`;

const AppName = ({ app: { name, bundleId } }: { app: AppInfo }) => {
  if (name !== bundleId) {
    return (
      <>
        <div className="sm:w-52 shrink-0 font-medium">{name}</div>
        <div className="min-w-0 text-dim text-sm">
          <BreakableText>{bundleId}</BreakableText>
        </div>
      </>
    );
  }

  // Only the id is known (Android): how it starts is no help to tell it from the others
  const start = bundleId.match(/^\w{2,3}\./)?.[0] ?? "";

  return (
    <div className="min-w-0 font-medium">
      <span className="text-dim font-normal">{start}</span>
      <BreakableText>{bundleId.slice(start.length)}</BreakableText>
    </div>
  );
};

const AppOption = ({
  app,
  isActive,
  onActivate,
  onChoose,
}: {
  app: AppInfo;
  isActive: boolean;
  onActivate: () => void;
  onChoose: () => void;
}) => (
  <div
    id={getOptionId(app.bundleId)}
    role="option"
    // Read from the content, an id would have a space wherever it can break
    aria-label={app.name === app.bundleId ? app.bundleId : `${app.name} ${app.bundleId}`}
    aria-selected={isActive}
    // Not when it enters: the list can also move under a pointer that stays where it is
    onPointerMove={onActivate}
    // The focus stays in the search
    onMouseDown={(event) => event.preventDefault()}
    onClick={onChoose}
    className="flex items-center justify-between gap-4 min-h-11 px-3 py-1 rounded-lg cursor-pointer aria-selected:bg-line/70"
  >
    <div className="flex-1 min-w-0 sm:flex sm:items-baseline sm:gap-4 leading-snug wrap-anywhere">
      <AppName app={app} />
    </div>
    {isActive ? (
      <span
        aria-hidden="true"
        className="flex items-center gap-1 shrink-0 px-2 py-1.5 sm:pr-3.5 rounded-lg bg-accent text-page text-sm font-medium"
      >
        <PlayArrowIcon size={20} />
        <span className="hidden sm:inline">Start measuring</span>
      </span>
    ) : null}
  </div>
);

const GroupTitle = ({ children }: { children: React.ReactNode }) => (
  <div aria-hidden="true" className="px-3 pt-3 pb-1.5 text-dim text-[13px]">
    {children}
  </div>
);

const Message = ({ children }: { children: React.ReactNode }) => (
  <p className="flex items-center min-h-11 px-3 text-dim text-pretty">{children}</p>
);

/** Takes the place of the apps as long as the device has not answered: an iPhone needs seconds. */
const Skeleton = () => (
  <div role="status" className="motion-safe:animate-pulse">
    <Message>Looking at what is on the device…</Message>
    {[34, 46, 28, 52, 38].map((width) => (
      <div key={width} className="flex items-center h-11 px-3">
        <span className="h-2.5 rounded-full bg-line" style={{ width: `${width}%` }} />
      </div>
    ))}
  </div>
);

/** The apps of the device. Choosing one starts measuring it. */
export const AppChooser = ({
  apps,
  appsError,
  deviceName,
  onChoose,
  onRefresh,
}: Pick<SocketData, "apps" | "appsError" | "deviceName"> & {
  onChoose: (bundleId: string) => void;
  onRefresh: () => void;
}) => {
  const refresh = useEffectEvent(() => {
    if (!document.hidden) onRefresh();
  });

  // The user goes back and forth between this page and the device: the list has to follow
  useEffect(() => {
    const interval = setInterval(() => refresh(), REFRESH_INTERVAL);

    return () => clearInterval(interval);
  }, []);

  const [search, setSearch] = useState("");
  /** Undefined as long as neither the pointer nor the keyboard went for one. */
  const [pickedId, setPickedId] = useState<string>();

  const foundApps = searchApps(apps ?? [], search);
  const openApps = foundApps.filter(({ isRunning }) => isRunning);
  const unlistedApp = findUnlistedApp(apps ?? [], search);
  const groups = [
    { title: `Open on ${deviceName ?? "the device"}`, apps: openApps },
    { title: "Installed", apps: foundApps.filter(({ isRunning }) => !isRunning) },
    { title: "Not one of the installed apps", apps: unlistedApp ? [unlistedApp] : [] },
  ];
  const options = groups.flatMap((group) => group.apps);

  // The open app or, for a search, the one typed in full or else the first one: an id can be the
  // start of another one. With none of them, there is no reason to propose any.
  const proposedApp = search
    ? (options.find(({ bundleId }) => bundleId === search.trim()) ?? options[0])
    : openApps[0];
  const activeApp = options.find(({ bundleId }) => bundleId === pickedId) ?? proposedApp;

  const pickNext = (step: 1 | -1) => {
    const index = activeApp ? options.indexOf(activeApp) + step : 0;
    const next = options.at(Math.min(Math.max(index, 0), options.length - 1));
    if (!next) return;
    setPickedId(next.bundleId);
    document.getElementById(getOptionId(next.bundleId))?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      pickNext(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter" && activeApp) {
      onChoose(activeApp.bundleId);
    }
  };

  return (
    <div className="flex flex-col min-h-0 border border-line rounded-xl bg-card overflow-hidden focus-within:border-dim/50">
      <label className="flex items-center gap-3 px-5 border-b border-line">
        <SearchIcon className="shrink-0 text-dim" size={22} />
        <span className="sr-only">Search the apps, or type a bundle id</span>
        <input
          role="combobox"
          aria-expanded="true"
          aria-controls={LIST_ID}
          aria-autocomplete="list"
          aria-activedescendant={activeApp ? getOptionId(activeApp.bundleId) : undefined}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          placeholder="Search, or type a bundle id"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value.trimStart());
            setPickedId(undefined);
          }}
          onKeyDown={onKeyDown}
          className="flex-1 min-w-0 py-3.5 bg-transparent text-[17px] outline-none placeholder:text-dim"
        />
      </label>
      <div className="min-h-0 overflow-y-auto px-2 pb-2">
        {appsError ? (
          <div role="alert" className="px-3 pt-4 pb-1">
            <p className="font-medium">The apps cannot be listed right now</p>
            <p className="mt-1 text-dim text-sm whitespace-pre-line wrap-anywhere">{appsError}</p>
          </div>
        ) : null}
        {apps === null && !appsError ? <Skeleton /> : null}
        <div id={LIST_ID} role="listbox" aria-label="Apps">
          {groups.map(({ title, apps: groupApps }, i) => {
            const isEmpty = groupApps.length === 0;
            // Only the open app is worth a place as long as there is none
            if (isEmpty && (i > 0 || search || !apps)) return null;

            return (
              <div key={title} role="group" aria-label={title}>
                <GroupTitle>{title}</GroupTitle>
                {isEmpty ? <Message>Open the app there, and it shows up here.</Message> : null}
                {groupApps.map((app) => (
                  <AppOption
                    key={app.bundleId}
                    app={app}
                    isActive={app === activeApp}
                    onActivate={() => setPickedId(app.bundleId)}
                    onChoose={() => onChoose(app.bundleId)}
                  />
                ))}
              </div>
            );
          })}
        </div>
        {apps && options.length === 0 ? (
          <div role="status" className="pt-2">
            <Message>
              {search
                ? `No installed app matches “${search}”. System apps are not listed: type the whole bundle id of one to measure it.`
                : "No app is installed. System apps are not listed: type the bundle id of one to measure it."}
            </Message>
          </div>
        ) : null}
      </div>
    </div>
  );
};
