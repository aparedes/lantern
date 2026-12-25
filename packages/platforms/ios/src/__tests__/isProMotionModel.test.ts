import { describe, it, expect } from "bun:test";
import { isProMotionModel } from "../index";

describe("isProMotionModel", () => {
  it("detects ProMotion iPhones", () => {
    expect(isProMotionModel("iPhone14,2")).toBe(true); // 13 Pro
    expect(isProMotionModel("iPhone15,3")).toBe(true); // 14 Pro Max
    expect(isProMotionModel("iPhone18,1")).toBe(true); // 17 Pro
    expect(isProMotionModel("iPhone18,3")).toBe(true); // 17
    expect(isProMotionModel("iPhone18,4")).toBe(true); // Air
    expect(isProMotionModel("iPhone19,2")).toBe(true); // 18 Pro
    expect(isProMotionModel("iPhone19,4")).toBe(true); // Duo
  });

  it("does not flag 60 Hz iPhones", () => {
    expect(isProMotionModel("iPhone14,5")).toBe(false); // 13
    expect(isProMotionModel("iPhone17,5")).toBe(false); // 16e
    expect(isProMotionModel("iPhone18,5")).toBe(false); // 17e
  });

  it("only flags iPad Pro models", () => {
    expect(isProMotionModel("iPad16,3")).toBe(true); // M4 iPad Pro
    expect(isProMotionModel("iPad17,1")).toBe(true); // M5 iPad Pro 11"
    expect(isProMotionModel("iPad17,4")).toBe(true); // M5 iPad Pro 13"
    expect(isProMotionModel("iPad13,1")).toBe(false); // iPad Air 4
    expect(isProMotionModel("iPad16,1")).toBe(false); // iPad mini (A17 Pro)
    expect(isProMotionModel("iPad16,8")).toBe(false); // M4 iPad Air
    expect(isProMotionModel("iPad19,1")).toBe(false); // iPad mini (A20 Pro)
  });

  it("returns false for anything it cannot parse", () => {
    expect(isProMotionModel("garbage")).toBe(false);
  });
});
