export type AssuranceStatus = "PASS" | "BLOCK" | "UNCERTAIN";

export type AllergenMetadataStatus = "DECLARED" | "MISSING";

export interface AssuranceCheckItem {
  readonly id: string;
  readonly label: string;
  readonly status: AssuranceStatus;
  readonly summary: string;
  readonly detail: string;
}

export interface SessionSummary {
  readonly authenticated: boolean;
  readonly displayName?: string;
}

export interface NavItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly implemented: boolean;
  readonly phaseNote?: string;
}

export interface ApiErrorEnvelope {
  readonly success: false;
  readonly error: string;
  readonly message: string;
  readonly details?: ReadonlyArray<{ field: string; message: string }>;
}
