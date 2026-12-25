import { Button, DeleteIcon, IterationsReporterView } from "@lantern/web-reporter-ui";
import { useEffect } from "react";

import { BundleIdSelector } from "./components/BundleIdSelector";
import { StartButton } from "./components/StartButton";
import { AppBar } from "./components/AppBar";
import { useMeasures } from "./useMeasures";
import { SocketState } from "./components/SocketState";
import { PlatformBadge, platformLabel } from "./components/PlatformBadge";

export const MeasureWebApp = () => {
  const {
    autodetect,
    bundleId,
    start,
    stop,
    results,
    isMeasuring,
    reset,
    setBundleId,
    platform,
    apps,
    refreshApps,
  } = useMeasures();

  useEffect(() => {
    document.title = `Lantern · ${platformLabel(platform)}`;
  }, [platform]);

  return (
    <div className="flex flex-col h-dvh">
      <SocketState />
      <AppBar>
        <PlatformBadge platform={platform} />
        <BundleIdSelector
          autodetect={autodetect}
          bundleId={bundleId}
          onChange={setBundleId}
          apps={apps}
          platform={platform}
          refreshApps={refreshApps}
        />
        {bundleId ? (
          <div className="flex flex-row gap-2">
            <StartButton start={start} stop={stop} isMeasuring={isMeasuring} />
            <Button onClick={reset} icon={<DeleteIcon />} variant="secondary">
              Reset
            </Button>
          </div>
        ) : null}
      </AppBar>
      {/* Scrolls on its own: the buttons above stay in reach */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <IterationsReporterView results={results} isLive={isMeasuring} />
      </div>
    </div>
  );
};
