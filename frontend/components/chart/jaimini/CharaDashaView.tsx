import { useMemo } from "react";

import { DashaTimeline } from "@/components/chart/DashaTimeline";
import {
  CHARA_DASHA_LEVEL_NAMES,
  SIGN_SYMBOLS,
  charaDashaToTree,
} from "@/lib/jaimini";
import type { CharaDasha } from "@/types/chart";

export interface CharaDashaViewProps {
  chara: CharaDasha;
}

export function CharaDashaView({ chara }: CharaDashaViewProps) {
  const tree = useMemo(() => charaDashaToTree(chara), [chara]);

  return (
    <div className="flex flex-col gap-4" data-testid="chara-dasha-view">
      <p className="text-sm text-foreground/60">
        Sign-based dasha (K.N. Rao). It starts at birth with the Lagna sign and runs{" "}
        {chara.direction === "forward" ? "forward" : "in reverse"} through the zodiac; each sign runs
        for the distance to its lord. A second cycle follows, with each sign running 12 minus its
        first-cycle years.
      </p>
      <DashaTimeline
        dashas={tree}
        title="Chara Dasha"
        levelNames={CHARA_DASHA_LEVEL_NAMES}
        symbols={SIGN_SYMBOLS}
      />
    </div>
  );
}
