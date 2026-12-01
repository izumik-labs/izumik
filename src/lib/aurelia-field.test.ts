import { describe, expect, it } from "vite-plus/test";
import {
  CAERULA_OPAL_PALETTE,
  MAX_TOTAL_JELLYFISH,
  REFERENCE_BASE_RADIUS,
  clamp,
  computeNetworkEdges,
  computeResponsiveGridMetrics,
  evaluateColor,
  evaluateFilamentSignalWave,
  sampleRamp,
  selectNodeToFadeOut,
  smoothstep,
} from "#/lib/aurelia-field";

describe("aurelia-field color and math helpers", () => {
  it("clamps and interpolates smoothly within bounds", () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(25, 0, 10)).toBe(10);
    expect(clamp(4.5, 0, 10)).toBe(4.5);

    expect(smoothstep(0, 1, -0.5)).toBe(0);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(0, 1, 1.5)).toBe(1);
  });

  it("validates CAERULA_OPAL_PALETTE stops and RGB ranges", () => {
    expect(CAERULA_OPAL_PALETTE.oceanRamp).toHaveLength(6);
    expect(CAERULA_OPAL_PALETTE.cloverRamp).toHaveLength(3);
    for (const stop of [...CAERULA_OPAL_PALETTE.oceanRamp, ...CAERULA_OPAL_PALETTE.cloverRamp]) {
      expect(stop).toHaveLength(3);
      for (const channel of stop) {
        expect(channel).toBeGreaterThanOrEqual(0);
        expect(channel).toBeLessThanOrEqual(255);
      }
    }
  });

  it("maps density endpoints from abyssal dark to moonlit pearl", () => {
    const abyss = sampleRamp(0, CAERULA_OPAL_PALETTE.oceanRamp);
    const pearl = sampleRamp(1, CAERULA_OPAL_PALETTE.oceanRamp);
    expect(abyss).toEqual([6, 8, 14]);
    expect(pearl).toEqual([239, 247, 255]);
  });

  it("shifts evaluated color toward opalescent orchid-rose when clover core is strong", () => {
    const pureBody = evaluateColor(0.5, 0, 0, 0, CAERULA_OPAL_PALETTE);
    const cloverCore = evaluateColor(0.5, 0, 0.85, 0, CAERULA_OPAL_PALETTE);
    const rimLifted = evaluateColor(0.5, 0.8, 0, 0, CAERULA_OPAL_PALETTE);

    expect(cloverCore[0]).toBeGreaterThan(pureBody[0]);
    expect(rimLifted[0] + rimLifted[1] + rimLifted[2]).toBeGreaterThan(
      pureBody[0] + pureBody[1] + pureBody[2],
    );
  });
});

describe("computeNetworkEdges", () => {
  it("connects hub and nearby offspring within proximity thresholds and omits distant nodes", () => {
    const nodes = [
      { id: 0, x: 0, y: 0 },
      { id: 1, x: 100, y: 0 },
      { id: 2, x: 150, y: 60 },
      { id: 3, x: 500, y: 0 },
    ];

    const edges = computeNetworkEdges(nodes, 300, 140);

    // Hub connects to 1 and 2, omits 3 (dist 500 >= 300)
    expect(edges.some((e) => e.a === 0 && e.b === 1)).toBe(true);
    expect(edges.some((e) => e.a === 0 && e.b === 2)).toBe(true);
    expect(edges.some((e) => e.a === 0 && e.b === 3)).toBe(false);

    // Peers 1 and 2 are ~78px apart (< 140), peers 1/2 and 3 are >= 350px (>= 140)
    expect(edges.some((e) => e.a === 1 && e.b === 2)).toBe(true);
    expect(edges.some((e) => (e.a === 1 || e.a === 2) && e.b === 3)).toBe(false);

    for (const edge of edges) {
      expect(edge.strength).toBeGreaterThan(0);
      expect(edge.strength).toBeLessThanOrEqual(1);
      expect(edge.curveSign === 1 || edge.curveSign === -1).toBe(true);
    }
  });
});

describe("evaluateFilamentSignalWave", () => {
  it("peaks at the traveling wavefront and trails asymmetrically along the filament", () => {
    // Forward wave (0 -> 1) at progress = 0.5
    const peakFwd = evaluateFilamentSignalWave(0.5, 0.5, 1);
    const aheadFwd = evaluateFilamentSignalWave(0.59, 0.5, 1);
    const behindFwd = evaluateFilamentSignalWave(0.41, 0.5, 1);
    const farFwd = evaluateFilamentSignalWave(0.02, 0.5, 1);

    expect(peakFwd).toBeGreaterThan(0.95);
    expect(behindFwd).toBeGreaterThan(aheadFwd);
    expect(farFwd).toBeLessThan(0.05);

    // Reverse wave (1 -> 0) at progress = 0.35 (wavefront at u = 0.65)
    const peakRev = evaluateFilamentSignalWave(0.65, 0.35, -1);
    const aheadRev = evaluateFilamentSignalWave(0.56, 0.35, -1);
    const behindRev = evaluateFilamentSignalWave(0.74, 0.35, -1);

    expect(peakRev).toBeGreaterThan(0.8);
    expect(behindRev).toBeGreaterThan(aheadRev);
  });
});

describe("selectNodeToFadeOut", () => {
  it("returns null when total active jellyfish do not exceed MAX_TOTAL_JELLYFISH", () => {
    expect(MAX_TOTAL_JELLYFISH).toBe(10);

    const nodes = [
      { id: 0, isMother: true, lifecycle: "alive" as const },
      ...Array.from({ length: 9 }, (_, i) => ({
        id: i + 1,
        isMother: false,
        lifecycle: "alive" as const,
      })),
      { id: 99, isMother: false, lifecycle: "fading-out" as const },
    ];

    expect(selectNodeToFadeOut(nodes, MAX_TOTAL_JELLYFISH, 9)).toBeNull();
  });

  it("picks an eligible small jellyfish when active count exceeds maxTotal, never mother, excluded, or fading-out", () => {
    const nodes = [
      { id: 0, isMother: true, lifecycle: "alive" as const },
      { id: 1, isMother: false, lifecycle: "alive" as const },
      { id: 2, isMother: false, lifecycle: "fading-out" as const },
      { id: 3, isMother: false, lifecycle: "alive" as const },
      { id: 4, isMother: false, lifecycle: "fading-in" as const },
    ];

    // Total active = 4 (ids 0, 1, 3, 4); maxTotal = 3 -> eligible are [1, 3] (0 is mother, 2 is fading-out, 4 is excludeId)
    expect(selectNodeToFadeOut(nodes, 3, 4, () => 0.0)).toBe(1);
    expect(selectNodeToFadeOut(nodes, 3, 4, () => 0.99)).toBe(3);
  });
});

describe("computeResponsiveGridMetrics", () => {
  it("preserves exact reference blockSize and gap on desktop viewports", () => {
    const metrics = computeResponsiveGridMetrics(1440, 900, 12, 1, 2);
    expect(metrics.baseRadius).toBe(REFERENCE_BASE_RADIUS);
    expect(metrics.blockSize).toBe(12);
    expect(metrics.gap).toBe(1);
  });

  it("scales blockSize and gap proportionally on mobile Retina displays to preserve jellyfish resolution", () => {
    const mobile = computeResponsiveGridMetrics(390, 844, 12, 1, 2);
    expect(mobile.blockSize).toBe(6.5);
    expect(mobile.gap).toBe(0.5);

    const blocksPerRadius = mobile.baseRadius / mobile.blockSize;
    expect(blocksPerRadius).toBeGreaterThanOrEqual(11);
    expect(blocksPerRadius).toBeLessThanOrEqual(13.5);
  });

  it("snaps blockSize and gap to integer CSS pixels on 1x displays", () => {
    const narrow1x = computeResponsiveGridMetrics(390, 844, 12, 1, 1);
    expect(narrow1x.blockSize).toBe(7);
    expect(narrow1x.gap).toBe(1);
  });
});
