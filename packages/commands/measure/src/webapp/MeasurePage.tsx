import { useMemo, useState } from "react";
import {
  BreakableText,
  Button,
  IterationsReporterView,
  PlayArrowIcon,
  QuietButton,
  StopIcon,
} from "@lantern/web-reporter-ui";
import { SocketData } from "../socket/socketInterface";
import { hasMeasures, isRunOf } from "../socket/socketState";
import { AppChooser } from "./components/AppChooser";
import { Brand } from "./components/Brand";
import { Dialog } from "./components/Dialog";
import { Title } from "./components/Title";
import { Disconnection, DISCONNECTIONS } from "./disconnections";

/** The results, and what to do about them: from the moment an app was chosen. */
export const MeasurePage = ({
  state,
  disconnection,
  onStart,
  onStop,
  onReset,
  onRefreshApps,
}: {
  state: SocketData;
  disconnection: Disconnection | undefined;
  onStart: (bundleId: string) => void;
  onStop: () => void;
  onReset: () => void;
  onRefreshApps: () => void;
}) => {
  const { apps, deviceName, isMeasuring } = state;
  // Known from the first run on
  const bundleId = state.bundleId ?? "";
  const [isAddingApp, setIsAddingApp] = useState(false);

  // The run that has just started has nothing to show yet
  const results = useMemo(() => state.results.filter(hasMeasures), [state.results]);
  const isWaiting = isMeasuring && results.length < state.results.length;
  const appName = apps?.find((app) => app.bundleId === bundleId)?.name ?? bundleId;

  return (
    <div className="flex flex-col h-dvh">
      <header className="border-b border-line bg-card">
        <div className="page-width flex flex-wrap items-center gap-2.5 min-h-15 py-2.5 text-[15px]">
          {isMeasuring ? (
            <p className="flex-1 flex items-center gap-3 min-w-0">
              <span className="shrink-0 size-2.5 rounded-full bg-accent motion-safe:animate-pulse" />
              <span className="wrap-anywhere">
                <span className="text-dim">{isWaiting ? "Waiting for" : "Measuring"}</span>{" "}
                <span className="font-semibold">
                  <BreakableText>{appName}</BreakableText>
                </span>
              </span>
            </p>
          ) : (
            <div className="flex-1">
              <Brand />
            </div>
          )}
          {disconnection ? (
            <p className="text-dim">
              {`${DISCONNECTIONS[disconnection].title}. ${DISCONNECTIONS[disconnection].advice}`}
            </p>
          ) : isMeasuring ? (
            <Button onClick={onStop} icon={<StopIcon size={20} />}>
              Stop measuring
            </Button>
          ) : (
            <>
              {/* Below the main button where there is no room next to it */}
              <div className="flex flex-wrap gap-2.5 max-sm:order-last max-sm:w-full">
                <QuietButton onClick={onReset}>Clear results</QuietButton>
                <QuietButton onClick={() => setIsAddingApp(true)}>Measure another app</QuietButton>
              </div>
              <Button onClick={() => onStart(bundleId)} icon={<PlayArrowIcon size={20} />}>
                {results.every((result) => isRunOf(bundleId, result))
                  ? "Measure again"
                  : `Measure ${appName} again`}
              </Button>
            </>
          )}
        </div>
      </header>
      {/* Scrolls on its own: the buttons above stay in reach */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {results.length > 0 ? (
          <IterationsReporterView results={results} isLive={isMeasuring && !isWaiting} />
        ) : (
          <main className="page">
            <div className="w-full max-w-180 mx-auto pt-[14vh]">
              <Title
                description={`Open it on ${deviceName ?? "the device"} if it is not open yet. The first measures show up here a few seconds later.`}
              >
                <BreakableText>{`Waiting for ${appName}`}</BreakableText>
              </Title>
            </div>
          </main>
        )}
      </div>
      {isAddingApp && !disconnection ? (
        <Dialog
          title="Measure another app"
          description="Its results are added to this report, next to the ones you already have."
          onClose={() => setIsAddingApp(false)}
        >
          <AppChooser
            apps={apps}
            appsError={state.appsError}
            deviceName={deviceName}
            onChoose={(chosenBundleId) => {
              setIsAddingApp(false);
              onStart(chosenBundleId);
            }}
            onRefresh={onRefreshApps}
          />
        </Dialog>
      ) : null}
    </div>
  );
};
