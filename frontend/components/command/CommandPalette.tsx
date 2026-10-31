"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useCommandPalette, useCommandPaletteOpen } from "@/components/command/CommandProvider";
import { filterCommands, groupCommands, type Command } from "@/lib/command-palette";

/** Mounts the dialog only while open, so the query and highlight reset every time. */
export function CommandPalette() {
  const { open } = useCommandPaletteOpen();
  if (!open || typeof document === "undefined") return null;
  return createPortal(<PaletteDialog />, document.body);
}

function PaletteDialog() {
  const { setOpen, commands } = useCommandPalette();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => filterCommands(commands, query), [commands, query]);
  const sections = useMemo(() => groupCommands(results), [results]);
  // Keyboard order is the order shown on screen: section by section.
  const ordered = useMemo(() => sections.flatMap((section) => section.commands), [sections]);
  const highlighted = Math.min(activeIndex, Math.max(ordered.length - 1, 0));

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    return () => previous?.focus?.();
  }, []);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${highlighted}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [highlighted]);

  function choose(command: Command) {
    setOpen(false);
    command.run();
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex(ordered.length === 0 ? 0 : (highlighted + 1) % ordered.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(ordered.length === 0 ? 0 : (highlighted - 1 + ordered.length) % ordered.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const command = ordered[highlighted];
      if (command) choose(command);
    }
  }

  let index = -1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[12vh] backdrop-blur-sm"
      onMouseDown={() => setOpen(false)}
      data-testid="command-palette-overlay"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border/80 bg-surface/95 text-foreground shadow-2xl backdrop-blur-2xl"
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-border/60 px-4 py-3">
          <SearchIcon />
          <input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-list"
            aria-activedescendant={ordered[highlighted] ? `command-${ordered[highlighted].id}` : undefined}
            placeholder="Jump to a page, chart, view or setting…"
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-foreground/40"
            data-testid="command-palette-input"
          />
          <kbd className="rounded border border-border px-1.5 py-0.5 text-[10px] text-foreground/50">Esc</kbd>
        </div>

        <div ref={listRef} id="command-palette-list" role="listbox" className="overflow-y-auto p-2">
          {ordered.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-foreground/50" data-testid="command-palette-empty">
              Nothing matches “{query}”.
            </p>
          )}
          {sections.map((section) => (
            <div key={section.group} className="mb-1" role="group" aria-label={section.group}>
              <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-widest text-foreground/40">
                {section.group}
              </p>
              {section.commands.map((command) => {
                index += 1;
                const position = index;
                const isHighlighted = position === highlighted;
                return (
                  <button
                    key={command.id}
                    id={`command-${command.id}`}
                    type="button"
                    role="option"
                    aria-selected={isHighlighted}
                    data-index={position}
                    data-testid={`command-${command.id}`}
                    onMouseMove={() => setActiveIndex(position)}
                    onClick={() => choose(command)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                      isHighlighted ? "bg-primary/15 text-foreground" : "text-foreground/80"
                    }`}
                  >
                    <span className="min-w-0 truncate">{command.label}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-foreground/50">
                      {command.hint && <span className="truncate">{command.hint}</span>}
                      {command.active && (
                        <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                          Current
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex items-center gap-4 border-t border-border/60 px-4 py-2 text-[11px] text-foreground/50">
          <span>↑↓ to move</span>
          <span>↵ to select</span>
          <span className="ml-auto">⌘K / Ctrl K to toggle</span>
        </div>
      </div>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg className="h-4 w-4 shrink-0 text-foreground/50" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
    </svg>
  );
}
