import { fireEvent, render, waitFor } from "@testing-library/react-native";

import EditKundliScreen from "@/app/(tabs)/kundlis/[id]/edit";
import * as api from "@/lib/api";

const mockBack = jest.fn();
const mockReload = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: "k1" }),
}));
jest.mock("@/lib/auth", () => ({ useAuth: () => ({ token: "tok" }) }));
jest.mock("@/lib/active-kundli", () => ({ useActiveKundli: () => ({ reload: mockReload }) }));
jest.mock("@/lib/api", () => ({
  __esModule: true,
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number) {
      super("x");
      this.status = status;
    }
  },
  getKundli: jest.fn(),
  updateKundli: jest.fn(),
}));

const kundli = {
  id: "k1",
  userId: "u",
  name: "Asha",
  dateOfBirth: "1990-05-12T00:00:00.000Z",
  timeOfBirth: "10:30",
  placeOfBirth: "Delhi",
  latitude: 1,
  longitude: 2,
  createdAt: "",
  updatedAt: "",
};

beforeEach(() => {
  jest.clearAllMocks();
  (api.getKundli as jest.Mock).mockResolvedValue(kundli);
  (api.updateKundli as jest.Mock).mockResolvedValue(kundli);
});

describe("EditKundliScreen", () => {
  it("prefills from the kundli (date trimmed to YYYY-MM-DD)", async () => {
    const { findByTestId } = render(<EditKundliScreen />);
    expect((await findByTestId("input-dob")).props.value).toBe("1990-05-12");
    expect((await findByTestId("input-name")).props.value).toBe("Asha");
  });

  it("sends only changed fields, then reloads and goes back", async () => {
    const { findByTestId, getByTestId } = render(<EditKundliScreen />);
    fireEvent.changeText(await findByTestId("input-pob"), "  Mumbai ");
    fireEvent.press(getByTestId("submit-kundli-button"));
    await waitFor(() => expect(api.updateKundli).toHaveBeenCalledWith("tok", "k1", { placeOfBirth: "Mumbai" }));
    expect(mockReload).toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalled();
  });

  it("does not call the API when nothing changed", async () => {
    const { findByTestId, getByTestId } = render(<EditKundliScreen />);
    await findByTestId("input-name");
    fireEvent.press(getByTestId("submit-kundli-button"));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(api.updateKundli).not.toHaveBeenCalled();
  });

  it("shows a message and stays put when the server rejects the edit", async () => {
    (api.updateKundli as jest.Mock).mockRejectedValue(new (api.ApiError as unknown as new (s: number) => Error)(422));
    const { findByTestId, getByTestId, findByText } = render(<EditKundliScreen />);
    fireEvent.changeText(await findByTestId("input-name"), "Asha K");
    fireEvent.press(getByTestId("submit-kundli-button"));
    expect(await findByText(/look invalid/i)).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("shows an error when the kundli cannot be loaded", async () => {
    (api.getKundli as jest.Mock).mockRejectedValue(new Error("boom"));
    const { findByTestId } = render(<EditKundliScreen />);
    expect(await findByTestId("edit-kundli-error")).toBeTruthy();
  });
});
