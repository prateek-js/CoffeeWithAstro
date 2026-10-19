import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { Badge, Button, Card, GlassCard, Input, ScreenBackground, SectionHeading, withAlpha } from "..";

describe("withAlpha", () => {
  it("converts #rrggbb to rgba", () => {
    expect(withAlpha("#d97706", 0.5)).toBe("rgba(217, 119, 6, 0.5)");
  });
  it("passes non-hex values through", () => {
    expect(withAlpha("transparent", 0.5)).toBe("transparent");
  });
});

describe("Button", () => {
  it("renders string children and fires onPress", () => {
    const onPress = jest.fn();
    render(<Button onPress={onPress}>Save</Button>);
    fireEvent.press(screen.getByText("Save"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("ignores presses while loading", () => {
    const onPress = jest.fn();
    render(
      <Button onPress={onPress} isLoading testID="btn">
        Saving…
      </Button>,
    );
    fireEvent.press(screen.getByTestId("btn"));
    expect(onPress).not.toHaveBeenCalled();
  });

  it("ignores presses when disabled", () => {
    const onPress = jest.fn();
    render(
      <Button onPress={onPress} disabled testID="btn">
        Go
      </Button>,
    );
    fireEvent.press(screen.getByTestId("btn"));
    expect(onPress).not.toHaveBeenCalled();
  });

  it.each(["primary", "secondary", "outline", "ghost", "danger", "dangerGhost"] as const)(
    "renders the %s variant",
    (variant) => {
      render(<Button variant={variant}>Label</Button>);
      expect(screen.getByText("Label")).toBeTruthy();
    },
  );
});

describe("Input", () => {
  it("shows the label and forwards text changes", () => {
    const onChangeText = jest.fn();
    render(<Input label="Name" onChangeText={onChangeText} testID="name" />);
    expect(screen.getByText("Name")).toBeTruthy();
    fireEvent.changeText(screen.getByTestId("name"), "Jane");
    expect(onChangeText).toHaveBeenCalledWith("Jane");
  });

  it("shows the error instead of helper text", () => {
    render(<Input error="Required" helperText="Hint" />);
    expect(screen.getByText("Required")).toBeTruthy();
    expect(screen.queryByText("Hint")).toBeNull();
  });

  it("shows helper text when there is no error", () => {
    render(<Input helperText="Hint" />);
    expect(screen.getByText("Hint")).toBeTruthy();
  });
});

describe("Badge / SectionHeading / Card / GlassCard / ScreenBackground", () => {
  it("Badge renders its label", () => {
    render(<Badge variant="success">Positive</Badge>);
    expect(screen.getByText("Positive")).toBeTruthy();
  });

  it("SectionHeading renders title, subtitle and action", () => {
    render(<SectionHeading title="Kundlis" subtitle="All charts" action={<Text>New</Text>} />);
    expect(screen.getByText("Kundlis")).toBeTruthy();
    expect(screen.getByText("All charts")).toBeTruthy();
    expect(screen.getByText("New")).toBeTruthy();
  });

  it("Card is pressable only when onPress is given", () => {
    const onPress = jest.fn();
    render(
      <Card onPress={onPress} testID="card">
        <Text>Body</Text>
      </Card>,
    );
    fireEvent.press(screen.getByTestId("card"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("GlassCard renders children", () => {
    render(
      <GlassCard>
        <Text>Inside</Text>
      </GlassCard>,
    );
    expect(screen.getByText("Inside")).toBeTruthy();
  });

  it("ScreenBackground renders children over the nebula layers", () => {
    render(
      <ScreenBackground>
        <Text>Screen</Text>
      </ScreenBackground>,
    );
    expect(screen.getByText("Screen")).toBeTruthy();
    expect(screen.getByTestId("screen-background-nebula-a")).toBeTruthy();
  });
});
