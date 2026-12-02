import { describe, expect, it } from "vitest";
import { parseGoogleWorkspace } from "@/status/parsers/google-workspace";
import fixture from "../fixtures/status/google-workspace.json";

const GEMINI = "npdyhgECDJ6tB66MxXyo";
type RawIncident = Record<string, unknown>;

function incidents(): RawIncident[] {
  return structuredClone(fixture);
}

function ongoing(index: number, changes: RawIncident = {}): RawIncident {
  const incident = { ...incidents()[index], ...changes };
  delete incident.end;
  return incident;
}

describe("parseGoogleWorkspace", () => {
  it("reports ok when every Gemini incident has ended", () => {
    expect(parseGoogleWorkspace(fixture, GEMINI)).toEqual({ status: "ok" });
  });

  it("reports an ongoing disruption with its incident", () => {
    expect(parseGoogleWorkspace([...incidents(), ongoing(1)], GEMINI)).toEqual({
      status: "degraded",
      incident: {
        title:
          "Gemini App in Workspace and Gemini Side Panel (Gemini in Workspace) customers are experiencing “Something Went Wrong” errors.",
        url: "https://www.google.com/appsstatus/dashboard/incidents/CzZUn98mhTcEiCJo27Kv",
        updatedAt: Date.parse(String(incidents()[1]?.modified)),
      },
    });
  });

  it.each([
    ["SERVICE_INFORMATION", "ok"],
    ["SERVICE_DISRUPTION", "degraded"],
    ["SERVICE_OUTAGE", "down"],
    ["SERVICE_SOMETHING_NEW", "unknown"],
  ])("maps %s to %s", (status_impact, status) => {
    expect(parseGoogleWorkspace([ongoing(0, { status_impact })], GEMINI).status).toBe(status);
  });

  it("uses the most severe of several ongoing incidents", () => {
    const outage = ongoing(0, { status_impact: "SERVICE_OUTAGE" });
    const result = parseGoogleWorkspace([ongoing(1), outage], GEMINI);
    expect(result.status).toBe("down");
    expect(result.incident?.url).toMatch(/fJ4691Pe2g9KsTbP8g5F$/);
    expect(parseGoogleWorkspace([outage, ongoing(1)], GEMINI)).toEqual(result);
  });

  it("ignores ongoing incidents of other products", () => {
    expect(parseGoogleWorkspace([ongoing(2)], GEMINI)).toEqual({ status: "ok" });
  });

  it("links to the dashboard when the incident uri is unexpected", () => {
    const result = parseGoogleWorkspace([ongoing(1, { uri: "https://evil.example/x" })], GEMINI);
    expect(result.incident?.url).toBe("https://www.google.com/appsstatus/dashboard/");
  });

  it.each([
    ["no description", { external_desc: undefined }],
    ["only Markdown labels", { external_desc: "**Summary:**\n\n" }],
    ["an invalid date", { modified: "soon" }],
  ])("keeps the status but drops an incident with %s", (_, changes) => {
    expect(parseGoogleWorkspace([ongoing(1, changes)], GEMINI)).toEqual({ status: "degraded" });
  });

  it.each([
    ["missing affected products", { affected_products: undefined }],
    ["malformed affected products", { affected_products: ["Gemini", null] }],
  ])("ignores incidents with %s", (_, changes) => {
    expect(parseGoogleWorkspace([ongoing(1, changes)], GEMINI)).toEqual({ status: "ok" });
  });

  it.each([
    ["null", null],
    ["an object", { incidents: [] }],
    ["a string", "[]"],
  ])("returns unknown for %s", (_, json) => {
    expect(parseGoogleWorkspace(json, GEMINI)).toEqual({ status: "unknown" });
  });

  it("skips entries that are not objects", () => {
    expect(parseGoogleWorkspace([null, 1, "x"], GEMINI)).toEqual({ status: "ok" });
  });
});
