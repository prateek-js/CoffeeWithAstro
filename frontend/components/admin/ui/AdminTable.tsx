import type { JSX, ReactNode } from "react";

export interface AdminColumn<T> {
  key: string;
  header: string;
  render(row: T): ReactNode;
  className?: string;
}

export interface AdminTableProps<T> {
  columns: AdminColumn<T>[];
  rows: T[];
  /** React key for each row (stable row identity, e.g. the record id). */
  rowKey(row: T): string;
  /** Optional `data-testid` per row (e.g. `pack-row-${id}`). */
  rowTestId?(row: T): string | undefined;
  /** Rendered in place of tbody rows when `rows` is empty. */
  empty?: ReactNode;
  /** Forwards to the `<table>` element (e.g. `packs-table`). */
  "data-testid"?: string;
}

/**
 * The admin data table (Task 4 of the admin portal UI cleanup): a real
 * `<table>` (semantic header/body rows) where every body cell carries
 * `data-label={column.header}` — a hook for a future stacked-rows layout
 * (no CSS consumes it yet; at narrow widths the table degrades to the
 * wrapper's `overflow-x-auto` scroll) — plus an optional `empty` node for
 * the no-rows case (usually `EmptyState`).
 *
 * Deliberately unopinionated about row rendering: callers pass `render`
 * per column, so the converted pages keep their exact cell content,
 * toggles and test ids.
 */
export function AdminTable<T>({ columns, rows, rowKey, rowTestId, empty, "data-testid": testId }: AdminTableProps<T>): JSX.Element {
  return (
    <div className="overflow-x-auto">
      <table data-testid={testId} className="w-full border-collapse text-sm">
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={`border-b border-border px-3 py-2 text-left font-medium text-foreground/70 ${column.className ?? ""}`.trim()}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? null : (
            rows.map((row) => (
              <tr
                key={rowKey(row)}
                data-testid={rowTestId ? rowTestId(row) : undefined}
                className="border-b border-border/60 last:border-b-0"
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    // Future stacked-rows layout hook; no CSS consumes it yet.
                    data-label={column.header}
                    className={`px-3 py-2 align-middle ${column.className ?? ""}`.trim()}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
      {rows.length === 0 ? empty : null}
    </div>
  );
}
