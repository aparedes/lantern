/** "2.1 s" and "1 to CPU usage" do not leave their number behind at the end of a line. */
export const keepUnits = (text: string) => text.replace(/(\d) (?=(s|MB|FPS|Hz|to)\b)/g, "$1\u00a0");
