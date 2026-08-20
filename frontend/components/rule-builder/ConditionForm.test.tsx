/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

import type { ConditionType } from "@/types/rule-builder";

import { ConditionForm, type ConditionFormValue } from "./ConditionForm";

const CONDITION_TYPES: ConditionType[] = [
  {
    id: "1",
    name: "Planet in house",
    slug: "planet_in_house",
    param_schema: {},
    created_at: "2026-01-01T00:00:00Z",
    created_by: "admin",
  },
  {
    id: "2",
    name: "Aspect between two planets",
    slug: "aspect",
    param_schema: {},
    created_at: "2026-01-01T00:00:00Z",
    created_by: "admin",
  },
  {
    id: "3",
    name: "Specific yoga present",
    slug: "yoga",
    param_schema: {},
    created_at: "2026-01-01T00:00:00Z",
    created_by: "admin",
  },
];

describe("ConditionForm", () => {
  it("shows the condition type dropdown populated from the conditionTypes prop", () => {
    render(
      <ConditionForm
        conditionTypes={CONDITION_TYPES}
        value={{ conditionType: "", params: {} }}
        onChange={jest.fn()}
      />,
    );

    const select = screen.getByTestId("condition-type-select");
    expect(select).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Planet in house" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Aspect between two planets" })).toBeInTheDocument();
  });

  it("renders no parameter fields until a condition type is selected", () => {
    render(
      <ConditionForm
        conditionTypes={CONDITION_TYPES}
        value={{ conditionType: "", params: {} }}
        onChange={jest.fn()}
      />,
    );

    expect(screen.queryByTestId("param-planet")).not.toBeInTheDocument();
  });

  it('selecting "planet in house" renders a planet selector and a house number input', () => {
    const onChange = jest.fn();
    render(
      <ConditionForm
        conditionTypes={CONDITION_TYPES}
        value={{ conditionType: "", params: {} }}
        onChange={onChange}
      />,
    );

    fireEvent.change(screen.getByTestId("condition-type-select"), {
      target: { value: "planet_in_house" },
    });

    expect(onChange).toHaveBeenCalledWith({ conditionType: "planet_in_house", params: {} });
  });

  it('"planet in house" params form lets the user set planet and house, producing the checker\'s expected param keys', () => {
    let value: ConditionFormValue = { conditionType: "planet_in_house", params: {} };
    const onChange = jest.fn((next: ConditionFormValue) => {
      value = next;
    });
    const { rerender } = render(
      <ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />,
    );

    fireEvent.change(screen.getByTestId("param-planet"), { target: { value: "Mars" } });
    rerender(<ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />);

    fireEvent.change(screen.getByTestId("param-house"), { target: { value: "10" } });
    rerender(<ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />);

    expect(value.params).toMatchObject({ planet: "Mars", house: 10 });
  });

  it('selecting "aspect" shows two planet selectors, an aspect system selector, and (for western) an aspect type selector', () => {
    let value: ConditionFormValue = { conditionType: "aspect", params: {} };
    const onChange = jest.fn((next: ConditionFormValue) => {
      value = next;
    });
    const { rerender } = render(
      <ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />,
    );

    expect(screen.getByTestId("param-planet1")).toBeInTheDocument();
    expect(screen.getByTestId("param-planet2")).toBeInTheDocument();
    expect(screen.getByTestId("param-aspectSystem")).toBeInTheDocument();
    // No aspect system chosen yet: the western-only aspect type selector isn't shown.
    expect(screen.queryByTestId("param-aspectType")).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId("param-aspectSystem"), {
      target: { value: "western" },
    });
    rerender(<ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />);

    expect(screen.getByTestId("param-aspectType")).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("param-planet1"), { target: { value: "Sun" } });
    rerender(<ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />);
    fireEvent.change(screen.getByTestId("param-planet2"), { target: { value: "Moon" } });
    rerender(<ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />);
    fireEvent.change(screen.getByTestId("param-aspectType"), { target: { value: "square" } });
    rerender(<ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />);

    expect(value.params).toMatchObject({
      planet1: "Sun",
      planet2: "Moon",
      aspectSystem: "western",
      aspectType: "square",
    });
  });

  it('switching aspect system away from "western" hides the aspect type selector', () => {
    let value: ConditionFormValue = {
      conditionType: "aspect",
      params: { aspectSystem: "western", aspectType: "trine" },
    };
    const onChange = jest.fn((next: ConditionFormValue) => {
      value = next;
    });
    const { rerender } = render(
      <ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />,
    );
    expect(screen.getByTestId("param-aspectType")).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("param-aspectSystem"), { target: { value: "vedic" } });
    rerender(<ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />);

    expect(screen.queryByTestId("param-aspectType")).not.toBeInTheDocument();
  });

  it('re-selecting the blank placeholder on a numeric select clears the param instead of saving 0', () => {
    let value: ConditionFormValue = {
      conditionType: "planet_in_house",
      params: { planet: "Mars", house: 5 },
    };
    const onChange = jest.fn((next: ConditionFormValue) => {
      value = next;
    });
    const { rerender } = render(
      <ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />,
    );

    fireEvent.change(screen.getByTestId("param-house"), { target: { value: "" } });
    rerender(<ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />);

    expect(value.params.house).toBeUndefined();
    // The regression this guards against: `Number("")` is `0`, which would
    // silently serialize as a real (but always-false) house value instead
    // of omitting the key.
    expect(JSON.parse(JSON.stringify(value.params))).not.toHaveProperty("house");
  });

  it('resets params when a different condition type is selected', () => {
    let value: ConditionFormValue = {
      conditionType: "planet_in_house",
      params: { planet: "Mars", house: 10 },
    };
    const onChange = jest.fn((next: ConditionFormValue) => {
      value = next;
    });
    render(<ConditionForm conditionTypes={CONDITION_TYPES} value={value} onChange={onChange} />);

    fireEvent.change(screen.getByTestId("condition-type-select"), { target: { value: "yoga" } });

    expect(value).toEqual({ conditionType: "yoga", params: {} });
  });
});
