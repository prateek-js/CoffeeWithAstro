import { ActiveKundliGate } from "@/components/chrome/ActiveKundliGate";
import { ChartScreen } from "@/components/screens/ChartScreen";

/** Birth Chart tab: the active kundli's chart, like web's `/dashboard/chart`. */
export default function ChartTab() {
  return (
    <ActiveKundliGate>{(kundli) => <ChartScreen key={kundli.id} kundliId={kundli.id} />}</ActiveKundliGate>
  );
}
