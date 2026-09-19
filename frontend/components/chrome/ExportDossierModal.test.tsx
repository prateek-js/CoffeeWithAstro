/**
 * @jest-environment jsdom
 *
 * Unit tests for `ExportDossierModal` (plan.md Task 36, review iteration 2
 * fix). The print / Save-as-PDF path depends on the modal overlay NOT being
 * removed from the print layout: `print:hidden` (i.e. `display: none` at
 * print time) on the overlay would strip all of its descendants — including
 * the `.print-dossier` content — from the printed page, producing a blank
 * printout no matter what `app/globals.css` does. These tests pin that
 * contract: the rendered overlay carries the backdrop-neutralizing
 * `print:` variants instead of `print:hidden`, and the dossier content is
 * rendered inside a `.print-dossier` element within that overlay.
 */
import "@testing-library/jest-dom";
import { render, screen, waitFor } from "@testing-library/react";

import { ExportDossierModal } from "./ExportDossierModal";

// The modal decrypts the chart response via `decryptChartPayload` (AES-GCM
// over WebCrypto). Tests only care about the plaintext shape it resolves
// to, not the wire encryption, so the module is mocked to hand back
// whatever the mocked `/api/chart/[id]` fetch would have decrypted to.
jest.mock("@/lib/chart-crypto", () => ({
  decryptChartPayload: jest.fn().mockResolvedValue({
    planets: [
      {
        planet_id: 0,
        name: "Sun",
        longitude: 132.35,
        sign_index: 4,
        sign_name: "Leo",
        degree_in_sign: 12.35,
        nakshatra_index: 9,
        nakshatra_name: "Magha",
        pada: 4,
        retrograde: false,
        speed: 1,
      },
    ],
    houses: [],
    dashas: { dashas: [] },
    ascendant: { sign_name: "Leo", degree_in_sign: 3.2 },
  }),
}));

function renderReadyModal() {
  global.fetch = jest.fn().mockImplementation((url: string) => {
    if (url === "/api/kundli/k1") {
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({
          name: "Test Kundli",
          dateOfBirth: "1990-01-01",
          timeOfBirth: "12:00",
          placeOfBirth: "Bengaluru",
        }),
      });
    }
    // /api/chart/k1 — the mocked `decryptChartPayload` above supplies the
    // decrypted shape, so the raw bytes here are never actually inspected.
    return Promise.resolve({
      ok: true,
      status: 200,
      arrayBuffer: async () => new ArrayBuffer(0),
    });
  });

  return render(
    <ExportDossierModal kundliId="k1" isOpen onClose={jest.fn()} />,
  );
}

describe("ExportDossierModal print layout", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
  });

  it("when ready, renders the dossier inside a .print-dossier element", async () => {
    renderReadyModal();

    const dossier = await screen.findByText(/Test Kundli/);
    expect(dossier).toHaveClass("print-dossier");
  });

  it("overlay must not be display:none at print time (no print:hidden) so .print-dossier stays in the print layout", async () => {
    const { container } = renderReadyModal();

    // Wait for the ready state so we know the overlay tree is fully rendered.
    await waitFor(() => {
      expect(screen.getByText(/Test Kundli/)).toBeInTheDocument();
    });

    const overlay = container.firstElementChild as HTMLElement;
    expect(overlay).toBeInTheDocument();

    // The regression: `print:hidden` on this ancestor would remove all
    // descendants (including .print-dossier) from the print layout.
    expect(overlay.className).not.toContain("print:hidden");

    // The fix: positioning/backdrop are neutralized at print time instead.
    expect(overlay.className).toContain("print:static");
    expect(overlay.className).toContain("print:overflow-visible");

    // The dossier content must be a descendant of the overlay.
    const dossier = screen.getByText(/Test Kundli/);
    expect(overlay.contains(dossier)).toBe(true);
  });

  it("embeds the celestial astrolabe SVG when user has 3D chart access (TASK-017)", async () => {
    global.fetch = jest.fn().mockImplementation((url: string) => {
      if (url === "/api/kundli/k1") {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            name: "Test Kundli",
            dateOfBirth: "1990-01-01",
            timeOfBirth: "12:00",
            placeOfBirth: "Bengaluru",
          }),
        });
      }
      if (url === "/api/three-d-chart/access/k1") {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ hasAccess: true }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        arrayBuffer: async () => new ArrayBuffer(0),
      });
    });

    render(<ExportDossierModal kundliId="k1" isOpen onClose={jest.fn()} />);

    await waitFor(() => {
      expect(screen.getByTestId("dossier-astrolabe-section")).toBeInTheDocument();
    });

    const astrolabeSection = screen.getByTestId("dossier-astrolabe-section");
    expect(astrolabeSection).toHaveClass("print-dossier");
    expect(astrolabeSection).toHaveTextContent(/Celestial Astrolabe/i);
  });

  it("does not embed the astrolabe SVG when user has no 3D chart access", async () => {
    global.fetch = jest.fn().mockImplementation((url: string) => {
      if (url === "/api/kundli/k1") {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            name: "Test Kundli",
            dateOfBirth: "1990-01-01",
            timeOfBirth: "12:00",
            placeOfBirth: "Bengaluru",
          }),
        });
      }
      if (url === "/api/three-d-chart/access/k1") {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ hasAccess: false }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        arrayBuffer: async () => new ArrayBuffer(0),
      });
    });

    render(<ExportDossierModal kundliId="k1" isOpen onClose={jest.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/Test Kundli/)).toBeInTheDocument();
    });

    expect(screen.queryByTestId("dossier-astrolabe-section")).not.toBeInTheDocument();
  });
});
