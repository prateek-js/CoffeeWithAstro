"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { Command } from "@/lib/command-palette";

/**
 * The command palette's registry. Pages and widgets add commands with
 * `useCommands`; the palette lists whatever is registered while it is
 * mounted. Registration lives in its own context with a stable function, so
 * a component that registers commands does not re-render when the registry
 * changes.
 */

interface RegistryApi {
  register: (owner: string, commands: Command[], order: number) => () => void;
}

interface OpenState {
  open: boolean;
  setOpen: (open: boolean) => void;
}

interface PaletteState extends OpenState {
  commands: Command[];
}

interface Entry {
  commands: Command[];
  order: number;
}

const RegistryContext = createContext<RegistryApi | null>(null);
const OpenContext = createContext<OpenState | null>(null);
const CommandsContext = createContext<Command[] | null>(null);

export function CommandProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Record<string, Entry>>({});

  const register = useCallback((owner: string, commands: Command[], order: number) => {
    setEntries((previous) => ({ ...previous, [owner]: { commands, order } }));
    return () =>
      setEntries((previous) => {
        const next = { ...previous };
        delete next[owner];
        return next;
      });
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const commands = useMemo(
    () =>
      Object.values(entries)
        .sort((a, b) => a.order - b.order)
        .flatMap((entry) => entry.commands),
    [entries],
  );

  const registry = useMemo(() => ({ register }), [register]);
  const openState = useMemo(() => ({ open, setOpen }), [open]);

  return (
    <RegistryContext.Provider value={registry}>
      <OpenContext.Provider value={openState}>
        <CommandsContext.Provider value={commands}>{children}</CommandsContext.Provider>
      </OpenContext.Provider>
    </RegistryContext.Provider>
  );
}

/**
 * Registers `commands` for as long as the caller is mounted. Lower `order`
 * lists first, so page-specific commands sit above the global ones. Does
 * nothing outside a provider, so components stay testable on their own.
 * Pass a memoised array: a new array on every render re-registers every time.
 */
export function useCommands(owner: string, commands: Command[], order = 0): void {
  const registry = useContext(RegistryContext);
  useEffect(() => registry?.register(owner, commands, order), [registry, owner, commands, order]);
}

/**
 * Whether the palette is open. Components that also register commands use
 * this (not `useCommandPalette`), so a change to the registry does not
 * re-render them and re-register in a loop.
 */
export function useCommandPaletteOpen(): OpenState {
  const state = useContext(OpenContext);
  if (!state) throw new Error("useCommandPaletteOpen must be used within a CommandProvider");
  return state;
}

/** Open state plus every registered command; for the palette itself. */
export function useCommandPalette(): PaletteState {
  const openState = useCommandPaletteOpen();
  const commands = useContext(CommandsContext);
  if (!commands) throw new Error("useCommandPalette must be used within a CommandProvider");
  return { ...openState, commands };
}
