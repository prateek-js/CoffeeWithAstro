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

export type EnvironmentOperatorPrincipal = {
  id: string;
  role: "ADMIN";
  kind: "ENVIRONMENT_ADMIN";
  credentialsVersion: number;
};

/** Internal-only identity, never a customer/Google account or real inbox. */
export const ENVIRONMENT_OPERATOR_EMAIL = "environment-admin@operators.invalid";

export type OperatorPrincipal = ManagedOperatorPrincipal | EnvironmentOperatorPrincipal | LegacyGooglePrincipal;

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
    }
  | {
      scope: "admin-ui";
      kind: "ENVIRONMENT_ADMIN";
      userId: string;
      operatorKind: "ENVIRONMENT_ADMIN";
      operatorCredentialsVersion: number;
    };
