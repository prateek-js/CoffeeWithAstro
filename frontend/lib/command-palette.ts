export interface Command {
  id: string;
  label: string;
  /** Section heading in the palette. */
  group: string;
  /** Right-aligned secondary text. */
  hint?: string;
  /** Extra words that should match the command but are not shown. */
  keywords?: string[];
  /** Marks the command that reflects the current state (current page, current view). */
  active?: boolean;
  /** Hidden until the user types, so long lists do not flood the empty palette. */
  queryOnly?: boolean;
  run: () => void;
}

function wordStarts(text: string, token: string): boolean {
  return text.split(/[\s\-_/·:]+/).some((word) => word.startsWith(token));
}

function tokenScore(command: Command, token: string): number {
  const label = command.label.toLowerCase();
  if (label.startsWith(token)) return 100;
  if (wordStarts(label, token)) return 80;
  if (label.includes(token)) return 60;
  const rest = [command.group, command.hint ?? "", ...(command.keywords ?? [])].join(" ").toLowerCase();
  if (wordStarts(rest, token)) return 40;
  if (rest.includes(token)) return 30;
  return 0;
}

/**
 * Every query word must match somewhere (label, group, hint or keywords).
 * Better matches rank first; ties keep their registration order. With an
 * empty query, query-only commands are left out.
 */
export function filterCommands(commands: readonly Command[], query: string): Command[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return commands.filter((command) => !command.queryOnly);

  const scored: { command: Command; score: number; index: number }[] = [];
  commands.forEach((command, index) => {
    let total = 0;
    for (const token of tokens) {
      const score = tokenScore(command, token);
      if (score === 0) return;
      total += score;
    }
    scored.push({ command, score: total, index });
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map((entry) => entry.command);
}

export interface CommandSection {
  group: string;
  commands: Command[];
}

/** Sections in order of first appearance, so the best match decides where a section sits. */
export function groupCommands(commands: readonly Command[]): CommandSection[] {
  const sections: CommandSection[] = [];
  for (const command of commands) {
    const section = sections.find((entry) => entry.group === command.group);
    if (section) section.commands.push(command);
    else sections.push({ group: command.group, commands: [command] });
  }
  return sections;
}
