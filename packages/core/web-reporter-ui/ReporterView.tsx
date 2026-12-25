import { useMemo, useState } from "react";
import { Measure, TestCaseResult } from "@lantern/types";
import { getMeasuresDuration, Moment, Report as ReportModel } from "@lantern/reporter";
import { BusiestThreads } from "./src/sections/BusiestThreads";
import { Headline } from "./src/sections/Headline";
import { hasFigures } from "./src/sections/Results/metrics";
import { ResultsTable } from "./src/sections/Results/ResultsTable";
import { SingleResult } from "./src/sections/Results/SingleResult";
import { getAutoSelectedThreads, mapThreadNames } from "./src/sections/threads";
import { getRun, Run, useCursor } from "./src/sections/Timeline/cursor";
import { getTimelineDuration, Timeline } from "./src/sections/Timeline/Timeline";
import { Toolbar } from "./src/sections/Toolbar";
import { TopBar } from "./src/sections/TopBar";
import { Videos } from "./src/sections/Videos";
import { createVideoClock } from "./src/sections/videoClock";

type Props = {
  results: TestCaseResult[];
  /** For a page that does not say where it comes from otherwise. */
  showBrand?: boolean;
  /** While the last result is still being measured. */
  isLive?: boolean;
};

/**
 * Where the cursor is before anyone moves it: on the longest lock of the threads that come with a
 * chart, which is what there is to see first. On the last measure while there are more to come.
 */
const getDefaultTime = (
  reports: ReportModel[],
  runs: Run[],
  threadNames: string[],
  isLive: boolean
) => {
  if (isLive) return runs.at(-1)?.offsets.at(-1) ?? 0;
  // The videos start from the beginning
  if (reports.some((report) => report.hasVideos())) return 0;

  const [longestLock] = reports
    .flatMap((report) => threadNames.flatMap((name) => report.findLongestLock(name) ?? []))
    .sort((a, b) => b.value - a.value);

  return longestLock?.time ?? 0;
};

const Report = ({ results: rawResults, showBrand, isLive = false }: Props) => {
  // Memoised on the raw input: `mapThreadNames` rebuilds every measure, so a fresh array each
  // render would defeat the `useMemo`s downstream of it.
  const results = useMemo(() => mapThreadNames(rawResults), [rawResults]);
  const reports = useMemo(() => results.map((result) => new ReportModel(result)), [results]);

  /** Undefined for the average of them all. */
  const [selectedIteration, setSelectedIteration] = useState<number>();
  const selectedReports = useMemo(
    () =>
      selectedIteration === undefined
        ? reports
        : reports.map((report) => report.selectIteration(selectedIteration)),
    [reports, selectedIteration]
  );
  const runs = useMemo(() => selectedReports.map(getRun), [selectedReports]);
  const duration = useMemo(() => getTimelineDuration(reports, runs), [reports, runs]);

  // Undefined as long as nobody chose: the threads are only known once they are measured
  const [chosenThreadNames, setChosenThreadNames] = useState<string[]>();
  const autoSelectedThreadNames = useMemo(
    () => getAutoSelectedThreads(reports.map((report) => report.getAveragedResult())),
    [reports]
  );
  const threadNames = chosenThreadNames ?? autoSelectedThreadNames;

  const defaultTime = useMemo(
    () => getDefaultTime(reports, runs, autoSelectedThreadNames, isLive),
    [reports, runs, autoSelectedThreadNames, isLive]
  );
  // The videos follow the cursor, but not the other way around
  const [videoClock] = useState(createVideoClock);
  const cursor = useCursor({ runs, defaultTime, onMove: videoClock.moveTo });

  const showMoment = ({ iterationIndex, time }: Moment) => {
    setSelectedIteration(iterationIndex);
    cursor.jumpTo(time);
  };

  return (
    <main className="page">
      <TopBar results={results} reports={reports} showBrand={showBrand} />
      {isLive ? null : <Headline reports={reports} />}
      <Toolbar
        reports={reports}
        iterationCount={Math.max(...reports.map((report) => report.getIterationCount()))}
        selectedIteration={selectedIteration}
        onSelectIteration={setSelectedIteration}
      />
      {reports.length > 1 ? (
        <ResultsTable
          reports={reports}
          selectedReports={selectedReports}
          selectedIteration={selectedIteration}
          onSelectIteration={setSelectedIteration}
        />
      ) : null}
      {/* Without figures, the headline has said it all */}
      {reports.length === 1 && hasFigures(reports[0]) ? (
        <SingleResult
          report={reports[0]}
          selectedReport={selectedReports[0]}
          selectedIteration={selectedIteration}
          onSelectIteration={setSelectedIteration}
        />
      ) : null}
      {reports.some((report) => report.hasMeasures()) ? (
        <>
          <Timeline
            reports={reports}
            runs={runs}
            selectedIteration={selectedIteration}
            threadNames={threadNames}
            duration={duration}
            cursor={cursor}
            isLive={isLive}
            onPickMoment={showMoment}
            videos={
              selectedReports.some((report) => report.hasVideos()) ? (
                <Videos
                  clock={videoClock}
                  reports={selectedReports}
                  isAverage={
                    selectedIteration === undefined &&
                    reports.some((report) => report.getIterationCount() > 1)
                  }
                />
              ) : null
            }
          />
          <BusiestThreads
            reports={reports}
            selectedReports={selectedReports}
            runs={runs}
            duration={duration}
            cursor={cursor}
            shownThreadNames={threadNames}
            onToggleThread={(name) =>
              setChosenThreadNames(
                threadNames.includes(name)
                  ? threadNames.filter((threadName) => threadName !== name)
                  : [...threadNames, name]
              )
            }
          />
        </>
      ) : null}
    </main>
  );
};

export const IterationsReporterView = (props: Props) =>
  props.results.length > 0 ? <Report {...props} /> : null;

export const ReporterView = ({ measures }: { measures: Measure[] }) => (
  <>
    {measures.length > 1 ? (
      <IterationsReporterView
        results={[
          {
            name: "Results",
            status: "SUCCESS",
            iterations: [
              {
                measures,
                time: getMeasuresDuration(measures),
                status: "SUCCESS",
              },
            ],
          },
        ]}
      />
    ) : null}
  </>
);
