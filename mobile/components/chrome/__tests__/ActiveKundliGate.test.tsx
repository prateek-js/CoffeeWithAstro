import { fireEvent, render } from "@testing-library/react-native";
import { Text } from "react-native";

import { ActiveKundliGate } from "../ActiveKundliGate";

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
  useFocusEffect: (cb: () => void) => {
    // Run once like a screen gaining focus.
    const { useEffect } = jest.requireActual("react");
    useEffect(cb, []); // eslint-disable-line react-hooks/exhaustive-deps
  },
}));

const mockState = {
  activeKundli: null as null | { id: string; name: string },
  loading: false,
  error: null as string | null,
  reload: jest.fn(),
};
jest.mock("@/lib/active-kundli", () => ({ useActiveKundli: () => mockState }));

const renderGate = () =>
  render(<ActiveKundliGate>{(k) => <Text testID="child">{k.id}</Text>}</ActiveKundliGate>);

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockState, { activeKundli: null, loading: false, error: null });
});

describe("ActiveKundliGate", () => {
  it("shows a spinner while the first load is in flight", () => {
    mockState.loading = true;
    expect(renderGate().getByTestId("active-kundli-loading")).toBeTruthy();
  });

  it("offers to create a chart when there is none", () => {
    const { getByTestId, queryByTestId } = renderGate();
    expect(queryByTestId("child")).toBeNull();
    fireEvent.press(getByTestId("active-kundli-create"));
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/kundlis/new");
  });

  it("offers a retry when the list failed to load", () => {
    mockState.error = "Failed to load your kundlis. Please try again.";
    const { getByTestId } = renderGate();
    fireEvent.press(getByTestId("active-kundli-retry"));
    // once on focus, once from the button
    expect(mockState.reload).toHaveBeenCalledTimes(2);
  });

  it("renders the child for the active kundli and links to Saved Charts", () => {
    mockState.activeKundli = { id: "k1", name: "Asha" };
    const { getByTestId } = renderGate();
    expect(getByTestId("child").props.children).toBe("k1");
    fireEvent.press(getByTestId("active-kundli-change"));
    expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/kundlis");
    fireEvent.press(getByTestId("active-kundli-edit"));
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/kundlis/k1/edit");
  });

  it("refetches the list when the tab gains focus", () => {
    mockState.activeKundli = { id: "k1", name: "Asha" };
    renderGate();
    expect(mockState.reload).toHaveBeenCalledTimes(1);
  });
});
