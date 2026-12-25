/** Why the page is on its own, for good: it does not reconnect. */
export const DISCONNECTIONS = {
  stopped: {
    title: "Lantern is not running any more",
    advice: "Start it again from the terminal: it opens a new page.",
  },
  replaced: {
    title: "Lantern is open in another tab",
    advice: "Only one page at a time can measure: reload this one to go on here.",
  },
};
export type Disconnection = keyof typeof DISCONNECTIONS;
