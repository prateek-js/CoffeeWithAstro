import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { FeatureEntryNative, FeatureGateNative } from "../FeatureGateNative";

let mockAccess = "available";
const mockPush = jest.fn();

jest.mock("@/lib/feature-flags-context", () => ({
  useFeature: () => ({ access: mockAccess, mode: null }),
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));

const gated = () =>
  render(
    <FeatureGateNative feature="navatara_report" title="Navatara Chakra">
      <Text>secret content</Text>
    </FeatureGateNative>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockAccess = "available";
});

describe("FeatureGateNative", () => {
  it("renders children when available", () => {
    gated();
    expect(screen.getByText("secret content")).toBeTruthy();
  });

  it("renders an upgrade prompt that opens the upgrade screen when locked", () => {
    mockAccess = "locked";
    gated();
    expect(screen.getByTestId("feature-locked-navatara_report")).toHaveTextContent(/Navatara Chakra is a Premium feature/);
    expect(screen.queryByText("secret content")).toBeNull();

    fireEvent.press(screen.getByTestId("feature-upgrade-navatara_report"));
    expect(mockPush).toHaveBeenCalledWith("/upgrade");
  });

  it("renders an unavailable notice when disabled", () => {
    mockAccess = "disabled";
    gated();
    expect(screen.getByTestId("feature-disabled-navatara_report")).toHaveTextContent(/temporarily unavailable/);
    expect(screen.queryByText("secret content")).toBeNull();
  });

  it.each(["hidden", "pending"])("renders nothing when %s", (access) => {
    mockAccess = access;
    const { toJSON } = gated();
    expect(toJSON()).toBeNull();
  });
});

describe("FeatureGateNative whenHidden (full-screen pages)", () => {
  const page = () =>
    render(
      <FeatureGateNative feature="dream_oracle" title="Dream Interpreter" whenHidden="notice">
        <Text>page content</Text>
      </FeatureGateNative>,
    );

  it("shows a not-available notice for a hidden screen reached by deep link", () => {
    mockAccess = "hidden";
    page();
    expect(screen.getByTestId("feature-hidden-dream_oracle")).toHaveTextContent(/This screen isn't available right now/);
    expect(screen.getByTestId("feature-hidden-dream_oracle")).toHaveTextContent(/Dream Interpreter has been turned off/);
    expect(screen.queryByText("page content")).toBeNull();
  });

  it("still renders the locked and disabled notices on a page", () => {
    mockAccess = "locked";
    const { unmount } = page();
    expect(screen.getByTestId("feature-locked-dream_oracle")).toBeTruthy();
    unmount();

    mockAccess = "disabled";
    page();
    expect(screen.getByTestId("feature-disabled-dream_oracle")).toBeTruthy();
  });

  it("renders the children when available", () => {
    mockAccess = "available";
    page();
    expect(screen.getByText("page content")).toBeTruthy();
  });

  it("shows no notice (just the background) while pending, so nothing flashes", () => {
    mockAccess = "pending";
    page();
    expect(screen.queryByTestId("feature-hidden-dream_oracle")).toBeNull();
    expect(screen.queryByTestId("feature-locked-dream_oracle")).toBeNull();
    expect(screen.queryByTestId("feature-disabled-dream_oracle")).toBeNull();
    expect(screen.queryByText("page content")).toBeNull();
  });

  it("inline (default) hidden still renders nothing at all", () => {
    mockAccess = "hidden";
    const { toJSON } = render(
      <FeatureGateNative feature="dream_oracle" title="Dream Interpreter">
        <Text>page content</Text>
      </FeatureGateNative>,
    );
    expect(toJSON()).toBeNull();
  });
});

describe("FeatureEntryNative", () => {
  const entry = () =>
    render(
      <FeatureEntryNative feature="coffee_reader">
        <Text>Coffee Reader link</Text>
      </FeatureEntryNative>,
    );

  it.each(["available", "locked", "disabled"])("keeps the entry when %s", (access) => {
    mockAccess = access;
    entry();
    expect(screen.getByText("Coffee Reader link")).toBeTruthy();
  });

  it.each(["hidden", "pending"])("drops the entry when %s", (access) => {
    mockAccess = access;
    const { toJSON } = entry();
    expect(toJSON()).toBeNull();
  });
});
