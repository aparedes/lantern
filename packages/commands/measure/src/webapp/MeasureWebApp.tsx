import { useEffect } from "react";
import { ClientSocketType } from "../socket/socketInterface";
import { platformLabel } from "./components/Brand";
import { Dialog } from "./components/Dialog";
import { MeasurePage } from "./MeasurePage";
import { StartPage } from "./StartPage";
import { useConnection } from "./useConnection";
import { useMeasures } from "./useMeasures";

export const MeasureWebApp = ({ socket }: { socket: ClientSocketType }) => {
  const { state, start, stop, reset, refreshApps } = useMeasures(socket);
  const { disconnection, error, dismissError } = useConnection(socket);
  const platform = state?.platform;

  useEffect(() => {
    document.title = platform ? `Lantern · ${platformLabel(platform)}` : "Lantern";
  }, [platform]);

  return (
    <>
      {state && (state.isMeasuring || state.results.length > 0) ? (
        <MeasurePage
          state={state}
          disconnection={disconnection}
          onStart={start}
          onStop={stop}
          onReset={reset}
          onRefreshApps={refreshApps}
        />
      ) : (
        <StartPage
          state={state}
          disconnection={disconnection}
          onStart={start}
          onRefreshApps={refreshApps}
        />
      )}
      {error ? (
        <Dialog title="Something went wrong" description={error} onClose={dismissError} />
      ) : null}
    </>
  );
};
