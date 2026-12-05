import { beforeEach, describe, expect, it } from "vitest";
import type { DashboardSection } from "@wrapt/contracts";
import { defaultDashboardArtworkId, getDashboardArtwork } from "../lib/dashboardArtwork";
import {
  allDashboardSections,
  defaultDashboardSectionOrder,
  migrateDashboardPreferences,
  useDashboardPreferences,
} from "./dashboardPreferences";

beforeEach(() => {
  useDashboardPreferences.setState({
    hiddenSections: new Set(),
    sectionOrder: [...defaultDashboardSectionOrder],
  });
});

describe("Dashboard-Präferenzen", () => {
  it("übernimmt ausgeblendete Bereiche und ergänzt Artwork standardmäßig ausgeschaltet", () => {
    expect(migrateDashboardPreferences({
      hiddenSections: ["metrics", "unbekannt"],
      artworkEnabled: true,
      artworkId: "hero-arbeitsbereich",
    })).toEqual({
      hiddenSections: ["metrics"],
      sectionOrder: defaultDashboardSectionOrder,
      artworkEnabled: false,
      artworkId: defaultDashboardArtworkId,
    });
  });

  it("ergänzt bei alten Daten ohne Reihenfolge die vollständige Standardreihenfolge", () => {
    const migrated = migrateDashboardPreferences({ hiddenSections: [] });

    expect(migrated.sectionOrder).toEqual(defaultDashboardSectionOrder);
    expect(new Set(migrated.sectionOrder)).toEqual(new Set(allDashboardSections));
  });

  it("erhält Reihenfolge und Artwork aus Version 2 und entfernt doppelte oder unbekannte Bereiche", () => {
    const migrated = migrateDashboardPreferences({
      hiddenSections: ["metrics"],
      sectionOrder: ["wrapt", "server", "usage", "server", "unbekannt"],
      artworkEnabled: true,
      artworkId: "hero-arbeitsbereich",
    }, 2);

    expect(migrated.artworkEnabled).toBe(true);
    expect(migrated.artworkId).toBe("hero-arbeitsbereich");
    expect(migrated.sectionOrder.slice(0, 2)).toEqual(["server", "usage"]);
    expect(migrated.sectionOrder).not.toContain("wrapt");
    expect(migrated.sectionOrder).toHaveLength(allDashboardSections.length);
    expect(new Set(migrated.sectionOrder)).toEqual(new Set(allDashboardSections));
  });

  it("aktiviert für Version 3 das neue Layout und blendet Zuletzt aktiv aus", () => {
    const migrated = migrateDashboardPreferences({
      hiddenSections: ["server"],
      sectionOrder: ["usage", "server"],
      artworkEnabled: true,
      artworkId: "hero-arbeitsbereich",
    }, 3);

    expect(migrated.hiddenSections).toEqual(["server", "quickActions"]);
    expect(migrated.sectionOrder).toEqual(defaultDashboardSectionOrder);
    expect(migrated.artworkEnabled).toBe(true);
  });

  it("verwendet bei einer unbekannten Motiv-ID das Doku-Startmotiv", () => {
    expect(getDashboardArtwork("unbekannt").id).toBe(defaultDashboardArtworkId);
  });
});

describe("Reihenfolge der Dashboard-Bereiche", () => {
  it("verschiebt einen Bereich schrittweise nach oben und unten", () => {
    const moveSection = useDashboardPreferences.getState().moveSection;

    moveSection("metrics", "down");
    expect(useDashboardPreferences.getState().sectionOrder.slice(0, 2)).toEqual(["server", "metrics"]);

    moveSection("metrics", "up");
    expect(useDashboardPreferences.getState().sectionOrder).toEqual(defaultDashboardSectionOrder);
  });

  it("lässt Bereiche an den Rändern stehen", () => {
    const moveSection = useDashboardPreferences.getState().moveSection;

    moveSection("metrics", "up");
    expect(useDashboardPreferences.getState().sectionOrder).toEqual(defaultDashboardSectionOrder);

    moveSection("commands", "down");
    expect(useDashboardPreferences.getState().sectionOrder).toEqual(defaultDashboardSectionOrder);
  });

  it("fügt einen Bereich vor oder nach einem Ziel ein", () => {
    const moveSectionBefore = useDashboardPreferences.getState().moveSectionBefore;

    moveSectionBefore("metrics", "server", true);
    expect(useDashboardPreferences.getState().sectionOrder.slice(0, 3)).toEqual(["server", "metrics", "runtime"]);

    moveSectionBefore("metrics", "server");
    expect(useDashboardPreferences.getState().sectionOrder).toEqual(defaultDashboardSectionOrder);
  });

  it("ignoriert unbekannte Ziele und gleiche Bereiche", () => {
    const moveSectionBefore = useDashboardPreferences.getState().moveSectionBefore;

    moveSectionBefore("metrics", "metrics");
    moveSectionBefore("unbekannt" as DashboardSection, "server");

    expect(useDashboardPreferences.getState().sectionOrder).toEqual(defaultDashboardSectionOrder);
  });
});
