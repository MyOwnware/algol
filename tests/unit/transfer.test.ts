import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import {
  TRANSFER_LIFETIME,
  claimTransfer,
  deleteTransfer,
  saveTransfer,
  transferAlarm,
  transferAlarmTab,
} from "@/switch/transfer";

const transfer = { text: "line one\nline two", from: "claude" as const, createdAt: 1000 };

beforeEach(() => {
  fakeBrowser.reset();
});

describe("transfers", () => {
  it("are kept in session storage under the new tab's id", async () => {
    await saveTransfer(5, transfer);
    expect(await fakeBrowser.storage.session.get(null)).toEqual({ "transfer:5": transfer });
    expect(await fakeBrowser.storage.local.get(null)).toEqual({});
  });

  it("can be claimed once, by their own tab", async () => {
    await saveTransfer(5, transfer);
    expect(await claimTransfer(6, 2000)).toBeUndefined();
    expect(await claimTransfer(5, 2000)).toEqual(transfer);
    expect(await claimTransfer(5, 2000)).toBeUndefined();
    expect(await fakeBrowser.storage.session.get(null)).toEqual({});
  });

  it("cannot be claimed after 60 seconds, and are deleted by the attempt", async () => {
    await saveTransfer(5, transfer);
    expect(await claimTransfer(5, 1000 + TRANSFER_LIFETIME)).toBeUndefined();
    expect(await fakeBrowser.storage.session.get(null)).toEqual({});
  });

  it("can still be claimed just before 60 seconds", async () => {
    await saveTransfer(5, transfer);
    expect(await claimTransfer(5, 1000 + TRANSFER_LIFETIME - 1)).toEqual(transfer);
  });

  it("are deleted when their tab closes or their alarm fires", async () => {
    await saveTransfer(5, transfer);
    await saveTransfer(6, transfer);
    await deleteTransfer(5);
    expect(Object.keys(await fakeBrowser.storage.session.get(null))).toEqual(["transfer:6"]);
  });
});

describe("transfer alarms", () => {
  it("name the tab they expire", () => {
    expect(transferAlarmTab(transferAlarm(42))).toBe(42);
  });

  it.each(["status-poll", "transfer:", "transfer:abc", "transfer:1.5"])(
    "ignore the alarm %s",
    (name) => {
      expect(transferAlarmTab(name)).toBeUndefined();
    },
  );
});
