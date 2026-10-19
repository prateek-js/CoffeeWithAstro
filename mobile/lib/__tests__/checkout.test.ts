import { ApiError, getPaymentStatus, initiatePayment } from "../api";
import { checkout, checkoutErrorMessage, PAYMENT_POLL_MAX_ATTEMPTS } from "../checkout";

jest.mock("../api", () => {
  class MockApiError extends Error {
    status: number;
    body: unknown;
    constructor(status: number, body: unknown) {
      super(`status ${status}`);
      this.status = status;
      this.body = body;
    }
  }
  return { ApiError: MockApiError, initiatePayment: jest.fn(), getPaymentStatus: jest.fn() };
});

const mockInitiate = initiatePayment as jest.Mock;
const mockStatus = getPaymentStatus as jest.Mock;
const noSleep = () => Promise.resolve();
const initiated = (status: string) => ({ payment_id: "p1", status, amount_in_rupees: 499 });
const input = { kind: "credit_pack" as const, referenceId: "pack-1", discountCode: "SAVE10" };

beforeEach(() => jest.clearAllMocks());

describe("checkout", () => {
  it("returns immediately when the payment resolves at initiation", async () => {
    mockInitiate.mockResolvedValue(initiated("SUCCEEDED"));
    const result = await checkout("tok", input, { sleep: noSleep });
    expect(result).toEqual({ paymentId: "p1", status: "SUCCEEDED", amountInRupees: 499 });
    expect(mockInitiate).toHaveBeenCalledWith("tok", input);
    expect(mockStatus).not.toHaveBeenCalled();
  });

  it("polls a PENDING payment until it succeeds, tolerating transient errors", async () => {
    mockInitiate.mockResolvedValue(initiated("PENDING"));
    mockStatus
      .mockResolvedValueOnce({ status: "PENDING" })
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce({ status: "SUCCEEDED" });
    const result = await checkout("tok", input, { sleep: noSleep });
    expect(result.status).toBe("SUCCEEDED");
    expect(mockStatus).toHaveBeenCalledTimes(3);
  });

  it("reports FAILED", async () => {
    mockInitiate.mockResolvedValue(initiated("PENDING"));
    mockStatus.mockResolvedValue({ status: "FAILED" });
    expect((await checkout("tok", input, { sleep: noSleep })).status).toBe("FAILED");
  });

  it("gives up as PENDING rather than throwing when polling never resolves", async () => {
    mockInitiate.mockResolvedValue(initiated("PENDING"));
    mockStatus.mockResolvedValue({ status: "PENDING" });
    const result = await checkout("tok", input, { sleep: noSleep });
    expect(result.status).toBe("PENDING");
    expect(mockStatus).toHaveBeenCalledTimes(PAYMENT_POLL_MAX_ATTEMPTS);
  });

  it("stops polling when cancelled", async () => {
    mockInitiate.mockResolvedValue(initiated("PENDING"));
    const result = await checkout("tok", input, { sleep: noSleep, isCancelled: () => true });
    expect(result.status).toBe("PENDING");
    expect(mockStatus).not.toHaveBeenCalled();
  });

  it("does not retry a 404 on the status endpoint", async () => {
    mockInitiate.mockResolvedValue(initiated("PENDING"));
    mockStatus.mockRejectedValue(new ApiError(404, null));
    await expect(checkout("tok", input, { sleep: noSleep })).rejects.toBeInstanceOf(ApiError);
    expect(mockStatus).toHaveBeenCalledTimes(1);
  });

  it("propagates initiation errors", async () => {
    mockInitiate.mockRejectedValue(new ApiError(422, { detail: { error: "unknown_reference" } }));
    await expect(checkout("tok", input, { sleep: noSleep })).rejects.toBeInstanceOf(ApiError);
  });
});

describe("checkoutErrorMessage", () => {
  it("surfaces the backend's discount-code reason", () => {
    const err = new ApiError(422, {
      detail: { error: "invalid_discount_code", message: "Discount code 'X' is not valid: expired." },
    });
    expect(checkoutErrorMessage(err, "plan")).toBe("Discount code 'X' is not valid: expired.");
  });

  it("names an unknown plan or pack on other 422s", () => {
    const err = new ApiError(422, { detail: { error: "unknown_reference" } });
    expect(checkoutErrorMessage(err, "plan: Gold")).toBe("Unknown plan: Gold.");
  });

  it("explains a missing payment", () => {
    expect(checkoutErrorMessage(new ApiError(404, null), "plan")).toMatch(/couldn't find that payment/i);
  });

  it("falls back for anything else", () => {
    expect(checkoutErrorMessage(new Error("boom"), "plan")).toBe("Couldn't start checkout. Please try again.");
  });
});
