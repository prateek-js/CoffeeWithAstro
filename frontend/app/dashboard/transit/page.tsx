import { redirect } from "next/navigation";

export default function MoonTransitPage() {
  redirect("/dashboard/chart?view=transit");
}

