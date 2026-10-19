import { ActiveKundliGate } from "@/components/chrome/ActiveKundliGate";
import { DailyBrewScreen } from "@/components/screens/DailyBrewScreen";

/** Daily Brew tab: the active kundli's brew, like web's `/dashboard/daily-brew`. */
export default function BrewTab() {
  return (
    <ActiveKundliGate>
      {(kundli) => <DailyBrewScreen key={kundli.id} kundliId={kundli.id} embedded />}
    </ActiveKundliGate>
  );
}
