import { AnnotationInterval } from "./types";

/** Neutral: neither the color of a result nor the one of a zone. */
const CURSOR_COLOR = "#f2f2f3";

const getAnnotationInterval = (annotationIntervalList: AnnotationInterval[]) => {
  const layout = annotationIntervalList?.map(({ y, y2, label, color }) => ({
    y,
    y2,
    borderColor: color,
    fillColor: color,
    opacity: 0.2,
    label: {
      borderColor: color,
      style: {
        color: "#fff",
        background: color,
      },
      text: label,
    },
  }));
  return layout;
};

const getVideoCurrentTimeAnnotation = () => [
  {
    x: 0,
    strokeDashArray: 0,
    borderColor: CURSOR_COLOR,
    label: {
      borderColor: CURSOR_COLOR,
      style: {
        color: "#131313",
        background: CURSOR_COLOR,
      },
      text: "Video",
      position: "right",
    },
  },
];

/**
 * The y-axis bands (danger/safe zones) do not depend on the video: they must show up whether or
 * not there is a video cursor to draw on the x-axis.
 */
export const getAnnotations = (
  videoEnabled: boolean,
  annotationIntervalList: AnnotationInterval[] | undefined
) => {
  if (!annotationIntervalList) return;

  const xaxis = videoEnabled ? getVideoCurrentTimeAnnotation() : [];
  const yaxis = getAnnotationInterval(annotationIntervalList);
  if (!xaxis.length && !yaxis.length) return undefined;

  return {
    ...(yaxis.length ? { yaxis } : {}),
    ...(xaxis.length ? { xaxis } : {}),
  };
};
