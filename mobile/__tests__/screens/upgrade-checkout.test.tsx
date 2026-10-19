/**
 * Upgrade & Credits buys through the shared checkout flow (initiate + poll),
 * applying the discount code and reporting each outcome. Lives outside `app/`
 * because Expo Router treats every file under `app/` as a route.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import UpgradeScreen from "@/app/(tabs)/upgrade";
import { checkout } from "@/lib/checkout";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/lib/auth", () => ({ useAuth: () => ({ token: "tok" }) }));
jest.mock("@/lib/api", () => ({
  __esModule: true,
  getSubscriptionPlans: jest.fn().mockResolvedValue([
    {
      id: "1",
      slug: "monthly",
      name: "Monthly",
      cadence: "MONTHLY",
      duration_days: 30,
      price_in_rupees: 499,
      credits: 100,
      active: true,
      created_at: "",
      updated_at: "",
    },
  ]),
  fetchCreditPacks: jest.fn().mockResolvedValue([]),
}));
jest.mock("@/lib/checkout", () => ({
  checkout: jest.fn(),
  checkoutErrorMessage: (_e: unknown, _what: string) => "Couldn't start checkout. Please try again.",
}));

const mockCheckout = checkout as jest.Mock;

async function buyMonthly(code?: string) {
  render(<UpgradeScreen />);
  const buy = await screen.findByTestId("upgrade-buy-plan-monthly");
  if (code) fireEvent.changeText(screen.getByTestId("upgrade-discount-code"), code);
  fireEvent.press(buy);
}

beforeEach(() => jest.clearAllMocks());

describe("Upgrade checkout", () => {
  it("sends the plan and discount code and shows the paid amount on success", async () => {
    mockCheckout.mockResolvedValue({ paymentId: "p1", status: "SUCCEEDED", amountInRupees: 449 });
    await buyMonthly("SAVE10");
    await waitFor(() => expect(screen.getByTestId("upgrade-success")).toBeTruthy());
    expect(mockCheckout).toHaveBeenCalledWith(
      "tok",
      { kind: "subscription_plan", referenceId: "monthly", discountCode: "SAVE10" },
      expect.any(Object),
    );
    expect(within(screen.getByTestId("upgrade-success")).getByText(/₹449 paid/)).toBeTruthy();
  });

  it("reports a failed payment", async () => {
    mockCheckout.mockResolvedValue({ paymentId: "p1", status: "FAILED", amountInRupees: 499 });
    await buyMonthly();
    await waitFor(() => expect(screen.getByTestId("upgrade-error")).toBeTruthy());
    expect(screen.queryByTestId("upgrade-success")).toBeNull();
  });

  it("says a payment is still processing instead of failing", async () => {
    mockCheckout.mockResolvedValue({ paymentId: "p1", status: "PENDING", amountInRupees: 499 });
    await buyMonthly();
    await waitFor(() => expect(screen.getByTestId("upgrade-error")).toBeTruthy());
    expect(within(screen.getByTestId("upgrade-error")).getByText(/still processing/)).toBeTruthy();
  });

  it("surfaces a checkout error", async () => {
    mockCheckout.mockRejectedValue(new Error("boom"));
    await buyMonthly("BAD");
    await waitFor(() => expect(screen.getByTestId("upgrade-error")).toBeTruthy());
  });
});
