import { fireEvent, render, waitFor } from "@testing-library/react-native";

import { KundliFormNative } from "../KundliFormNative";

const setup = (props: Partial<React.ComponentProps<typeof KundliFormNative>> = {}) => {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  const utils = render(
    <KundliFormNative submitLabel="Save" submittingLabel="Saving…" onSubmit={onSubmit} {...props} />,
  );
  return { onSubmit, ...utils };
};

describe("KundliFormNative", () => {
  it("blocks submit and shows inline errors for invalid input", async () => {
    const { onSubmit, getByTestId, findByText } = setup();
    fireEvent.press(getByTestId("submit-kundli-button"));
    expect(await findByText("Name is required.")).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rejects a malformed time", async () => {
    const { onSubmit, getByTestId } = setup({
      initialValues: { name: "Asha", dateOfBirth: "1990-05-12", timeOfBirth: "25:99", placeOfBirth: "Delhi" },
    });
    fireEvent.press(getByTestId("submit-kundli-button"));
    await waitFor(() => expect(onSubmit).not.toHaveBeenCalled());
  });

  it("submits the entered values when valid", async () => {
    const { onSubmit, getByTestId } = setup({
      initialValues: { name: "Asha", dateOfBirth: "1990-05-12", timeOfBirth: "10:30", placeOfBirth: "Delhi" },
    });
    fireEvent.changeText(getByTestId("input-pob"), "Mumbai");
    fireEvent.press(getByTestId("submit-kundli-button"));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        name: "Asha",
        dateOfBirth: "1990-05-12",
        timeOfBirth: "10:30",
        placeOfBirth: "Mumbai",
      }),
    );
  });

  it("prefills initial values and shows the parent's submit error and header", () => {
    const { getByTestId, getByText } = setup({
      initialValues: { name: "Asha" },
      submitError: "Failed to save",
      header: <></>,
    });
    expect(getByTestId("input-name").props.value).toBe("Asha");
    expect(getByText("Failed to save")).toBeTruthy();
  });
});
