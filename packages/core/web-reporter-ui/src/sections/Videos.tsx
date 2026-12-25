import { useEffect, useRef, useState } from "react";
import { Report } from "@lantern/reporter";
import { QuietButton } from "../components/QuietButton";
import { ResultMark } from "../components/ResultMark";
import { getSeriesColor } from "../theme/colors";
import { VideoClock } from "./videoClock";

const getFileName = (path: string) =>
  path.startsWith("http") ? path : (path.split("/").at(-1) ?? path);

const Video = ({
  clock,
  path,
  startOffset,
  label,
  ref,
}: {
  clock: VideoClock;
  path: string;
  /** Where the first measure is in the video, in ms. */
  startOffset: number;
  label: string;
  ref: (element: HTMLVideoElement | null) => void;
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(
    () =>
      clock.subscribe((time) => {
        if (videoRef.current) videoRef.current.currentTime = (time + startOffset) / 1000;
      }),
    [clock, startOffset]
  );

  return (
    <video
      ref={(element) => {
        videoRef.current = element;
        ref(element);
      }}
      controls
      aria-label={label}
      className="w-full aspect-[6/13] bg-black rounded-lg"
    >
      <source src={getFileName(path)} type="video/mp4" />
    </video>
  );
};

/** What was on the screen: the videos follow the cursor of the charts. */
export const Videos = ({
  clock,
  reports,
  isAverage,
}: {
  clock: VideoClock;
  /** Each result, or the iteration of it that the charts show. */
  reports: Report[];
  /** Whether the charts show an average: there is no video of it, so it is the first iteration. */
  isAverage: boolean;
}) => {
  const elementsRef = useRef<(HTMLVideoElement | null)[]>([]);
  const [isShown, setIsShown] = useState(true);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <QuietButton aria-expanded={isShown} onClick={() => setIsShown(!isShown)}>
          {isShown ? "Hide videos" : "Show videos"}
        </QuietButton>
        {isShown && reports.length > 1 ? (
          <>
            <QuietButton onClick={() => elementsRef.current.forEach((video) => video?.play())}>
              Play all
            </QuietButton>
            <QuietButton onClick={clock.reset}>Reset</QuietButton>
          </>
        ) : null}
        {isShown && isAverage ? <span className="text-dim text-sm">Iteration 1</span> : null}
      </div>
      {isShown ? (
        <div className="flex flex-wrap gap-4">
          {reports.map((report, i) => {
            const [iteration] = report.getAveragedResult().iterations;
            if (!iteration?.videoInfos) return null;
            const { path, startOffset } = iteration.videoInfos;

            return (
              // A new element for another file: the one there would go on with what it has loaded
              <figure key={`${i} ${path}`} className="flex-1 min-w-32 max-w-48">
                {reports.length > 1 ? (
                  <figcaption className="flex items-baseline gap-2 mb-1.5 text-sm">
                    <ResultMark color={getSeriesColor(i)} />
                    <span className="truncate">{report.name}</span>
                  </figcaption>
                ) : null}
                <Video
                  clock={clock}
                  path={path}
                  label={`Video of ${report.name}`}
                  startOffset={
                    /**
                     * Point for x = 0 in the charts actually corresponds to the first 500ms of
                     * measure, so we need to add 500ms (iteration.measures[0].time) to the
                     * startOffset to have the video start at the right time.
                     *
                     * We divide by 2 at the moment to center the measure in the video.
                     */
                    startOffset + (iteration.measures[0]?.time ?? 0) / 2
                  }
                  ref={(element) => {
                    elementsRef.current[i] = element;
                  }}
                />
              </figure>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};
