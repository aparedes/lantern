import { AveragedTestCaseResult } from "@lantern/types";
import { averageEachIteration, getAverageCpuUsagePerProcess } from "@lantern/reporter";
import Table, { HeadCell } from "./Table";

const keyBy = <T,>(items: T[], key: (item: T) => string): { [key: string]: T } =>
  Object.fromEntries(items.map((item) => [key(item), item]));

// TODO: performance is probably not great here
const getAverageCpuUsagePerThread = (result: AveragedTestCaseResult) =>
  getAverageCpuUsagePerProcess(averageEachIteration(result.iterations));

const reportHeadCells: HeadCell[] = [
  {
    id: "name",
    numeric: false,
    disablePadding: true,
    label: "Thread",
  },
  {
    id: "averageCpuUsage",
    numeric: true,
    disablePadding: false,
    label: "Average CPU Usage (%)",
  },
  {
    id: "currentCpuUsage",
    numeric: true,
    disablePadding: false,
    label: "Current CPU Usage (%)",
  },
];

export const ComparativeThreadTable = ({
  results,
  selectedThreads,
  setSelectedThreads,
}: {
  results: AveragedTestCaseResult[];
  selectedThreads: string[];
  setSelectedThreads: (threads: string[]) => void;
}) => {
  const allMeasures = results.map((result) =>
    keyBy(getAverageCpuUsagePerThread(result), (measure) => measure.processName)
  );

  const allThreadNames = [
    ...new Set(
      allMeasures.reduce<string[]>(
        (threadNames, measures) => [...threadNames, ...Object.keys(measures)],
        []
      )
    ),
  ];

  const rows = allThreadNames.map((threadName) => ({
    name: threadName,
    ...results.reduce(
      (threadMeasures, result, i) => ({
        ...threadMeasures,
        [`${result.name}-${i}`]: allMeasures[i]?.[threadName]?.cpuUsage || 0,
      }),
      {}
    ),
  }));

  const headCells: HeadCell[] = [
    {
      id: "name",
      numeric: false,
      disablePadding: true,
      label: "Thread",
    },
    // @ts-expect-error
    ...results.map((result, i) => ({
      id: `${result.name}-${i}`,
      label: result.name,
      numeric: true,
      disablePadding: false,
    })),
  ];

  return (
    <Table
      headCells={headCells}
      // @ts-expect-error
      rows={rows}
      selected={selectedThreads}
      setSelected={setSelectedThreads}
    />
  );
};

export const ThreadTable = ({
  result,
  selectedThreads,
  setSelectedThreads,
}: {
  result: AveragedTestCaseResult;
  selectedThreads: string[];
  setSelectedThreads: (threads: string[]) => void;
}) => {
  const currentMeasures = keyBy(
    getAverageCpuUsagePerProcess(result.average.measures.slice(-1)),
    (measure) => measure.processName
  );

  const rows = getAverageCpuUsagePerThread(result).map((measure) => ({
    name: measure.processName,
    averageCpuUsage: measure.cpuUsage,
    currentCpuUsage: currentMeasures[measure.processName]?.cpuUsage || 0,
  }));

  return (
    <Table
      headCells={reportHeadCells}
      rows={rows}
      selected={selectedThreads}
      setSelected={setSelectedThreads}
    />
  );
};
