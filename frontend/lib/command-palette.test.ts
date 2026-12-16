import { filterCommands, groupCommands, type Command } from "./command-palette";
import { DASHBOARD_TABS } from "./dashboard-tabs";

const run = () => {};
const cmd = (id: string, label: string, extra: Partial<Command> = {}): Command => ({
  id,
  label,
  group: "Go to",
  run,
  ...extra,
});

const COMMANDS = [
  cmd("brew", "Daily Brew"),
  cmd("chart", "Birth Chart"),
  cmd("saved", "Saved Charts"),
  cmd("dream", "Dream Oracle", { keywords: ["swapna"] }),
  cmd("varga", "Show D9 Navamsa", { group: "Divisional charts", queryOnly: true, keywords: ["varga"] }),
];

describe("filterCommands", () => {
  it("lists everything except query-only commands for an empty query", () => {
    expect(filterCommands(COMMANDS, "").map((c) => c.id)).toEqual(["brew", "chart", "saved", "dream"]);
    expect(filterCommands(COMMANDS, "   ").map((c) => c.id)).toEqual(["brew", "chart", "saved", "dream"]);
  });

  it("matches case-insensitively and finds query-only commands once typing starts", () => {
    expect(filterCommands(COMMANDS, "NAVAMSA").map((c) => c.id)).toEqual(["varga"]);
    expect(filterCommands(COMMANDS, "d9").map((c) => c.id)).toEqual(["varga"]);
  });

  it("requires every word to match", () => {
    expect(filterCommands(COMMANDS, "saved charts").map((c) => c.id)).toEqual(["saved"]);
    expect(filterCommands(COMMANDS, "saved dream")).toEqual([]);
  });

  it("matches hidden keywords and the group name", () => {
    expect(filterCommands(COMMANDS, "swapna").map((c) => c.id)).toEqual(["dream"]);
    expect(filterCommands(COMMANDS, "divisional").map((c) => c.id)).toEqual(["varga"]);
  });

  it("ranks a label prefix above a word start above a substring above a keyword", () => {
    const ranked = filterCommands(
      [
        cmd("kw", "Zodiac wheel", { keywords: ["chart"] }),
        cmd("sub", "Switch to Jaimini archart"),
        cmd("word", "Birth Chart"),
        cmd("prefix", "Chart settings"),
      ],
      "chart",
    );
    expect(ranked.map((c) => c.id)).toEqual(["prefix", "word", "sub", "kw"]);
  });

  it("keeps registration order between equal matches", () => {
    expect(filterCommands([cmd("a", "Open Asha"), cmd("b", "Open Bharat")], "open").map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("offers the registered Research Lab through the same registry", () => {
    const registered: Command[] = DASHBOARD_TABS.map((tab) => ({ id: `page:${tab.href}`, label: tab.name, group: "Go to", run }));
    expect(filterCommands(registered, "research lab").map((command) => command.id)).toEqual(["page:/dashboard/research-lab"]);
  });

  it("returns nothing when nothing matches", () => {
    expect(filterCommands(COMMANDS, "zzz")).toEqual([]);
  });

  it("makes the registered Chart Lab dashboard tab searchable like GlobalCommands", () => {
    const registered: Command[] = DASHBOARD_TABS.map((tab) => ({
      id: `page:${tab.href}`,
      label: tab.name,
      group: "Go to",
      run,
    }));
    expect(filterCommands(registered, "chart lab").map((command) => command.id)).toEqual([
      "page:/dashboard/chart-lab",
    ]);
  });
});

describe("groupCommands", () => {
  it("groups by first appearance and keeps order inside a group", () => {
    const sections = groupCommands([
      cmd("a", "A", { group: "One" }),
      cmd("b", "B", { group: "Two" }),
      cmd("c", "C", { group: "One" }),
    ]);
    expect(sections.map((s) => [s.group, s.commands.map((c) => c.id)])).toEqual([
      ["One", ["a", "c"]],
      ["Two", ["b"]],
    ]);
  });

  it("returns no sections for no commands", () => {
    expect(groupCommands([])).toEqual([]);
  });
});
