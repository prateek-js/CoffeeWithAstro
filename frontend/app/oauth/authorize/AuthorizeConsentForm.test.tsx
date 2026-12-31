/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { parseAuthorizeQuery, validateAuthorizeQuery } from "@/lib/oauth-authorize";
import { AuthorizeConsentForm } from "./AuthorizeConsentForm";

const fetchMock = jest.fn();
const CODE_CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
  // Keep the actual component on its non-navigating error path.
  fetchMock.mockResolvedValue({
    ok: false,
    status: 400,
    json: async () => ({ error: "unit_test_stop_here" }),
  });
});

describe("AuthorizeConsentForm", () => {
  it("posts the complete code-only authorization context", async () => {
    render(
      <AuthorizeConsentForm
        clientId="client-unit"
        redirectUri="http://127.0.0.1:8765/callback"
        scope="chat charts:read readings:read"
        state="unit-state"
        codeChallenge={CODE_CHALLENGE}
        codeChallengeMethod="S256"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Allow access" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [requestUrl, requestInit] = fetchMock.mock.calls[0] as [unknown, RequestInit];
    expect(requestUrl).toBe("/api/oauth/authorize");
    expect(requestInit.method).toBe("POST");
    expect(requestInit.headers).toEqual({ "Content-Type": "application/json" });
    const posted = JSON.parse(String(requestInit.body)) as Record<string, unknown>;
    expect(posted).toEqual({
      client_id: "client-unit",
      redirect_uri: "http://127.0.0.1:8765/callback",
      scope: "chat charts:read readings:read",
      state: "unit-state",
      code_challenge: CODE_CHALLENGE,
      code_challenge_method: "S256",
      decision: "approve",
      response_type: "code",
    });

    const flat = new URLSearchParams();
    for (const [key, value] of Object.entries(posted)) {
      if (typeof value === "string") flat.set(key, value);
    }
    flat.delete("decision");
    const validation = validateAuthorizeQuery(parseAuthorizeQuery(flat), {
      id: "client-unit",
      name: "Unit test client",
      redirectUris: ["http://127.0.0.1:8765/callback"],
    });

    expect(validation.kind).toBe("ok");
    if (validation.kind === "ok") {
      expect(validation.redirectUri).toBe("http://127.0.0.1:8765/callback");
      expect(validation.scopes).toEqual(expect.arrayContaining([
        "chat", "charts:read", "readings:read",
      ]));
      expect(validation.scopes).toHaveLength(3);
    }
  });
});
