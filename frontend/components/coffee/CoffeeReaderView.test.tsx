/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";

const readCupMock = jest.fn();

jest.mock("@/hooks/useCoffeeReading", () => ({
  useCoffeeReading: () => ({
    reading: null,
    quota: null,
    loading: false,
    error: null,
    readCup: readCupMock,
  }),
}));
jest.mock("@/components/coffee/ImageUploader", () => ({
  ImageUploader: ({ onImageSelected }: { onImageSelected: (f: File) => void }) => (
    <button
      type="button"
      onClick={() => onImageSelected(new File(["x"], "cup.png", { type: "image/png" }))}
    >
      pick-image
    </button>
  ),
}));
jest.mock("@/components/subscription/TokenPurchaseModal", () => ({
  TokenPurchaseModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="purchase-modal" /> : null,
}));

import { CoffeeReaderView } from "./CoffeeReaderView";

async function submit() {
  fireEvent.click(screen.getByText("pick-image"));
  await act(async () => {
    fireEvent.click(screen.getByTestId("coffee-read-submit"));
  });
}

describe("CoffeeReaderView (BUG-017)", () => {
  beforeEach(() => jest.clearAllMocks());

  it("has no always-visible Buy tokens control", () => {
    render(<CoffeeReaderView kundliId="k1" />);
    expect(screen.queryByText("Buy tokens")).toBeNull();
    expect(screen.queryByTestId("insufficient-tokens")).toBeNull();
  });

  it("on quota_exhausted shows an inline notice without force-opening the modal, CTA opens it", async () => {
    readCupMock.mockResolvedValue({ kind: "quota_exhausted" });
    render(<CoffeeReaderView kundliId="k1" />);
    await submit();

    expect(screen.getByTestId("insufficient-tokens")).toHaveTextContent(
      "You don’t have enough tokens",
    );
    expect(screen.queryByTestId("purchase-modal")).toBeNull();

    fireEvent.click(screen.getByText("Get more tokens"));
    expect(screen.getByTestId("purchase-modal")).toBeInTheDocument();
  });

  it("clears the notice on the next submit", async () => {
    readCupMock.mockResolvedValueOnce({ kind: "quota_exhausted" });
    readCupMock.mockResolvedValueOnce({ kind: "success" });
    render(<CoffeeReaderView kundliId="k1" />);
    await submit();
    expect(screen.getByTestId("insufficient-tokens")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId("coffee-read-submit"));
    });
    expect(screen.queryByTestId("insufficient-tokens")).toBeNull();
  });
});
