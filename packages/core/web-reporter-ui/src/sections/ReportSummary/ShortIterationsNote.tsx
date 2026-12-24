import { Report } from "@lantern/reporter";

const joinNumbers = (numbers: number[]) =>
  numbers.length > 1
    ? `${numbers.slice(0, -1).join(", ")} and ${numbers[numbers.length - 1]}`
    : `${numbers[0]}`;

/** Points at the iterations that skew the averages, numbered as in the iteration selector. */
export const ShortIterationsNote = ({ report }: { report: Report }) => {
  const numbers = report.getShortIterations().map((index) => index + 1);
  if (numbers.length === 0) return null;

  const subject = `Iteration${numbers.length > 1 ? "s" : ""} ${joinNumbers(numbers)}`;
  const verb = numbers.length > 1 ? "are" : "is";
  const others = report.getIterationCount() > 2 ? "the others" : "the other one";

  return (
    <div className="text-warning text-sm text-center mt-1" data-testid="short-iterations">
      {`⚠️ ${subject} ${verb} much shorter than ${others}`}
    </div>
  );
};
