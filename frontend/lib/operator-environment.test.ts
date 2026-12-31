import { readEnvironmentOperatorConfig } from "./operator-environment";

const keys = ["ADMIN_OPERATOR_LOGIN", "ADMIN_OPERATOR_PASSWORD", "ADMIN_OPERATOR_CREDENTIALS_VERSION", "ADMIN_UI_USERNAME"] as const;
const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

beforeEach(() => {
  process.env.ADMIN_OPERATOR_LOGIN = "valid.login";
  process.env.ADMIN_OPERATOR_PASSWORD = "local-test-password-for-validation";
  process.env.ADMIN_OPERATOR_CREDENTIALS_VERSION = "1";
  process.env.ADMIN_UI_USERNAME = "legacy.owner";
});
afterAll(() => {
  for (const key of keys) {
    if (previous[key] === undefined) delete process.env[key];
    else process.env[key] = previous[key];
  }
});

function configurationIssue(): string {
  try {
    readEnvironmentOperatorConfig();
    return "valid";
  } catch (error) {
    const issue = (error as { configurationIssue?: unknown }).configurationIssue;
    return typeof issue === "string" ? issue : "unclassified";
  }
}

it.each([
  { login: "legacy.owner", password: "local-test-password-for-validation", version: "1", expected: "login_reserved" },
  { login: "not valid!", password: "local-test-password-for-validation", version: "1", expected: "login_invalid" },
  { login: "valid.login", password: "short", version: "1", expected: "password_length" },
  { login: "valid.login", password: "local-test-password-for-validation", version: "0", expected: "credentials_version_invalid" },
])("reports only a bounded configuration reason for $expected", ({ login, password, version, expected }) => {
  process.env.ADMIN_OPERATOR_LOGIN = login;
  process.env.ADMIN_OPERATOR_PASSWORD = password;
  process.env.ADMIN_OPERATOR_CREDENTIALS_VERSION = version;
  const issue = configurationIssue();
  expect(issue).toBe(expected);
  expect(issue).not.toContain(login);
  expect(issue).not.toContain(password);
});

it("distinguishes partial configuration without exposing either input", () => {
  delete process.env.ADMIN_OPERATOR_PASSWORD;
  expect(configurationIssue()).toBe("configuration_incomplete");
});
