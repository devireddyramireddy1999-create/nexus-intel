/**
 * One source of truth for what colours mean, so a badge, a bar and an icon never disagree.
 *
 * Risk scores (0–100): 66+ is high (red), 54–65 is caution (yellow), below 54 is clear (green).
 * These match the posture words the server assigns (elevated / guarded / low in newsProvider.js),
 * so a badge's word and its colour always agree.
 * Severity labels: High/Critical is red, Medium is yellow, Low is neutral grey.
 */

export type RiskLevel = "high" | "caution" | "clear";
export type BadgeTone = "danger" | "warning" | "success" | "secondary";

export const RISK_HIGH = 66;
export const RISK_CAUTION = 54;

export const SIGNAL_HEX = {
  high: "#FF3B5C",
  caution: "#FFC81F",
  clear: "#22E07A",
} as const;

export function riskLevel(value: number): RiskLevel {
  if (value >= RISK_HIGH) return "high";
  if (value >= RISK_CAUTION) return "caution";
  return "clear";
}

export function riskBadgeTone(value: number): BadgeTone {
  const level = riskLevel(value);
  return level === "high" ? "danger" : level === "caution" ? "warning" : "success";
}

export function riskTextClass(value: number) {
  const level = riskLevel(value);
  return level === "high" ? "text-nexus-danger" : level === "caution" ? "text-nexus-ember" : "text-nexus-good";
}

export function severityBadgeTone(severity: string): BadgeTone {
  if (severity === "Critical" || severity === "High") return "danger";
  if (severity === "Medium") return "warning";
  return "secondary";
}
