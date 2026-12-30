import { fireEvent, screen, within } from "@testing-library/react-native";
import { dark, light } from "@wearwise/tokens";
import { useState } from "react";
import { toast as sonnerToast } from "sonner-native";

import {
  type BoardPiece,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FilterChip,
  ItemPhoto,
  OutfitBoard,
  PhotoTile,
  RemovableChip,
  Select,
  SheetContent,
  type SlotInfo,
  Skeleton,
  SwatchStrip,
  Switch,
  TextField,
  toast,
} from "../components";
import { StyleGuide } from "../features/styleguide/StyleGuide";
import { type Scheme } from "../theme";
import { renderThemed } from "../test/render";

const SLOTS: SlotInfo[] = [
  { id: "top", role: "core", position: 1 },
  { id: "bottom", role: "core", position: 2 },
  { id: "footwear", role: "core", position: 3 },
  { id: "layer", role: "core", position: 4 },
  { id: "watch", role: "accessory", position: 5 },
];
const FAMILY_HEX = new Map<string, string | null>([
  ["navy", "#1f2a44"],
  ["beige", "#d8c7a8"],
]);
const PIECES: BoardPiece[] = [
  { slot: "watch", name: "A deleted watch", removed: true, item: null },
  {
    slot: "layer",
    name: "Jacket",
    removed: false,
    item: {
      category_id: "casual_jacket",
      color_primary: "navy",
      color_hex: "#223355",
      photo: null,
    },
  },
  {
    slot: "bottom",
    name: "Trousers",
    removed: false,
    item: {
      category_id: "chinos",
      color_primary: "beige",
      color_hex: null,
      photo: null,
    },
  },
  {
    slot: "top",
    name: "Shirt",
    removed: false,
    item: {
      category_id: "casual_shirt",
      color_primary: "navy",
      color_hex: null,
      photo: null,
    },
  },
];

// Every primitive but the skeleton (its pulse depends on time; tested below), drawn in each theme. A snapshot changes only when a component's look does.
const gallery = (
  <>
    <Button label="Save outfit" onPress={() => {}} />
    <Button label="Edit" variant="secondary" onPress={() => {}} />
    <Button label="Skip for now" variant="quiet" onPress={() => {}} />
    <Button label="Delete account" variant="destructive" onPress={() => {}} />
    <Button label="Saving" loading onPress={() => {}} />
    <Button label="Off" disabled onPress={() => {}} />
    <TextField label="Name" hint="As you'd like to be called" />
    <TextField label="Email" error="Enter an email address." />
    <Select
      label="Occasion"
      value="work"
      onChange={() => {}}
      options={[{ value: "work", label: "Work" }]}
    />
    <FilterChip label="Tops" selected onPress={() => {}} />
    <FilterChip label="Shoes" selected={false} onPress={() => {}} />
    <RemovableChip label="Blue" onRemove={() => {}} />
    <Card>
      <></>
    </Card>
    <Card highlight>
      <></>
    </Card>
    <PhotoTile name="Shirt" detail="Navy · Shirt">
      <ItemPhoto
        photo={null}
        alt="Shirt, navy shirt"
        kind={{ category_id: "casual_shirt" }}
        hex="#1f2a44"
      />
    </PhotoTile>
    <EmptyState title="Your wardrobe is empty" message="Add your first item." />
    <ErrorState title="Couldn't load your wardrobe" message="Try again." />
    <OutfitBoard pieces={PIECES} slots={SLOTS} familyHex={FAMILY_HEX} />
    <SwatchStrip pieces={PIECES} familyHex={FAMILY_HEX} />
  </>
);

describe.each<Scheme>(["light", "dark"])("in %s", (scheme) => {
  test("the primitives look as they did", async () => {
    const { toJSON } = await renderThemed(gallery, scheme);
    expect(toJSON()).toMatchSnapshot();
  });

  test("the primary button is denim with on-ink text, from the tokens", async () => {
    const colors = scheme === "dark" ? dark : light;
    await renderThemed(
      <Button label="Save outfit" onPress={() => {}} />,
      scheme,
    );
    expect(screen.getByRole("button", { name: "Save outfit" })).toHaveStyle({
      backgroundColor: colors.denim,
    });
    expect(screen.getByText("Save outfit")).toHaveStyle({
      color: colors["on-ink"],
    });
  });
});

describe("Button", () => {
  test("presses", async () => {
    const onPress = jest.fn();
    await renderThemed(<Button label="Add item" onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Add item" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test("ignores presses while loading, and says it's busy", async () => {
    const onPress = jest.fn();
    await renderThemed(<Button label="Saving" loading onPress={onPress} />);
    const button = screen.getByRole("button", { name: "Saving" });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
    expect(button).toBeBusy();
    expect(button).toBeDisabled();
  });

  test("ignores presses when disabled", async () => {
    const onPress = jest.fn();
    await renderThemed(<Button label="Off" disabled onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Off" }));
    expect(onPress).not.toHaveBeenCalled();
  });

  test("is at least 44 points tall", async () => {
    await renderThemed(<Button label="Add item" onPress={() => {}} />);
    expect(screen.getByRole("button", { name: "Add item" })).toHaveStyle({
      minHeight: 44,
    });
  });
});

describe("TextField", () => {
  test("is named by its label and shows the error instead of the hint", async () => {
    await renderThemed(
      <TextField
        label="Email"
        hint="We'll send a link"
        error="Enter an email address."
      />,
    );
    expect(screen.getByLabelText("Email")).toBeOnTheScreen();
    expect(screen.getByText("Enter an email address.")).toBeOnTheScreen();
    expect(screen.queryByText("We'll send a link")).toBeNull();
  });

  test("passes typing through", async () => {
    const onChangeText = jest.fn();
    await renderThemed(<TextField label="Name" onChangeText={onChangeText} />);
    await fireEvent.changeText(screen.getByLabelText("Name"), "Asha");
    expect(onChangeText).toHaveBeenCalledWith("Asha");
  });
});

describe("Select", () => {
  function Picker() {
    const [value, setValue] = useState<string | null>(null);
    return (
      <Select
        label="Occasion"
        value={value}
        onChange={setValue}
        options={[
          { value: "casual", label: "Casual" },
          { value: "work", label: "Work" },
        ]}
      />
    );
  }

  test("opens the choices, picks one, and closes", async () => {
    await renderThemed(<Picker />);
    await fireEvent.press(
      screen.getByRole("button", { name: "Occasion: not chosen" }),
    );
    await fireEvent.press(screen.getByRole("radio", { name: "Work" }));
    expect(
      screen.getByRole("button", { name: "Occasion: Work" }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  test("marks the chosen option", async () => {
    await renderThemed(<Picker />);
    await fireEvent.press(
      screen.getByRole("button", { name: "Occasion: not chosen" }),
    );
    await fireEvent.press(screen.getByRole("radio", { name: "Casual" }));
    await fireEvent.press(
      screen.getByRole("button", { name: "Occasion: Casual" }),
    );
    expect(screen.getByRole("radio", { name: "Casual" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Work" })).not.toBeChecked();
  });
});

describe("Chips", () => {
  test("a filter chip says whether it's on", async () => {
    const onPress = jest.fn();
    await renderThemed(<FilterChip label="Tops" selected onPress={onPress} />);
    const chip = screen.getByRole("togglebutton", { name: "Tops" });
    expect(chip.props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
  });

  test("a removable chip's button names what it removes", async () => {
    const onRemove = jest.fn();
    await renderThemed(<RemovableChip label="Blue" onRemove={onRemove} />);
    await fireEvent.press(screen.getByRole("button", { name: "Remove Blue" }));
    expect(onRemove).toHaveBeenCalled();
  });
});

/** The colours the drawing under this label is filled with. */
function fills(label: string): string[] {
  return screen
    .getByLabelText(label)
    .queryAll((node) => node.type === "RNSVGPath")
    .map((path) => path.props.fill)
    .filter((fill) => fill !== null)
    .map(({ payload }) => {
      const rgb = (payload & 0xffffff).toString(16).padStart(6, "0");
      return `#${rgb}`;
    });
}

describe("OutfitBoard", () => {
  test("core pieces go down the left in slot order; the layer and accessories down the right", async () => {
    await renderThemed(
      <OutfitBoard pieces={PIECES} slots={SLOTS} familyHex={FAMILY_HEX} />,
    );
    const left = within(screen.getByLabelText("Main pieces"));
    const right = within(screen.getByLabelText("Layer and accessories"));
    expect(
      left.getAllByText(/Shirt|Trousers/).map((t) => t.props.children),
    ).toEqual(["Shirt", "Trousers"]);
    expect(right.getByText("Jacket")).toBeOnTheScreen();
    expect(right.getByText("Removed")).toBeOnTheScreen();
  });

  test("a piece without a photo is drawn in its colour, named for screen readers", async () => {
    await renderThemed(
      <OutfitBoard pieces={PIECES} slots={SLOTS} familyHex={FAMILY_HEX} />,
    );
    expect(fills("Trousers, no photo")).toEqual(["#d8c7a8"]);
    // A measured colour wins over the family's.
    expect(fills("Jacket, no photo")).toEqual(["#223355"]);
  });

  test("a kind with no drawing is a block of its colour", async () => {
    await renderThemed(
      <ItemPhoto
        photo={null}
        alt="Brooch"
        kind={{ category_id: "custom_1", slot: "other_accessory" }}
        hex="#223355"
      />,
    );
    expect(screen.getByLabelText("Brooch, no photo")).toHaveStyle({
      backgroundColor: "#223355",
    });
  });

  test("the small board leaves the names out", async () => {
    await renderThemed(
      <OutfitBoard
        pieces={PIECES}
        slots={SLOTS}
        familyHex={FAMILY_HEX}
        size="small"
      />,
    );
    expect(screen.queryByText("Shirt")).toBeNull();
  });

  test("the swatch strip skips removed pieces", async () => {
    const { toJSON } = await renderThemed(
      <SwatchStrip pieces={PIECES} familyHex={FAMILY_HEX} />,
    );
    const strip = toJSON() as { children: unknown[] };
    expect(strip.children).toHaveLength(3);
  });

  test("no colours, no strip", async () => {
    const { toJSON } = await renderThemed(
      <SwatchStrip pieces={[PIECES[0]]} familyHex={FAMILY_HEX} />,
    );
    expect(toJSON()).toBeNull();
  });
});

describe("States", () => {
  test("a skeleton is a tile-coloured block that screen readers skip", async () => {
    const { toJSON } = await renderThemed(<Skeleton height={20} />);
    const block = toJSON() as unknown as {
      props: { style: object[]; accessibilityElementsHidden: boolean };
    };
    expect(block.props.accessibilityElementsHidden).toBe(true);
    expect(block.props.style[0]).toMatchObject({
      height: 20,
      backgroundColor: light.tile,
    });
  });

  test("an error is announced as an alert", async () => {
    await renderThemed(
      <ErrorState
        title="Couldn't load"
        message="Check your connection."
        action={<Button label="Try again" onPress={() => {}} />}
      />,
    );
    expect(
      screen.getByRole("alert", {
        name: "Couldn't load. Check your connection.",
      }),
    ).toBeOnTheScreen();
    // The button isn't swallowed by the alert.
    expect(screen.getByRole("button", { name: "Try again" })).toBeOnTheScreen();
  });

  test("an empty state's title is a heading", async () => {
    await renderThemed(
      <EmptyState
        title="Your wardrobe is empty"
        message="Add your first item."
      />,
    );
    expect(
      screen.getByRole("header", { name: "Your wardrobe is empty" }),
    ).toBeOnTheScreen();
  });

  test("sheet content has a heading and its actions", async () => {
    await renderThemed(
      <SheetContent
        title="Filters"
        actions={<Button label="Show results" onPress={() => {}} />}
      >
        <></>
      </SheetContent>,
    );
    expect(screen.getByRole("header", { name: "Filters" })).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Show results" }),
    ).toBeOnTheScreen();
  });

  test("a pressable photo tile is read as its name and detail", async () => {
    const onPress = jest.fn();
    await renderThemed(
      <PhotoTile name="Shirt" detail="Navy · Shirt" onPress={onPress}>
        <ItemPhoto photo={null} alt="Shirt" kind={null} hex={null} />
      </PhotoTile>,
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Shirt, Navy · Shirt" }),
    );
    expect(onPress).toHaveBeenCalled();
  });
});

test("toast is the shared toast", () => {
  toast("Outfit saved");
  expect(sonnerToast).toHaveBeenCalledWith("Outfit saved");
});

test("the style guide shows every section and switches theme", async () => {
  await renderThemed(<StyleGuide />);
  for (const name of [
    "Theme",
    "Colours",
    "Type",
    "Buttons",
    "Fields",
    "Chips",
    "Cards and tiles",
    "The outfit board",
    "Loading, empty and error",
  ]) {
    expect(screen.getByRole("header", { name })).toBeOnTheScreen();
  }
  await fireEvent.press(screen.getByRole("togglebutton", { name: "Dark" }));
  expect(
    screen.getByRole("togglebutton", { name: "Dark" }).props.accessibilityState,
  ).toMatchObject({ checked: true });
});

test("a sample button in the style guide says it is a sample", async () => {
  await renderThemed(<StyleGuide />);
  await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
  expect(sonnerToast).toHaveBeenCalledWith(
    "“Edit” is a sample: it does nothing here",
  );
});

describe("Switch", () => {
  // Android draws the thumb in its own green when it's given no colour.
  it.each<[Scheme, string]>([
    ["light", light["on-ink"]],
    ["dark", dark["on-ink"]],
  ])("draws its thumb in our colours in the %s theme", async (scheme, on) => {
    await renderThemed(
      <>
        <Switch accessibilityLabel="On" value />
        <Switch accessibilityLabel="Off" value={false} />
      </>,
      scheme,
    );
    expect(screen.getByLabelText("On")).toHaveProp("thumbTintColor", on);
    expect(screen.getByLabelText("Off")).toHaveProp(
      "thumbTintColor",
      light.white,
    );
  });
});
