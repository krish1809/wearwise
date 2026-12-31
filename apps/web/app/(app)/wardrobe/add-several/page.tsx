import type { Metadata } from "next";

import { AddSeveralContent } from "./add-several-content";

export const metadata: Metadata = { title: "Add several · WearWise" };

export default function AddSeveralPage() {
  return <AddSeveralContent />;
}
