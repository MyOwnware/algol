// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { showToast } from "@/ui/notify";
import { Toast } from "@/ui/Toast";
import { getMessage } from "../helpers/messages";

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.i18n, "getMessage").mockImplementation(getMessage);
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

describe("Toast", () => {
  it("shows a title, a detail and both buttons", () => {
    const run = vi.fn();
    const onDismiss = vi.fn();
    render(
      <Toast title="Title" detail="Detail" action={{ label: "Do", run }} onDismiss={onDismiss} />,
    );
    expect(screen.getByRole("heading", { name: "Title" })).toBeTruthy();
    expect(screen.getByText("Detail")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Do" }));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(run).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("can be a plain notice with only Dismiss", () => {
    render(<Toast title="Title" onDismiss={vi.fn()} />);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Dismiss"]);
  });
});

describe("showToast", () => {
  const host = () => document.querySelector("algol-toast");
  const button = (name: string) =>
    [...(host()?.shadowRoot?.querySelectorAll("button") ?? [])].find((b) => b.textContent === name);

  it("shows the toast with its styles inside a shadow root", () => {
    showToast(document.body, { title: "Hello" });
    expect(host()?.shadowRoot?.querySelector("style")).not.toBeNull();
    expect(host()?.shadowRoot?.textContent).toContain("Hello");
  });

  it("replaces the toast shown before", () => {
    showToast(document.body, { title: "First" });
    showToast(document.body, { title: "Second" });
    expect(document.querySelectorAll("algol-toast")).toHaveLength(1);
    expect(host()?.shadowRoot?.textContent).toContain("Second");
  });

  it("removes the toast, then runs the action", () => {
    const run = vi.fn(() => {
      expect(host()).toBeNull();
    });
    showToast(document.body, { title: "Hello", action: { label: "Do", run } });
    button("Do")?.click();
    expect(run).toHaveBeenCalledOnce();
  });

  it("removes the toast on Dismiss, with or without a handler", () => {
    const onDismiss = vi.fn();
    showToast(document.body, { title: "Hello", onDismiss });
    button("Dismiss")?.click();
    expect(host()).toBeNull();
    expect(onDismiss).toHaveBeenCalledOnce();
    showToast(document.body, { title: "Hello" });
    button("Dismiss")?.click();
    expect(host()).toBeNull();
  });

  it("closes without running either action", () => {
    const run = vi.fn();
    const onDismiss = vi.fn();
    const close = showToast(document.body, {
      title: "Hello",
      action: { label: "Do", run },
      onDismiss,
    });
    close();
    expect(host()).toBeNull();
    expect(run).not.toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
