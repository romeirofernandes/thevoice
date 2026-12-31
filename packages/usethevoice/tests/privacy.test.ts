import { describe, expect, it } from "vitest";
import { Veil } from "../src/core/privacy.js";

describe("hiding contact details", () => {
  it("swaps them out and back", () => {
    const veil = new Veil(),
      text = "Sam Lee, sam.lee@site.test, +44 20 7946 0958, card 4242 4242 4242 4242";
    const hidden = veil.hide(text);
    expect(hidden).toMatch(/^Sam Lee, hidden-email-\d, hidden-phone-\d, card hidden-card-\d$/);
    expect(veil.show(hidden)).toBe(text);
    expect(veil.hide("write to sam.lee@site.test")).toBe(`write to ${hidden.match(/hidden-email-\d/)![0]}`);
  });
  it.each([
    "(415) 555-2671",
    "415-555-2671",
    "+91 98765 43210",
    "9876543210",
    "GB82 WEST 1234 5698 7654 32",
    "123-45-6789",
    "gsk_abcdefghijklmnopqrstuvwx",
    "josé@exämple.de",
  ])("hides %s", value => {
    expect(new Veil().hide(`it is ${value} here`)).not.toContain(value);
  });
  it.each([
    "2026-12-27",
    "27-12-2026 10:30",
    "12/27/2026",
    "1 234 567 visitors",
    "$12,000.00",
    "v1.24.300",
    "order 48213",
    "50 of 120",
    "10.5.2",
    "sdk@2.3.0",
    "192.168.1.10:3000",
    "1735689600000",
  ])("leaves %s alone", value => {
    expect(new Veil().hide(value)).toBe(value);
  });
  it("keeps what the person said themselves", () => {
    expect(new Veil().hide("ana@site.test and bo@site.test", "invite Ana@site.test")).toMatch(
      /^ana@site\.test and hidden-email-1$/,
    );
  });
});
