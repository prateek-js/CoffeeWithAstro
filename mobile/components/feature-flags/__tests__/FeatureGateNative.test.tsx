import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { FeatureGateNative } from "../FeatureGateNative";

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
