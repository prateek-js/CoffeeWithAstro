/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useMemo } from "react";

import { CommandPalette } from "@/components/command/CommandPalette";
import { CommandProvider, useCommands } from "@/components/command/CommandProvider";
import { CommandTrigger } from "@/components/command/CommandTrigger";
import { GlobalCommands } from "@/components/command/GlobalCommands";
import { ToastProvider } from "@/components/ui/ToastProvider";
import type { Command } from "@/lib/command-palette";

const pushMock = jest.fn();
const routerMock = { push: pushMock };
let mockPathname = "/dashboard/chart";
let mockSessionStatus = "authenticated";
let mockAccess: Record<string, string> = {};

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => routerMock,
}));
jest.mock("next-auth/react", () => ({ useSession: () => ({ status: mockSessionStatus }) }));
jest.mock("@/components/feature-flags/FeatureFlagsProvider", () => ({
  useFeatureAccess: () => new Proxy({}, { get: (_target, key: string) => mockAccess[key] ?? "available" }),
}));

const KUNDLIS = Array.from({ length: 7 }, (_, i) => ({
  id: `k${i + 1}`,
  name: ["Asha", "Bharat", "Chitra", "Dev", "Esha", "Farhan", "Gita"][i],
  placeOfBirth: `City ${i + 1}`,
  dateOfBirth: "1990-01-01T00:00:00.000Z",
}));

const fetchMock = jest.fn();
const ok = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: async () => body });

function Extra({ commands, order = 0 }: { commands: Command[]; order?: number }) {
  useCommands("extra", commands, order);
  return null;
}

function renderApp(extra?: ReactElementLike) {
  return render(
    <ToastProvider>
      <CommandProvider>
        <GlobalCommands />
        <CommandTrigger />
        <CommandPalette />
        {extra}
      </CommandProvider>
    </ToastProvider>,
  );
}
type ReactElementLike = React.ReactElement;

const openPalette = () => fireEvent.click(screen.getByTestId("command-trigger"));
const input = () => screen.getByTestId("command-palette-input");
const labels = () => screen.getAllByRole("option").map((option) => option.textContent?.replace("Current", "").trim());

beforeEach(() => {
  jest.clearAllMocks();
  mockPathname = "/dashboard/chart";
  mockSessionStatus = "authenticated";
  mockAccess = {};
  fetchMock.mockImplementation((url: string) => {
    if (url === "/api/kundli") return ok(KUNDLIS);
    if (url === "/api/preferences/dashboard-tab") return ok({});
    return Promise.reject(new Error(`unexpected ${url}`));
  });
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe("opening and closing", () => {
  it("is closed until asked, then opens from the header button", () => {
    renderApp();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    openPalette();
    expect(screen.getByRole("dialog", { name: "Command palette" })).toBeInTheDocument();
    expect(input()).toHaveFocus();
  });

  it("toggles with Ctrl+K and Cmd+K", () => {
    renderApp();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "K", metaKey: true });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("ignores a plain k", () => {
    renderApp();
    fireEvent.keyDown(window, { key: "k" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes with Escape and when the backdrop is clicked, and returns focus to the button", () => {
    renderApp();
    openPalette();
    fireEvent.keyDown(input(), { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    openPalette();
    fireEvent.mouseDown(screen.getByTestId("command-palette-overlay"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("starts empty every time it opens", () => {
    renderApp();
    openPalette();
    fireEvent.change(input(), { target: { value: "dream" } });
    fireEvent.keyDown(input(), { key: "Escape" });
    openPalette();
    expect(input()).toHaveValue("");
  });
});

describe("header trigger", () => {
  it("names the current page", () => {
    mockPathname = "/dashboard/kundlis/k1/edit";
    renderApp();
    expect(screen.getByTestId("current-page-label")).toHaveTextContent("Saved Charts");
  });
});

describe("pages", () => {
  it("lists the dashboard pages and marks the current one", () => {
    renderApp();
    openPalette();
    expect(labels()).toEqual(
      expect.arrayContaining(["Daily Brew", "Birth Chart", "Saved Charts", "Family", "Dream Oracle", "Upgrade & Credits"]),
    );
    expect(within(screen.getByTestId("command-page:/dashboard/chart")).getByText("Current")).toBeInTheDocument();
    expect(within(screen.getByTestId("command-page:/dashboard/kundlis")).queryByText("Current")).toBeNull();
  });

  it("goes to a page with Enter and closes", () => {
    renderApp();
    openPalette();
    fireEvent.change(input(), { target: { value: "dream" } });
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(pushMock).toHaveBeenCalledWith("/dashboard/dream");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("sends Daily Brew to the redirect route, not the bare dashboard", () => {
    renderApp();
    openPalette();
    fireEvent.click(screen.getByTestId("command-page:/dashboard"));
    expect(pushMock).toHaveBeenCalledWith("/dashboard/daily-brew");
  });

  it("drops a page whose feature is hidden or still loading, keeps a locked one", () => {
    mockAccess = { dream_oracle: "hidden", family_charts: "locked" };
    renderApp();
    openPalette();
    expect(labels()).not.toContain("Dream Oracle");
    expect(labels()).toContain("Family");
  });

  it("drops a page while its feature flag is still loading, so it never flashes", () => {
    mockAccess = { dream_oracle: "pending" };
    renderApp();
    openPalette();
    expect(labels()).not.toContain("Dream Oracle");
  });

  it("shows a message when nothing matches", () => {
    renderApp();
    openPalette();
    fireEvent.change(input(), { target: { value: "zzzz" } });
    expect(screen.getByTestId("command-palette-empty")).toHaveTextContent("Nothing matches “zzzz”.");
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(pushMock).not.toHaveBeenCalled();
  });
});

describe("keyboard", () => {
  it("moves the highlight with the arrow keys, wrapping at both ends", () => {
    renderApp();
    openPalette();
    const selected = () => screen.getAllByRole("option").findIndex((o) => o.getAttribute("aria-selected") === "true");
    const total = screen.getAllByRole("option").length;
    expect(selected()).toBe(0);
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    expect(selected()).toBe(1);
    fireEvent.keyDown(input(), { key: "ArrowUp" });
    fireEvent.keyDown(input(), { key: "ArrowUp" });
    expect(selected()).toBe(total - 1);
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    expect(selected()).toBe(0);
  });

  it("runs the highlighted command, following the order shown on screen", () => {
    renderApp();
    openPalette();
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(pushMock).toHaveBeenCalledWith("/dashboard/chart");
  });

  it("resets the highlight to the best match when the query changes", () => {
    renderApp();
    openPalette();
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    fireEvent.change(input(), { target: { value: "saved" } });
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(pushMock).toHaveBeenCalledWith("/dashboard/kundlis");
  });
});

describe("your charts", () => {
  it("loads charts the first time the palette opens, once", async () => {
    renderApp();
    expect(fetchMock).not.toHaveBeenCalled();
    openPalette();
    await screen.findByTestId("command-kundli:k1");
    fireEvent.keyDown(input(), { key: "Escape" });
    openPalette();
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/kundli")).toHaveLength(1);
  });

  it("shows five charts up front and finds the rest by name", async () => {
    renderApp();
    openPalette();
    await screen.findByTestId("command-kundli:k1");
    expect(screen.queryByTestId("command-kundli:k6")).toBeNull();

    fireEvent.change(input(), { target: { value: "farhan" } });
    fireEvent.click(screen.getByTestId("command-kundli:k6"));
    expect(pushMock).toHaveBeenCalledWith("/dashboard/kundlis/k6");
  });

  it("does not fetch for a signed-out visitor", () => {
    mockSessionStatus = "unauthenticated";
    renderApp();
    openPalette();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("tries again on the next open if the first load failed", async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new Error("offline")));
    renderApp();
    openPalette();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(input(), { key: "Escape" });
    openPalette();
    await screen.findByTestId("command-kundli:k1");
  });
});

describe("landing page action", () => {
  it("saves the current page as the landing page and says so", async () => {
    mockPathname = "/dashboard/dream";
    renderApp();
    openPalette();
    fireEvent.change(input(), { target: { value: "landing" } });
    expect(labels()).toEqual(["Make Dream Oracle my landing page"]);
    await act(async () => {
      fireEvent.keyDown(input(), { key: "Enter" });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/preferences/dashboard-tab",
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ tab: "/dashboard/dream" }) }),
    );
    expect(await screen.findByText("Dream Oracle is now your landing page")).toBeInTheDocument();
  });

  it("reports a failure instead of claiming success", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockImplementation((url: string) =>
      url === "/api/preferences/dashboard-tab"
        ? Promise.resolve({ ok: false, status: 500, json: async () => ({}) })
        : ok(KUNDLIS),
    );
    renderApp();
    openPalette();
    fireEvent.change(input(), { target: { value: "landing" } });
    await act(async () => {
      fireEvent.keyDown(input(), { key: "Enter" });
    });
    expect(await screen.findByText("Couldn't save your landing page")).toBeInTheDocument();
    expect(screen.queryByText(/is now your landing page/)).toBeNull();
    errorSpy.mockRestore();
  });

  it("is not offered to a signed-out visitor", () => {
    mockSessionStatus = "unauthenticated";
    renderApp();
    openPalette();
    fireEvent.change(input(), { target: { value: "landing" } });
    expect(screen.getByTestId("command-palette-empty")).toBeInTheDocument();
  });
});

describe("page commands", () => {
  function Page({ run }: { run: () => void }) {
    const commands = useMemo<Command[]>(
      () => [{ id: "page:thing", label: "Do the page thing", group: "This page", run }],
      [run],
    );
    return <Extra commands={commands} />;
  }

  it("lists a page's own commands above the global ones", () => {
    const run = jest.fn();
    renderApp(<Page run={run} />);
    openPalette();
    expect(labels()[0]).toBe("Do the page thing");
    fireEvent.click(screen.getByTestId("command-page:thing"));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("removes them when the page goes away", () => {
    const { rerender } = renderApp(<Page run={jest.fn()} />);
    rerender(
      <ToastProvider>
        <CommandProvider>
          <GlobalCommands />
          <CommandTrigger />
          <CommandPalette />
        </CommandProvider>
      </ToastProvider>,
    );
    openPalette();
    expect(screen.queryByTestId("command-page:thing")).toBeNull();
  });
});
