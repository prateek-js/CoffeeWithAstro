import Link from "next/link";

import { SectionHeading } from "@/components/ui/SectionHeading";

export default function AdminHomePage() {
  return (
    <div className="flex flex-col gap-4">
      <SectionHeading
        title="Admin control panel"
        subtitle="Manage condition types, categories, view all rules across every user, verify rules against saved kundlis, and consult deployment runbooks."
      />
      <div className="flex flex-col gap-2">
        <Link href="/admin/condition-types" className="underline underline-offset-4">
          Condition Types
        </Link>
        <Link href="/admin/categories" className="underline underline-offset-4">
          Categories
        </Link>
        <Link href="/admin/rules" className="underline underline-offset-4">
          All Rules
        </Link>
        <Link href="/admin/users" className="underline underline-offset-4">
          Users
        </Link>
        <Link href="/admin/credit-packs" className="underline underline-offset-4">
          Credit Packs
        </Link>
        <Link href="/admin/settings" className="underline underline-offset-4">
          Settings
        </Link>
        <Link href="/admin/verify" className="underline underline-offset-4">
          Rule Verification
        </Link>
        <Link href="/admin/deployment" className="underline underline-offset-4">
          Deployment Hub
        </Link>
      </div>
    </div>
  );
}
