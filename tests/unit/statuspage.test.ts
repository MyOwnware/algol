import { describe, expect, it } from "vitest";
import { parseStatuspage } from "@/status/parsers/statuspage";
import claude from "../fixtures/status/statuspage-claude.json";
import openai from "../fixtures/status/statuspage-openai.json";

const incident = {
  id: "k6j638b4nthq",
  name: "Elevated errors on claude.ai",
  status: "investigating",
  impact: "major",
  shortlink: "https://stspg.io/k6j638b4nthq",
  updated_at: "2026-12-02T05:10:19.330Z",
};

function withStatus(indicator: unknown, incidents: unknown[] = []): Record<string, unknown> {
  return { ...structuredClone(claude), status: { indicator, description: "" }, incidents };
}

describe("parseStatuspage", () => {
  it("reads an Atlassian Statuspage summary", () => {
    expect(parseStatuspage(claude)).toEqual({ status: "ok" });
  });

  it("reads an incident.io summary without an incidents list", () => {
    expect(parseStatuspage(openai)).toEqual({ status: "ok" });
  });

  it.each([
    ["none", "ok"],
    ["minor", "degraded"],
    ["maintenance", "degraded"],
    ["major", "down"],
    ["critical", "down"],
  ])("maps the %s indicator to %s", (indicator, status) => {
    expect(parseStatuspage(withStatus(indicator)).status).toBe(status);
  });

  it("returns the first incident with its shortlink", () => {
    expect(parseStatuspage(withStatus("major", [incident]))).toEqual({
      status: "down",
      incident: {
        title: "Elevated errors on claude.ai",
        url: "https://stspg.io/k6j638b4nthq",
        updatedAt: Date.parse("2026-12-02T05:10:19.330Z"),
      },
    });
  });

  it("links to the status page when an incident has no shortlink", () => {
    const result = parseStatuspage(withStatus("minor", [{ ...incident, shortlink: null }]));
    expect(result.incident?.url).toBe("https://status.claude.com");
  });

  it.each([
    ["a non-https link", { ...incident, shortlink: "javascript:alert(1)" }, { url: "x" }],
    ["no usable link", { ...incident, shortlink: null }, { url: "http://status.example" }],
    ["an invalid date", { ...incident, updated_at: "yesterday" }, claude.page],
    ["no date", { ...incident, updated_at: undefined }, claude.page],
    ["no shortlink and no page", { ...incident, shortlink: null }, undefined],
    ["no name", { ...incident, name: undefined }, claude.page],
    ["a non-object incident", "incident", claude.page],
  ])("keeps the status but drops an incident with %s", (_, raw, page) => {
    expect(parseStatuspage({ ...withStatus("major", [raw]), page })).toEqual({ status: "down" });
  });

  it.each([
    ["null", null],
    ["an array", []],
    ["a string", "ok"],
    ["no status", { page: claude.page }],
    ["a status that is not an object", { status: "none" }],
    ["an unknown indicator", withStatus("purple")],
    ["a prototype key as indicator", withStatus("constructor")],
    ["a missing indicator", withStatus(undefined)],
  ])("returns unknown for %s", (_, json) => {
    expect(parseStatuspage(json)).toEqual({ status: "unknown" });
  });
});
