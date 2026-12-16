import { resolveSignInCallback } from "./signin-callback";

describe("resolveSignInCallback", () => {
  it("keeps an explicit same-app callback", () => {
    expect(resolveSignInCallback("/dashboard/chart-lab?practice=Moon", null, "https://app.example"))
      .toBe("/dashboard/chart-lab?practice=Moon");
  });

  it.each(["https://evil.example/dashboard", "//evil.example/dashboard"])(
    "rejects an unsafe callback: %s",
    (value) => expect(resolveSignInCallback(value, null, "https://app.example")).toBe("/dashboard"),
  );

  it("recovers a same-origin Chart Lab URL when the dashboard layout redirects without a callback", () => {
    const encoded = "https://app.example/dashboard/chart-lab?practice=Moon%20%26%20%F0%9F%98%80&tab=practice";
    expect(resolveSignInCallback(undefined, encoded, "https://app.example"))
      .toBe("/dashboard/chart-lab?practice=Moon%20%26%20%F0%9F%98%80&tab=practice");
  });

  it("never turns a foreign Referer into a redirect target", () => {
    expect(resolveSignInCallback(undefined, "https://evil.example/phishing", "https://app.example"))
      .toBe("/dashboard");
    expect(resolveSignInCallback(undefined, "not a URL", "https://app.example"))
      .toBe("/dashboard");
  });
});
