/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, render, screen, waitFor } from "@testing-library/react";

import { CheckoutStatusClient } from "./CheckoutStatusClient";

function jsonResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

function statusBody(status: "PENDING" | "SUCCEEDED" | "FAILED") {
  return {
    payment_id: "pay-1",
    status,
    kind: "credit_pack",
    reference_id: "pack-500",
    amount_in_rupees: 1000,
  };
}

describe("CheckoutStatusClient", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("shows the pending/confirming state while the payment is still PENDING", async () => {
    mockedFetch.mockResolvedValue(jsonResponse(200, statusBody("PENDING")));

    render(<CheckoutStatusClient paymentId="pay-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("checkout-pending")).toBeInTheDocument();
    });
  });

  it("renders the succeeded state once the backend resolves the payment", async () => {
    mockedFetch.mockResolvedValue(jsonResponse(200, statusBody("SUCCEEDED")));

    render(<CheckoutStatusClient paymentId="pay-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("checkout-succeeded")).toBeInTheDocument();
    });
    expect(screen.getByText(/₹1,000/)).toBeInTheDocument();
  });

  it("renders the failed state", async () => {
    mockedFetch.mockResolvedValue(jsonResponse(200, statusBody("FAILED")));

    render(<CheckoutStatusClient paymentId="pay-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("checkout-failed")).toBeInTheDocument();
    });
  });

  it("renders an error state on a 404 (missing or not-owned payment)", async () => {
    mockedFetch.mockResolvedValue(jsonResponse(404, {}));

    render(<CheckoutStatusClient paymentId="not-mine" />);

    await waitFor(() => {
      expect(screen.getByTestId("checkout-error")).toBeInTheDocument();
    });
    expect(screen.getByText(/couldn't find that payment/i)).toBeInTheDocument();
  });

  it("renders an error state when the network request fails", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    render(<CheckoutStatusClient paymentId="pay-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("checkout-error")).toBeInTheDocument();
    });
  });

  it("polls again while pending and transitions to succeeded once resolved", async () => {
    jest.useFakeTimers();
    try {
      let callCount = 0;
      mockedFetch.mockImplementation(async () => {
        callCount += 1;
        return jsonResponse(200, statusBody(callCount === 1 ? "PENDING" : "SUCCEEDED"));
      });

      render(<CheckoutStatusClient paymentId="pay-1" />);

      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByTestId("checkout-pending")).toBeInTheDocument();
      expect(mockedFetch).toHaveBeenCalledTimes(1);

      await act(async () => {
        jest.advanceTimersByTime(1500);
        await Promise.resolve();
      });

      expect(mockedFetch).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("checkout-succeeded")).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });

  it("stops polling once resolved (does not call fetch again after success)", async () => {
    jest.useFakeTimers();
    try {
      mockedFetch.mockResolvedValue(jsonResponse(200, statusBody("SUCCEEDED")));

      render(<CheckoutStatusClient paymentId="pay-1" />);

      await act(async () => {
        await Promise.resolve();
      });
      expect(mockedFetch).toHaveBeenCalledTimes(1);

      await act(async () => {
        jest.advanceTimersByTime(5000);
        await Promise.resolve();
      });

      expect(mockedFetch).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
