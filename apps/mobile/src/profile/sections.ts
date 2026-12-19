import type { ReactNode } from "react";

import { AboutForm } from "./forms/AboutForm";
import { BudgetForm } from "./forms/BudgetForm";
import { MeasurementsForm } from "./forms/MeasurementsForm";
import { OccasionsForm } from "./forms/OccasionsForm";
import type { SectionFormProps } from "./forms/SectionForm";
import type { ProfileChanges } from "./profile";
import { SizesForm } from "./forms/SizesForm";
import { StyleForm } from "./forms/StyleForm";

export type ProfileSection = {
  id: string;
  title: string;
  /** One line under the title, saying why WearWise asks. */
  intro: string;
  Form: (props: SectionFormProps) => ReactNode;
  /** The fields this section saves, so Settings can clear exactly these. */
  fields: readonly (keyof ProfileChanges)[];
};

/** The six onboarding steps, in order, worded as on the website. Settings shows the same forms. */
export const PROFILE_SECTIONS: readonly ProfileSection[] = [
  {
    id: "about",
    title: "What you shop",
    intro: "So WearWise shows the right categories first.",
    Form: AboutForm,
    fields: ["sections", "city", "latitude", "longitude", "manual_weather"],
  },
  {
    id: "sizes",
    title: "Sizes and fit",
    intro: "Your usual sizes, so you don't have to remember them.",
    Form: SizesForm,
    fields: ["sizes", "fit_preference"],
  },
  {
    id: "measurements",
    title: "Measurements",
    intro: "Handy to have when a brand's sizes don't match your usual ones.",
    Form: MeasurementsForm,
    fields: ["height_cm", "measurements"],
  },
  {
    id: "occasions",
    title: "Occasions",
    intro: "WearWise will plan outfits around these.",
    Form: OccasionsForm,
    fields: ["occasion_ids"],
  },
  {
    id: "style",
    title: "Style and colours",
    intro: "What you like wearing, and what you'd rather not.",
    Form: StyleForm,
    fields: ["style_profile_ids", "preferred_colors", "avoided_colors"],
  },
  {
    id: "budget",
    title: "Budget",
    intro: "So suggestions to buy something stay within what you spend.",
    Form: BudgetForm,
    fields: ["budget_monthly", "category_budgets"],
  },
];
