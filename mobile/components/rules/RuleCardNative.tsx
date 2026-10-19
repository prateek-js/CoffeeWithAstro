import { Text, View } from "react-native";

import { Badge, Card } from "@/components/ui";
import type { RuleData } from "@/lib/api";
import { SENTIMENT_BADGE_VARIANT, SENTIMENT_LABEL } from "@/lib/sentiment";
import { fonts, useTheme } from "@/lib/theme";

/**
 * Read-only rule row (native port of web's `RuleCard`, without edit/delete —
 * the rule builder is out of scope on mobile). Takes only display fields; no
 * condition tree ever reaches this component.
 */
export interface RuleCardNativeProps {
  rule: Pick<RuleData, "id" | "name" | "sentiment" | "strength" | "is_admin_rule">;
  categoryName: string;
  onPress?: () => void;
}

export function RuleCardNative({ rule, categoryName, onPress }: RuleCardNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <Card onPress={onPress} testID={`rule-row-${rule.id}`} style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <Text style={{ color: c.foreground, fontFamily: fonts.sans, fontSize: 16, fontWeight: "600", flex: 1 }}>
          {rule.name}
        </Text>
        {rule.is_admin_rule && <Badge variant="primary">Admin</Badge>}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <Badge variant="neutral">{categoryName}</Badge>
        <Badge variant={SENTIMENT_BADGE_VARIANT[rule.sentiment]}>{SENTIMENT_LABEL[rule.sentiment]}</Badge>
        <Text style={{ color: c.foreground, opacity: 0.7, fontSize: 12 }}>Strength: {rule.strength}</Text>
      </View>
    </Card>
  );
}
