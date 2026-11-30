/**
 * @jest-environment jsdom
 */
/**
 * Tests for `AdminTable` (Task 4 of the admin portal UI cleanup): a real
 * `<table>` with `thead`/`tbody`, one header cell per column, one row per
 * entry (`rowKey` for the React key, optional `rowTestId` for
 * `data-testid`), each cell carrying `data-label={column.header}` so CSS
 * can render stacked labelled rows at narrow widths, and an `empty` node
 * rendered in place of tbody rows when there are none.
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { AdminTable, type AdminColumn } from "./AdminTable";

interface Row {
  id: string;
  label: string;
  price: number;
}

const columns: AdminColumn<Row>[] = [
  { key: "label", header: "Label", render: (row) => row.label },
  { key: "price", header: "Price", render: (row) => `₹${row.price}` },
];

const rows: Row[] = [
  { id: "pack-500", label: "Starter", price: 1000 },
  { id: "pack-1000", label: "Popular", price: 2000 },
];

describe("AdminTable", () => {
  it("renders a real table with a header row and one body row per item", () => {
    render(<AdminTable columns={columns} rows={rows} rowKey={(row) => row.id} />);

    const table = screen.getByRole("table");
    expect(table.querySelector("thead")).toBeInTheDocument();
    expect(table.querySelector("tbody")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Label" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Price" })).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(3); // 1 header + 2 body
  });

  it("renders each row's cells with the column's rendered content", () => {
    render(<AdminTable columns={columns} rows={rows} rowKey={(row) => row.id} />);

    expect(screen.getByRole("cell", { name: "Starter" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "₹1000" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Popular" })).toBeInTheDocument();
  });

  it("labels every cell with its column header via data-label (stacked-rows affordance)", () => {
    render(<AdminTable columns={columns} rows={rows} rowKey={(row) => row.id} />);

    const starterCell = screen.getByRole("cell", { name: "Starter" });
    expect(starterCell).toHaveAttribute("data-label", "Label");
    const priceCell = screen.getByRole("cell", { name: "₹1000" });
    expect(priceCell).toHaveAttribute("data-label", "Price");
  });

  it("applies rowTestId to the matching row's data-testid", () => {
    render(
      <AdminTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        rowTestId={(row) => `pack-row-${row.id}`}
      />,
    );

    expect(screen.getByTestId("pack-row-pack-500")).toBeInTheDocument();
    expect(screen.getByTestId("pack-row-pack-1000")).toBeInTheDocument();
    expect(screen.getByTestId("pack-row-pack-500").tagName).toBe("TR");
  });

  it("renders the empty node in place of tbody rows when rows is empty", () => {
    render(
      <AdminTable
        columns={columns}
        rows={[]}
        rowKey={(row) => row.id}
        empty={<p>No packs yet.</p>}
      />,
    );

    expect(screen.getByText("No packs yet.")).toBeInTheDocument();
    expect(screen.getByRole("table").querySelector("tbody tr")).not.toBeInTheDocument();
  });

  it("renders nothing extra when rows are empty and no empty node is given", () => {
    render(<AdminTable columns={columns} rows={[]} rowKey={(row) => row.id} />);

    expect(screen.getByRole("table").querySelector("tbody tr")).not.toBeInTheDocument();
  });

  it("passes data-testid to the table element", () => {
    render(
      <AdminTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        data-testid="packs-table"
      />,
    );

    expect(screen.getByTestId("packs-table")).toBeInTheDocument();
  });
});
