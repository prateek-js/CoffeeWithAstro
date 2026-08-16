import Link from "next/link";

export interface KundliCardData {
  id: string;
  name: string;
  dateOfBirth: Date | string;
  timeOfBirth: string;
  placeOfBirth: string;
}

function formatDate(dateOfBirth: Date | string): string {
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) {
    return String(dateOfBirth);
  }
  return dob.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function KundliCard({ kundli }: { kundli: KundliCardData }) {
  return (
    <Link
      href={`/dashboard/kundlis/${kundli.id}`}
      className="block rounded-lg border border-black/10 p-4 transition hover:border-black/30 hover:shadow-sm dark:border-white/15 dark:hover:border-white/30"
    >
      <h3 className="text-lg font-medium">{kundli.name}</h3>
      <p className="text-sm text-foreground/70">
        {formatDate(kundli.dateOfBirth)} at {kundli.timeOfBirth}
      </p>
      <p className="text-sm text-foreground/70">{kundli.placeOfBirth}</p>
    </Link>
  );
}
