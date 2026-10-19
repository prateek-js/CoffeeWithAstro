import { fireEvent, render } from "@testing-library/react-native";

import RuleDetailScreen from "@/app/(tabs)/kundlis/rules/[ruleId]";
import RulesBrowserScreen from "@/app/(tabs)/kundlis/rules/index";
import * as api from "@/lib/api";

const mockPush = jest.fn();
let mockAccess = "available";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => ({ ruleId: "r1" }),
}));
jest.mock("@/lib/auth", () => ({ useAuth: () => ({ token: "tok", user: { id: "me" } }) }));
jest.mock("@/lib/feature-flags-context", () => ({
  useFeature: () => ({ access: mockAccess, mode: null }),
  useFeatureAccess: () => new Proxy({}, { get: () => mockAccess }),
}));
jest.mock("@/lib/api", () => ({
  __esModule: true,
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number) {
      super("x");
      this.status = status;
    }
  },
  listRules: jest.fn(),
  getRule: jest.fn(),
  listCategories: jest.fn(),
}));

const base = { category_id: "c1", sentiment: "positive", strength: 7, summary: "Strong career period", condition_tree: { secret: "TREE" } };
const RULES = [
  { ...base, id: "r1", user_id: "me", name: "My rule", is_admin_rule: false },
  { ...base, id: "r2", user_id: "boss", name: "Admin rule", is_admin_rule: true, sentiment: "negative" },
  { ...base, id: "r3", user_id: "other", name: "Stranger's private rule", is_admin_rule: false },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockAccess = "available";
  (api.listRules as jest.Mock).mockResolvedValue(RULES);
  (api.listCategories as jest.Mock).mockResolvedValue([{ id: "c1", name: "Career" }]);
  (api.getRule as jest.Mock).mockResolvedValue(RULES[1]);
});

describe("RulesBrowserScreen", () => {
  it("splits rules into Your rules and Admin rules and hides other users' private rules", async () => {
    const { findByText, queryByText, getByTestId } = render(<RulesBrowserScreen />);
    expect(await findByText("My rule")).toBeTruthy();
    expect(queryByText("Admin rule")).toBeTruthy();
    expect(queryByText("Stranger's private rule")).toBeNull();
    expect(getByTestId("rules-mine")).toBeTruthy();
    expect(getByTestId("rules-admin")).toBeTruthy();
  });

  it("shows category, sentiment and strength, and never the condition tree", async () => {
    const { findByText, queryAllByText, queryByText } = render(<RulesBrowserScreen />);
    await findByText("My rule");
    expect(queryAllByText("Career").length).toBe(2);
    expect(queryAllByText("Strength: 7").length).toBe(2);
    expect(queryByText(/TREE|secret/)).toBeNull();
  });

  it("opens the read-only detail on tap", async () => {
    const { findByTestId } = render(<RulesBrowserScreen />);
    fireEvent.press(await findByTestId("rule-row-r2"));
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/kundlis/rules/r2");
  });

  it("offers a retry when loading fails", async () => {
    (api.listRules as jest.Mock).mockRejectedValueOnce(new Error("down"));
    const { findByTestId } = render(<RulesBrowserScreen />);
    fireEvent.press(await findByTestId("rules-retry"));
    expect(api.listRules).toHaveBeenCalledTimes(2);
  });

  it("is replaced by a notice when the rule_engine flag is locked", () => {
    mockAccess = "locked";
    const { queryByTestId } = render(<RulesBrowserScreen />);
    expect(queryByTestId("rules-mine")).toBeNull();
    expect(api.listRules).not.toHaveBeenCalled();
  });
});

describe("RuleDetailScreen", () => {
  it("shows name, badges and the summary only", async () => {
    const { findByTestId, getByText, queryByText } = render(<RuleDetailScreen />);
    expect(await findByTestId("rule-detail")).toBeTruthy();
    expect(getByText("Admin rule")).toBeTruthy();
    expect(getByText("Negative")).toBeTruthy();
    expect(getByText("Career")).toBeTruthy();
    expect(getByText("Strength: 7")).toBeTruthy();
    expect(getByText("Strong career period")).toBeTruthy();
    expect(queryByText(/TREE|secret/)).toBeNull();
  });

  it("explains an unavailable rule", async () => {
    (api.getRule as jest.Mock).mockRejectedValue(new (api.ApiError as unknown as new (s: number) => Error)(403));
    const { findByTestId } = render(<RuleDetailScreen />);
    expect((await findByTestId("rule-error")).props.children).toBe("This rule is not available.");
  });
});
