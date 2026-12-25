import { SocketData } from "../socket/socketInterface";
import { AppChooser } from "./components/AppChooser";
import { Brand } from "./components/Brand";
import { Title } from "./components/Title";
import { Disconnection, DISCONNECTIONS } from "./disconnections";

/** What there is to see before the first results: the apps to choose from. */
export const StartPage = ({
  state,
  disconnection,
  onStart,
  onRefreshApps,
}: {
  state: SocketData | undefined;
  disconnection: Disconnection | undefined;
  onStart: (bundleId: string) => void;
  onRefreshApps: () => void;
}) => (
  <main className="page h-dvh overflow-y-auto">
    <Brand state={state} />
    {/* The list scrolls rather than the page, as long as a few apps fit in */}
    <div className="flex-1 flex flex-col gap-6 w-full max-w-180 min-h-120 mx-auto pt-[4vh]">
      {disconnection ? (
        <Title description={DISCONNECTIONS[disconnection].advice}>
          {DISCONNECTIONS[disconnection].title}
        </Title>
      ) : (
        <>
          <Title description="Lantern follows its frame rate, CPU and memory while you use it on the device.">
            Which app do you want to measure?
          </Title>
          <AppChooser
            apps={state?.apps ?? null}
            appsError={state?.appsError ?? null}
            deviceName={state?.deviceName ?? null}
            onChoose={onStart}
            onRefresh={onRefreshApps}
          />
        </>
      )}
    </div>
  </main>
);
