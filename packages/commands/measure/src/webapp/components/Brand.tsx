import { LanternIcon } from "@lantern/web-reporter-ui";
import { Platform } from "@lantern/types";
import { SocketData } from "../../socket/socketInterface";

export const platformLabel = (platform: Platform) => (platform === "ios" ? "iOS" : "Android");

/** Where the page comes from and, for a page that does not say it otherwise, the device. */
export const Brand = ({ state }: { state?: SocketData }) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
    <LanternIcon className="text-accent" />
    <span className="font-bold">Lantern</span>
    {state ? (
      <span className="text-dim" data-testid="device">
        {[platformLabel(state.platform), state.deviceName].filter(Boolean).join(" · ")}
      </span>
    ) : null}
  </div>
);
