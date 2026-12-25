type Listener = (time: number) => void;

/** Nice to start a bit before the measures, to see the app opening for instance. */
const START_TIME = -500;

/**
 * Tells the videos of a report where to go, in ms from the first measure. They go on by themselves
 * once they play, so this is about the moves and not a state: the same time can come twice.
 */
export const createVideoClock = () => {
  const listeners = new Set<Listener>();
  let time = START_TIME;

  const moveTo = (newTime: number) => {
    time = newTime;
    listeners.forEach((listener) => listener(newTime));
  };

  return {
    moveTo,
    reset: () => moveTo(START_TIME),
    /** Calls `listener` right away for a video that comes late: the one of another iteration. */
    subscribe: (listener: Listener) => {
      listeners.add(listener);
      listener(time);

      return () => {
        listeners.delete(listener);
      };
    },
  };
};

export type VideoClock = ReturnType<typeof createVideoClock>;
