export type AnalyticsPayload = {
  sessionId: string;
  step: number;
  eventName: string;
  metadata?: Record<string, unknown>;
};

export function validAnalyticsPayload(value: unknown): value is AnalyticsPayload {
  if (!value || typeof value !== "object") {
    return false;
  }

  const payload = value as Partial<AnalyticsPayload>;
  return (
    typeof payload.sessionId === "string" &&
    typeof payload.step === "number" &&
    typeof payload.eventName === "string"
  );
}
