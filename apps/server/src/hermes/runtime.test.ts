import { describe, expect, it, vi } from "vitest";
import { HermesRuntime } from "./runtime.js";

function fixture(initialEnabled = false) {
  const persist = vi.fn();
  const applyServices = vi.fn(async () => undefined);
  const runtime = new HermesRuntime({ initialEnabled, persist, applyServices });
  return { runtime, persist, applyServices };
}

describe("Hermes-Runtime-Schalter", () => {
  it("aktiviert Dienste und Config in einem nachvollziehbaren Wechsel", async () => {
    const { runtime, persist, applyServices } = fixture();
    const listener = vi.fn();
    runtime.subscribe(listener);
    await runtime.setEnabled(true);
    expect(applyServices).toHaveBeenCalledWith(true);
    expect(persist).toHaveBeenCalledWith(true);
    expect(runtime.isEnabled()).toBe(true);
    expect(listener).toHaveBeenCalledOnce();
  });

  it("behält den alten Zustand bei, wenn die Dienststeuerung fehlschlägt", async () => {
    const { runtime, persist, applyServices } = fixture();
    applyServices.mockRejectedValueOnce(new Error("systemctl fehlt"));
    await expect(runtime.setEnabled(true)).rejects.toThrow("systemctl fehlt");
    expect(runtime.isEnabled()).toBe(false);
    expect(persist).not.toHaveBeenCalled();
    expect(applyServices).toHaveBeenLastCalledWith(false);
  });

  it("räumt beim Boot nur im deaktivierten Zustand auf", async () => {
    const disabled = fixture();
    await disabled.runtime.ensureDisabledAtBoot();
    expect(disabled.applyServices).toHaveBeenCalledWith(false);

    const enabled = fixture(true);
    await enabled.runtime.ensureDisabledAtBoot();
    expect(enabled.applyServices).not.toHaveBeenCalled();
  });
});
