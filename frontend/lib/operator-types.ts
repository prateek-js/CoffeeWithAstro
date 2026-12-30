export type ManagedOperatorPrincipal = {
  id: string;
  role: "ADMIN";
  kind: "MANAGED_OPERATOR";
  credentialsVersion: number;
};

export type LegacyGooglePrincipal = {
  id: string;
  role: "ADMIN";
  kind: "LEGACY_GOOGLE";
  credentialsVersion: null;
};

export type OperatorPrincipal = ManagedOperatorPrincipal | LegacyGooglePrincipal;

export type OperatorAccessResult =
  | { status: "authorized"; principal: OperatorPrincipal }
  | { status: "unauthenticated" }
  | { status: "forbidden" };

export type AdminUiSessionClaims =
  | { scope: "admin-ui"; kind: "LEGACY_GOOGLE" }
  | {
      scope: "admin-ui";
      kind: "MANAGED_OPERATOR";
      userId: string;
      operatorKind: "ADMIN_OPERATOR";
      operatorCredentialsVersion: number;
    };
