/**
 * @jest-environment jsdom
 */
/**
 * Consent page tests (TASK-053, Phase 2): the redirect destination — host
 * prominently plus the full URI — is displayed alongside the (spoofable,
 * self-declared) client name, the scopes are listed in plain words, and a
 * fatal validation failure renders the blocked card without any client
 * content. `@/auth`, `@/lib/prisma`, and next/navigation's redirect are
 * mocked (the repo's route/page-test pattern); lib/oauth-authorize's real
 * validation runs.
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    oauthClient: {
      findUnique: jest.fn(),
    },
  },
}));

jest.mock("next/navigation", () => ({
  redirect: jest.fn(() => {
    throw new Error("redirect");
  }),
}));

jest.mock("next/headers", () => ({
  headers: jest.fn(async () => new Headers({ host: "localhost:3000" })),
}));

jest.mock("./AuthorizeConsentForm", () => ({
  AuthorizeConsentForm: () => <div data-testid="consent-form" />,
}));

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

import AuthorizePage from "./page";

const mockedAuth = auth as unknown as jest.Mock;
const mockedFindClient = prisma.oauthClient.findUnique as jest.Mock;

const CLIENT_ID = "client-1";
const CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

function searchParams(query: Record<string, string>) {
  return Promise.resolve(query);
}

describe("AuthorizePage consent rendering", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedAuth.mockResolvedValue({ user: { id: "user-1", name: "Test", email: "t@example.com" } });
    mockedFindClient.mockResolvedValue({
      id: CLIENT_ID,
      name: "Totally Legit Astro Client",
      redirectUris: ["https://claude.ai/callback"],
    });
  });

  it("shows the redirect host prominently plus the full URI, next to the client name", async () => {
    render(
      await AuthorizePage({
        searchParams: searchParams({
          client_id: CLIENT_ID,
          redirect_uri: "https://claude.ai/callback",
          response_type: "code",
          scope: "chat",
          state: "st-1",
          code_challenge: CHALLENGE,
          code_challenge_method: "S256",
        }),
      }),
    );

    // Client name (self-declared) and the trusted redirect destination are
    // both shown.
    expect(screen.getByText(/Connect Totally Legit Astro Client/)).toBeInTheDocument();
    expect(screen.getByTestId("consent-redirect-host")).toHaveTextContent("claude.ai");
    expect(screen.getByTestId("consent-redirect-uri")).toHaveTextContent(
      "https://claude.ai/callback",
    );
    expect(screen.getByTestId("consent-form")).toBeInTheDocument();
  });

  it("lists each approved scope with its plain-words description", async () => {
    render(
      await AuthorizePage({
        searchParams: searchParams({
          client_id: CLIENT_ID,
          redirect_uri: "https://claude.ai/callback",
          response_type: "code",
          scope: "chat charts:read",
          code_challenge: CHALLENGE,
          code_challenge_method: "S256",
        }),
      }),
    );

    expect(screen.getByText("Ask the AI astrologer questions on your behalf")).toBeInTheDocument();
    expect(screen.getByText("See the birth charts you have saved")).toBeInTheDocument();
  });

  it("renders the blocked card (no client content) for an unregistered redirect_uri", async () => {
    render(
      await AuthorizePage({
        searchParams: searchParams({
          client_id: CLIENT_ID,
          redirect_uri: "https://evil.com/callback",
          response_type: "code",
          scope: "chat",
          code_challenge: CHALLENGE,
          code_challenge_method: "S256",
        }),
      }),
    );

    expect(screen.getByText("Connection request blocked")).toBeInTheDocument();
    expect(screen.queryByTestId("consent-form")).not.toBeInTheDocument();
    expect(screen.queryByTestId("consent-redirect-host")).not.toBeInTheDocument();
  });

  it("renders the blocked card for an unknown client_id", async () => {
    mockedFindClient.mockResolvedValue(null);
    render(
      await AuthorizePage({
        searchParams: searchParams({
          client_id: "nope",
          redirect_uri: "https://claude.ai/callback",
          response_type: "code",
          scope: "chat",
          code_challenge: CHALLENGE,
          code_challenge_method: "S256",
        }),
      }),
    );

    expect(screen.getByText("Connection request blocked")).toBeInTheDocument();
  });
});
