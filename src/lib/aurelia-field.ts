export type RgbTuple = readonly [number, number, number];

export interface AureliaPalette {
  readonly bg: string;
  readonly oceanRamp: ReadonlyArray<RgbTuple>;
  readonly cloverRamp: ReadonlyArray<RgbTuple>;
  readonly rimTint: RgbTuple;
}

export interface NetworkNodePoint {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

export const MAX_TOTAL_JELLYFISH = 10;

export type JellyLifecycle = "fading-in" | "alive" | "fading-out";

export interface EvictionCandidate {
  readonly id: number;
  readonly isMother: boolean;
  readonly lifecycle: JellyLifecycle;
}

export interface NetworkEdge {
  readonly a: number;
  readonly b: number;
  readonly strength: number;
  readonly curveSign: number;
}

/**
 * Locked Caerula Opal palette for the Nocturne Glass homepage:
 * 6-stop deep ocean sapphire gradient paired with opalescent lavender-rose 4-clover core glow.
 */
export const CAERULA_OPAL_PALETTE: AureliaPalette = {
  bg: "#03050A",
  oceanRamp: [
    [6, 8, 14],
    [13, 25, 56],
    [27, 64, 128],
    [59, 130, 196],
    [150, 202, 247],
    [239, 247, 255],
  ],
  cloverRamp: [
    [148, 108, 224],
    [223, 142, 200],
    [252, 235, 246],
  ],
  rimTint: [228, 244, 255],
};

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function sampleRamp(t: number, stops: ReadonlyArray<RgbTuple>): [number, number, number] {
  const clamped = clamp(t, 0, 1);
  const scaled = clamped * (stops.length - 1);
  const idx = Math.floor(scaled);
  if (idx >= stops.length - 1) {
    const last = stops[stops.length - 1];
    return [last[0], last[1], last[2]];
  }
  const f = scaled - idx;
  const s0 = stops[idx];
  const s1 = stops[idx + 1];
  return [lerp(s0[0], s1[0], f), lerp(s0[1], s1[1], f), lerp(s0[2], s1[2], f)];
}

export function blendRgb(
  base: readonly [number, number, number],
  top: readonly [number, number, number],
  amount: number,
): [number, number, number] {
  const a = clamp(amount, 0, 1);
  return [lerp(base[0], top[0], a), lerp(base[1], top[1], a), lerp(base[2], top[2], a)];
}

export function evaluateColor(
  density: number,
  rim: number,
  clover: number,
  waveLift: number,
  palette: AureliaPalette,
): [number, number, number] {
  let rgb = sampleRamp(density, palette.oceanRamp);
  if (clover > 0.02) {
    const cloverCol = sampleRamp(clamp(clover * 1.12, 0, 1), palette.cloverRamp);
    rgb = blendRgb(rgb, cloverCol, clamp(clover * 0.86, 0, 0.92));
  }
  if (rim > 0.05) {
    rgb = blendRgb(rgb, palette.rimTint, clamp(rim * 0.42, 0, 0.55));
  }
  if (waveLift > 0.03) {
    rgb = blendRgb(rgb, palette.cloverRamp[1], clamp(waveLift * 0.55, 0, 0.35));
  }
  return rgb;
}

/**
 * When total active (non-fading-out) jellyfish exceed maxTotal, picks a random
 * eligible small jellyfish (never mother, never excludeId, never already fading-out) to fade out.
 */
export function selectNodeToFadeOut(
  nodes: ReadonlyArray<EvictionCandidate>,
  maxTotal: number,
  excludeId: number,
  randomFn: () => number = Math.random,
): number | null {
  let activeCount = 0;
  const eligible: Array<EvictionCandidate> = [];
  for (const node of nodes) {
    if (node.lifecycle !== "fading-out") {
      activeCount++;
      if (!node.isMother && node.id !== excludeId) {
        eligible.push(node);
      }
    }
  }
  if (activeCount <= maxTotal || eligible.length === 0) {
    return null;
  }
  const idx = Math.min(
    eligible.length - 1,
    Math.floor(clamp(randomFn(), 0, 0.999999) * eligible.length),
  );
  return eligible[idx].id;
}

export const REFERENCE_BASE_RADIUS = 148;
const MIN_BASE_RADIUS = 76;

export interface ResponsiveGridMetrics {
  readonly baseRadius: number;
  readonly blockSize: number;
  readonly gap: number;
}

/**
 * Scales blockSize and gap proportionally with baseRadius so jellyfish maintain
 * consistent block-level resolution across desktop and mobile viewports.
 * Snaps to 0.5px steps on high-DPI (>=2x) screens and 1px steps on 1x displays.
 */
export function computeResponsiveGridMetrics(
  width: number,
  height: number,
  referenceBlockSize = 12,
  referenceGap = 1,
  dpr = 2,
): ResponsiveGridMetrics {
  const minSide = Math.min(Math.max(240, width), Math.max(260, height));
  const baseRadius = clamp(minSide * 0.21, MIN_BASE_RADIUS, REFERENCE_BASE_RADIUS);
  const scaleRatio = baseRadius / REFERENCE_BASE_RADIUS;
  const step = dpr >= 2 ? 0.5 : 1;
  const snap = (value: number) => Math.round(value / step) * step;

  const blockSize = Math.max(4, snap(referenceBlockSize * scaleRatio));
  const gap = referenceGap <= 0 ? 0 : Math.max(step, snap(referenceGap * scaleRatio));
  return { baseRadius, blockSize, gap };
}

/**
 * Computes hub-to-offspring and peer-to-peer jellyfish proximity mesh edges.
 * Node 0 is treated as the central mother jellyfish; nodes 1..n-1 are offspring.
 */
export function computeNetworkEdges(
  nodes: ReadonlyArray<NetworkNodePoint>,
  maxHubDistance: number,
  maxPeerDistance: number,
): Array<NetworkEdge> {
  if (nodes.length < 2) return [];
  const edges: Array<NetworkEdge> = [];
  const hub = nodes[0];

  for (let i = 1; i < nodes.length; i++) {
    const peer = nodes[i];
    const dist = Math.hypot(peer.x - hub.x, peer.y - hub.y);
    if (dist < maxHubDistance) {
      const strength = smoothstep(maxHubDistance, maxHubDistance * 0.35, dist);
      if (strength > 0.01) {
        edges.push({
          a: hub.id,
          b: peer.id,
          strength,
          curveSign: (hub.id + peer.id) % 2 === 0 ? 1 : -1,
        });
      }
    }
  }

  for (let i = 1; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      if (dist < maxPeerDistance) {
        const strength = smoothstep(maxPeerDistance, maxPeerDistance * 0.32, dist) * 0.85;
        if (strength > 0.01) {
          edges.push({
            a: a.id,
            b: b.id,
            strength,
            curveSign: (a.id + b.id) % 2 === 0 ? 1 : -1,
          });
        }
      }
    }
  }

  return edges;
}

/**
 * Evaluates a directional light-wave pulse along a normalized filament coordinate u in [0, 1].
 * direction = 1 means moving from 0 -> 1; direction = -1 means moving from 1 -> 0.
 */
export function evaluateFilamentSignalWave(u: number, progress: number, direction: 1 | -1): number {
  const head = direction === 1 ? progress : 1 - progress;
  const behind = (head - u) * direction;
  const envelope =
    behind < 0
      ? Math.exp(-Math.pow(behind / 0.055, 2))
      : Math.exp(-Math.pow(behind / 0.16, 2)) * (0.82 + 0.18 * Math.cos(behind * 30));
  const endpointFade = Math.sin(clamp(progress, 0, 1) * Math.PI) * 0.45 + 0.55;
  return envelope * endpointFade;
}

function closestPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { distSq: number; t: number } {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) {
    const dx = px - ax;
    const dy = py - ay;
    return { distSq: dx * dx + dy * dy, t: 0 };
  }
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / lenSq, 0, 1);
  const projX = ax + t * vx;
  const projY = ay + t * vy;
  const dx = px - projX;
  const dy = py - projY;
  return { distSq: dx * dx + dy * dy, t };
}

interface CurvePoint {
  readonly x: number;
  readonly y: number;
}

function sampleQuadraticBezierPoints(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  curveSign: number,
): Array<CurvePoint> {
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy) || 1;
  const offset = dist * 0.12 * curveSign;
  const ctrlX = (ax + bx) * 0.5 + (-dy / dist) * offset;
  const ctrlY = (ay + by) * 0.5 + (dx / dist) * offset;

  const points: Array<CurvePoint> = [];
  for (let s = 0; s <= 4; s++) {
    const t = s * 0.25;
    const omt = 1 - t;
    points.push({
      x: omt * omt * ax + 2 * omt * t * ctrlX + t * t * bx,
      y: omt * omt * ay + 2 * omt * t * ctrlY + t * t * by,
    });
  }
  return points;
}

interface JellyNodeState {
  readonly id: number;
  readonly isMother: boolean;
  readonly scale: number;
  readonly depthAlpha: number;
  readonly rxFactor: number;
  readonly ryFactor: number;
  readonly speed: number;
  readonly swimRate: number;
  angle: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tilt: number;
  swimPhase: number;
  boost: number;
  excitation: number;
  lifecycle: JellyLifecycle;
  lifeAlpha: number;
}

interface NetworkSignal {
  readonly from: number;
  readonly to: number;
  progress: number;
  readonly speed: number;
  readonly curveSign: number;
  readonly hop: number;
}

interface RefractiveWave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  speed: number;
  life: number;
}

interface PreparedNode {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly cosT: number;
  readonly sinT: number;
  readonly rx: number;
  readonly ry: number;
  readonly R: number;
  readonly lipY: number;
  readonly scale: number;
  readonly depthAlpha: number;
  readonly excitation: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

interface EdgeSignalRef {
  readonly progress: number;
  readonly direction: 1 | -1;
}

interface PreparedEdge {
  readonly points: ReadonlyArray<CurvePoint>;
  readonly strength: number;
  readonly fade: number;
  readonly phaseShift: number;
  readonly signals: ReadonlyArray<EdgeSignalRef>;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

interface FieldSample {
  dome: number;
  rim: number;
  clover: number;
  veil: number;
}

export interface AureliaEngineOptions {
  blockSize?: number;
  gap?: number;
  palette?: AureliaPalette;
}

const OFFSPRING_PRESETS = [
  {
    scale: 0.42,
    depthAlpha: 0.98,
    rxFactor: 1.55,
    ryFactor: 0.88,
    speed: 0.28,
    angle: 0.4,
    swimRate: 1.45,
  },
  {
    scale: 0.36,
    depthAlpha: 0.94,
    rxFactor: 1.7,
    ryFactor: 0.84,
    speed: -0.24,
    angle: 2.1,
    swimRate: 1.62,
  },
  {
    scale: 0.32,
    depthAlpha: 0.86,
    rxFactor: 2.25,
    ryFactor: 1.15,
    speed: 0.19,
    angle: 3.7,
    swimRate: 1.75,
  },
  {
    scale: 0.34,
    depthAlpha: 0.88,
    rxFactor: 2.15,
    ryFactor: 1.05,
    speed: -0.21,
    angle: 5.0,
    swimRate: 1.55,
  },
  {
    scale: 0.27,
    depthAlpha: 0.78,
    rxFactor: 2.85,
    ryFactor: 1.24,
    speed: 0.15,
    angle: 1.2,
    swimRate: 1.88,
  },
  {
    scale: 0.25,
    depthAlpha: 0.76,
    rxFactor: 2.75,
    ryFactor: 1.18,
    speed: -0.17,
    angle: 4.3,
    swimRate: 1.95,
  },
] as const;

const MAX_ACTIVE_SIGNALS = 10;

/**
 * Dynamic Moon Jellyfish (Aurelia aurita) colony network (7 initial nodes,
 * click anywhere to spawn offspring up to 10 active) quantized onto 12px
 * architectural glass-block tiles.
 */
export class AureliaFieldEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly palette: AureliaPalette;
  private readonly referenceGap: number;
  private readonly referenceBlockSize: number;
  private gap: number;
  private blockSize: number;

  private running = false;
  private rafId: number | null = null;
  private lastTs = 0;
  private time = 0;

  private w = 800;
  private h = 680;
  private cols = 45;
  private rows = 38;
  private dpr = 1;
  private baseRadius = 140;

  private readonly nodes: Array<JellyNodeState>;
  private activeEdges: Array<NetworkEdge> = [];
  private readonly signals: Array<NetworkSignal> = [];
  private readonly waves: Array<RefractiveWave> = [];

  private autoPulseCooldown = 2.8;
  private signalCooldown = 0.45;
  private nextNodeId = 1 + OFFSPRING_PRESETS.length;

  private pointerActive = false;
  private px = 400;
  private py = 260;
  private prevPx = 400;
  private prevPy = 260;
  private pointerEnergy = 0;

  private readonly handlePointerMove: (e: PointerEvent) => void;
  private readonly handlePointerLeave: () => void;
  private readonly handlePointerDown: (e: PointerEvent) => void;

  constructor(canvas: HTMLCanvasElement, options: AureliaEngineOptions = {}) {
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("2D canvas context unavailable");
    }
    this.canvas = canvas;
    this.ctx = context;
    this.referenceBlockSize = options.blockSize ?? 12;
    this.referenceGap = options.gap ?? 1;
    this.blockSize = this.referenceBlockSize;
    this.gap = this.referenceGap;
    this.palette = options.palette ?? CAERULA_OPAL_PALETTE;

    this.nodes = [
      {
        id: 0,
        isMother: true,
        scale: 1.0,
        depthAlpha: 1.0,
        rxFactor: 0,
        ryFactor: 0,
        speed: 0,
        swimRate: 1.22,
        angle: 0,
        x: 400,
        y: 280,
        vx: 0,
        vy: 0,
        tilt: 0,
        swimPhase: 0.4,
        boost: 0,
        excitation: 0.2,
        lifecycle: "alive",
        lifeAlpha: 1,
      },
      ...OFFSPRING_PRESETS.map((preset, index) => ({
        id: index + 1,
        isMother: false,
        scale: preset.scale,
        depthAlpha: preset.depthAlpha,
        rxFactor: preset.rxFactor,
        ryFactor: preset.ryFactor,
        speed: preset.speed,
        swimRate: preset.swimRate,
        angle: preset.angle,
        x: 400,
        y: 280,
        vx: 0,
        vy: 0,
        tilt: 0,
        swimPhase: 0.9 + index * 0.85,
        boost: 0,
        excitation: 0,
        lifecycle: "alive" as JellyLifecycle,
        lifeAlpha: 1,
      })),
    ];

    this.handlePointerMove = (e: PointerEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      this.prevPx = this.px;
      this.prevPy = this.py;
      this.px = e.clientX - rect.left;
      this.py = e.clientY - rect.top;
      this.pointerActive = true;
      const speed = Math.hypot(this.px - this.prevPx, this.py - this.prevPy);
      this.pointerEnergy = Math.min(1, this.pointerEnergy + speed * 0.028);
    };

    this.handlePointerLeave = () => {
      this.pointerActive = false;
    };

    this.handlePointerDown = (e: PointerEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      this.pointerActive = true;
      this.px = cx;
      this.py = cy;
      this.spawnOffspringAt(cx, cy);
    };

    this.resize();
    this.seedInitialFormation();
    this.canvas.addEventListener("pointermove", this.handlePointerMove);
    this.canvas.addEventListener("pointerleave", this.handlePointerLeave);
    this.canvas.addEventListener("pointerdown", this.handlePointerDown);
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const prevW = this.w;
    const prevH = this.h;

    this.w = Math.max(240, Math.floor(rect.width));
    this.h = Math.max(260, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const metrics = computeResponsiveGridMetrics(
      this.w,
      this.h,
      this.referenceBlockSize,
      this.referenceGap,
      this.dpr,
    );
    this.baseRadius = metrics.baseRadius;
    this.blockSize = metrics.blockSize;
    this.gap = metrics.gap;
    this.cols = Math.ceil(this.w / this.blockSize);
    this.rows = Math.ceil(this.h / this.blockSize);

    const scaleX = this.w / Math.max(1, prevW);
    const scaleY = this.h / Math.max(1, prevH);
    for (const node of this.nodes) {
      node.x = clamp(node.x * scaleX, 24, this.w - 24);
      node.y = clamp(node.y * scaleY, 24, this.h - 24);
    }

    this.recomputeEdges();
  }

  public spawnOffspringAt(cx: number, cy: number): void {
    const R = this.baseRadius;
    const mother = this.nodes[0];
    const marginX = R * 0.4;
    const marginY = R * 0.38;
    const x = clamp(cx, marginX, Math.max(marginX, this.w - marginX));
    const y = clamp(cy, marginY, Math.max(marginY, this.h - marginY));

    const dx = x - mother.x;
    const dy = y - mother.y;
    const dist = Math.hypot(dx, dy);
    const rxFactor = clamp((dist / Math.max(R, 1)) * 1.05, 1.35, 3.05);
    const ryFactor = clamp((Math.abs(dy) / Math.max(R, 1)) * 0.95 + 0.55, 0.78, 1.42);
    const angle = dist > 6 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
    const scale = 0.27 + Math.random() * 0.14;
    const depthAlpha = clamp(0.76 + (scale - 0.25) * 1.25, 0.76, 0.96);
    const speed = (Math.random() > 0.5 ? 1 : -1) * (0.16 + Math.random() * 0.11);
    const swimRate = 1.48 + Math.random() * 0.45;

    const newNode: JellyNodeState = {
      id: this.nextNodeId++,
      isMother: false,
      scale,
      depthAlpha,
      rxFactor,
      ryFactor,
      speed,
      swimRate,
      angle,
      x,
      y,
      vx: (Math.random() - 0.5) * 10,
      vy: -14,
      tilt: 0,
      swimPhase: 0.55,
      boost: 0.75,
      excitation: 0.95,
      lifecycle: this.running ? "fading-in" : "alive",
      lifeAlpha: this.running ? 0.02 : 1,
    };

    this.nodes.push(newNode);

    const evictId = selectNodeToFadeOut(this.nodes, MAX_TOTAL_JELLYFISH, newNode.id);
    if (evictId !== null) {
      const victimIdx = this.nodes.findIndex((n) => n.id === evictId);
      if (victimIdx !== -1) {
        if (this.running) {
          this.nodes[victimIdx].lifecycle = "fading-out";
        } else {
          this.nodes.splice(victimIdx, 1);
        }
      }
    }

    this.recomputeEdges();
    this.waves.push({
      x,
      y,
      r: 10,
      maxR: Math.max(this.w, this.h) * 0.42,
      speed: 205,
      life: 0.85,
    });
    this.broadcastFromNode(newNode.id, 0);

    if (!this.running) {
      this.render();
    }
  }

  public triggerPulse(tx?: number, ty?: number): void {
    const mother = this.nodes[0];
    const cx = typeof tx === "number" ? tx : mother.x;
    const cy = typeof ty === "number" ? ty : mother.y;

    let originNode = mother;
    let bestDist = Infinity;
    for (const node of this.nodes) {
      if (node.lifecycle === "fading-out") continue;
      const d = Math.hypot(cx - node.x, cy - node.y);
      if (d < bestDist) {
        bestDist = d;
        originNode = node;
      }
    }

    originNode.boost = 1.0;
    originNode.swimPhase = 0.65;
    originNode.excitation = 1.0;

    const dx = cx - mother.x;
    const dy = cy - mother.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 10) {
      mother.vx += (dx / dist) * 44;
      mother.vy += (dy / dist) * 32 - 20;
    } else {
      mother.vy -= 36;
    }
    mother.boost = Math.max(mother.boost, 0.85);

    this.waves.push({
      x: cx,
      y: cy,
      r: 12,
      maxR: Math.max(this.w, this.h) * 0.6,
      speed: 225,
      life: 1.0,
    });

    this.broadcastFromNode(originNode.id, 0);
  }

  public renderStaticFrame(): void {
    this.seedInitialFormation();
    this.signals.length = 0;
    for (let i = 0; i < Math.min(3, this.activeEdges.length); i++) {
      const edge = this.activeEdges[i];
      this.signals.push({
        from: edge.a,
        to: edge.b,
        progress: 0.35 + i * 0.2,
        speed: 0.72,
        curveSign: edge.curveSign,
        hop: 0,
      });
    }
    this.render();
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTs = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const dt = Math.min((now - this.lastTs) / 1000, 0.05);
      this.lastTs = now;
      this.update(dt);
      this.render();
      this.rafId = window.requestAnimationFrame(loop);
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public destroy(): void {
    this.stop();
    this.canvas.removeEventListener("pointermove", this.handlePointerMove);
    this.canvas.removeEventListener("pointerleave", this.handlePointerLeave);
    this.canvas.removeEventListener("pointerdown", this.handlePointerDown);
  }

  private seedInitialFormation(): void {
    const mother = this.nodes[0];
    mother.x = this.w * 0.5;
    mother.y = this.h * 0.43;
    mother.excitation = 0.35;

    const marginX = this.baseRadius * 0.45;
    const marginY = this.baseRadius * 0.42;
    for (let i = 1; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      const targetX = mother.x + Math.cos(node.angle) * (this.baseRadius * node.rxFactor);
      const targetY = mother.y + Math.sin(node.angle * 1.1) * (this.baseRadius * node.ryFactor);
      node.x = clamp(targetX, marginX, this.w - marginX);
      node.y = clamp(targetY, marginY, this.h - marginY);
      node.excitation = i % 2 === 0 ? 0.25 : 0.1;
    }
    this.recomputeEdges();
  }

  private recomputeEdges(): void {
    const maxHubDistance = Math.max(this.baseRadius * 3.15, Math.min(this.w, this.h) * 0.58);
    const maxPeerDistance = Math.max(this.baseRadius * 2.15, Math.min(this.w, this.h) * 0.38);
    this.activeEdges = computeNetworkEdges(this.nodes, maxHubDistance, maxPeerDistance);
  }

  private buildNodeMap(): Map<number, JellyNodeState> {
    const map = new Map<number, JellyNodeState>();
    for (const node of this.nodes) {
      map.set(node.id, node);
    }
    return map;
  }

  private broadcastFromNode(nodeId: number, hop: number): void {
    const nodeMap = this.buildNodeMap();
    for (const edge of this.activeEdges) {
      if (this.signals.length >= MAX_ACTIVE_SIGNALS) break;
      if (edge.a !== nodeId && edge.b !== nodeId) continue;
      const targetId = edge.a === nodeId ? edge.b : edge.a;
      const target = nodeMap.get(targetId);
      if (!target || target.lifecycle === "fading-out") continue;
      this.signals.push({
        from: nodeId,
        to: targetId,
        progress: 0,
        speed: 0.72 + Math.random() * 0.35,
        curveSign: edge.curveSign,
        hop,
      });
    }
  }

  private spawnRandomSignal(): void {
    if (this.activeEdges.length === 0 || this.signals.length >= MAX_ACTIVE_SIGNALS) return;
    const edge = this.activeEdges[Math.floor(Math.random() * this.activeEdges.length)];
    const reverse = Math.random() > 0.5;
    const from = reverse ? edge.b : edge.a;
    const to = reverse ? edge.a : edge.b;
    const nodeMap = this.buildNodeMap();
    const fromNode = nodeMap.get(from);
    const toNode = nodeMap.get(to);
    if (
      !fromNode ||
      !toNode ||
      fromNode.lifecycle === "fading-out" ||
      toNode.lifecycle === "fading-out"
    ) {
      return;
    }
    fromNode.excitation = Math.min(1, fromNode.excitation + 0.35);
    this.signals.push({
      from,
      to,
      progress: 0,
      speed: 0.65 + Math.random() * 0.4,
      curveSign: edge.curveSign,
      hop: 0,
    });
  }

  private update(dt: number): void {
    this.time += dt;
    this.pointerEnergy = Math.max(0, this.pointerEnergy - dt * 1.4);

    const R = this.baseRadius;
    const mother = this.nodes[0];

    /* Autonomous periodic propulsion stroke from mother jellyfish */
    this.autoPulseCooldown -= dt;
    if (this.autoPulseCooldown <= 0) {
      this.autoPulseCooldown = 3.4 + Math.random() * 1.2;
      mother.boost = 0.72;
      mother.swimPhase = 0.65;
      mother.excitation = Math.min(1, mother.excitation + 0.65);
      mother.vy -= 18;
      for (let i = 0; i < 2; i++) {
        this.spawnRandomSignal();
      }
    }

    /* Autonomous mother Lissajous cruising with gentle 22% pointer presence */
    const idleX =
      this.w * 0.5 +
      Math.sin(this.time * 0.25) * (this.w * 0.16) +
      Math.sin(this.time * 0.11) * (this.w * 0.06);
    const idleY =
      this.h * 0.43 +
      Math.sin(this.time * 0.39) * (this.h * 0.1) +
      Math.cos(this.time * 0.18) * (this.h * 0.05);

    let targetX = idleX;
    let targetY = idleY;
    if (this.pointerActive) {
      const pointerTargetX = clamp(this.px - 22, R * 0.7, this.w - R * 0.7);
      const pointerTargetY = clamp(this.py - 18, R * 0.55, this.h - R * 0.85);
      targetX = lerp(idleX, pointerTargetX, 0.22);
      targetY = lerp(idleY, pointerTargetY, 0.22);
    }

    mother.boost = Math.max(0, mother.boost - dt * 1.2);
    mother.excitation *= Math.exp(-2.1 * dt);
    mother.swimPhase += dt * (mother.swimRate + mother.boost * 2.1);

    mother.vx += (targetX - mother.x) * 2.2 * dt;
    mother.vy += (targetY - mother.y) * 2.2 * dt;
    const motherLift = Math.pow(0.5 + 0.5 * Math.sin(mother.swimPhase), 2.0);
    mother.vy -= (motherLift - 0.35) * 16 * dt;

    const motherDamp = Math.exp(-2.9 * dt);
    mother.vx *= motherDamp;
    mother.vy *= motherDamp;
    mother.x += mother.vx * dt;
    mother.y += mother.vy * dt;
    mother.tilt += (clamp(mother.vx * 0.0022, -0.28, 0.28) - mother.tilt) * Math.min(1, dt * 4.2);

    /* Update Offspring Moon Jellyfish */
    const marginX = R * 0.45;
    const marginY = R * 0.42;
    const marginBottom = R * 0.55;
    const offDamp = Math.exp(-2.7 * dt);

    for (let i = 1; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      if (node.lifecycle === "fading-in") {
        node.lifeAlpha = Math.min(1, node.lifeAlpha + dt * 0.92);
        if (node.lifeAlpha >= 1) {
          node.lifeAlpha = 1;
          node.lifecycle = "alive";
        }
      } else if (node.lifecycle === "fading-out") {
        node.lifeAlpha = Math.max(0, node.lifeAlpha - dt * 0.92);
      }

      node.angle += node.speed * dt;
      node.boost = Math.max(0, node.boost - dt * 1.3);
      node.excitation *= Math.exp(-2.1 * dt);
      node.swimPhase += dt * (node.swimRate + node.boost * 1.8);

      const orbitX =
        mother.x +
        Math.cos(node.angle) * (R * node.rxFactor) +
        Math.sin(this.time * 0.55 + node.id) * 14;
      const orbitY =
        mother.y +
        Math.sin(node.angle * 1.12) * (R * node.ryFactor) +
        Math.cos(this.time * 0.72 + node.id * 1.4) * 12;

      node.vx += (orbitX - node.x) * 2.1 * dt;
      node.vy += (orbitY - node.y) * 2.1 * dt;

      /* Subtle propulsion bob */
      const lift = Math.pow(0.5 + 0.5 * Math.sin(node.swimPhase), 2.0);
      node.vy -= (lift - 0.35) * 10 * dt;

      /* Pointer wake nudge on small jellyfish */
      if (this.pointerActive && this.pointerEnergy > 0.04) {
        const wdx = node.x - this.px;
        const wdy = node.y - this.py;
        const wdist = Math.hypot(wdx, wdy);
        if (wdist > 2 && wdist < 160) {
          const push = (1 - wdist / 160) * 140 * this.pointerEnergy * dt;
          node.vx += (wdx / wdist) * push;
          node.vy += (wdy / wdist) * push;
        }
      }

      /* Gentle separation from mother so small jellyfish weave cleanly around her */
      const mdx = node.x - mother.x;
      const mdy = node.y - mother.y;
      const mdist = Math.hypot(mdx, mdy) || 1;
      const minMotherDist = R * (0.92 + node.scale * 0.45);
      if (mdist < minMotherDist) {
        const mPush = (minMotherDist - mdist) * 2.6 * dt;
        node.vx += (mdx / mdist) * mPush;
        node.vy += (mdy / mdist) * mPush;
      }

      /* Soft viewport cushioning */
      if (node.x < marginX) node.vx += (marginX - node.x) * 4.5 * dt;
      if (node.x > this.w - marginX) node.vx -= (node.x - (this.w - marginX)) * 4.5 * dt;
      if (node.y < marginY) node.vy += (marginY - node.y) * 4.5 * dt;
      if (node.y > this.h - marginBottom) node.vy -= (node.y - (this.h - marginBottom)) * 4.5 * dt;
    }

    /* Pairwise separation between small jellyfish */
    const minPeerGap = R * 1.15;
    for (let i = 1; i < this.nodes.length; i++) {
      const a = this.nodes[i];
      if (a.lifecycle === "fading-out") continue;
      for (let j = i + 1; j < this.nodes.length; j++) {
        const b = this.nodes[j];
        if (b.lifecycle === "fading-out") continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < minPeerGap) {
          const sep = (minPeerGap - dist) * 2.4 * dt;
          const nx = dx / dist;
          const ny = dy / dist;
          a.vx -= nx * sep;
          a.vy -= ny * sep;
          b.vx += nx * sep;
          b.vy += ny * sep;
        }
      }
    }

    for (let i = 1; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      node.vx *= offDamp;
      node.vy *= offDamp;
      node.x += node.vx * dt;
      node.y += node.vy * dt;
      node.tilt += (clamp(node.vx * 0.002, -0.25, 0.25) - node.tilt) * Math.min(1, dt * 4.2);
    }

    for (let i = this.nodes.length - 1; i >= 1; i--) {
      const node = this.nodes[i];
      if (node.lifecycle === "fading-out" && node.lifeAlpha <= 0.004) {
        this.nodes.splice(i, 1);
      }
    }

    /* Update dynamic proximity network mesh */
    this.recomputeEdges();
    const nodeMap = this.buildNodeMap();

    /* Autonomous network signal emitter */
    this.signalCooldown -= dt;
    if (this.signalCooldown <= 0) {
      this.signalCooldown = 0.55 + Math.random() * 0.4;
      this.spawnRandomSignal();
    }

    /* Advance multi-hop traveling signals */
    for (let s = this.signals.length - 1; s >= 0; s--) {
      const sig = this.signals[s];
      const fromNode = nodeMap.get(sig.from);
      const dest = nodeMap.get(sig.to);
      if (!fromNode || !dest) {
        this.signals.splice(s, 1);
        continue;
      }

      sig.progress += sig.speed * dt;
      if (sig.progress >= 1) {
        if (dest.lifecycle !== "fading-out") {
          dest.excitation = Math.min(1, dest.excitation + 0.85);
          dest.vy -= 14;
          if (sig.hop < 2 && this.signals.length < MAX_ACTIVE_SIGNALS) {
            const candidates = this.activeEdges.filter((e) => {
              if (!((e.a === sig.to && e.b !== sig.from) || (e.b === sig.to && e.a !== sig.from))) {
                return false;
              }
              const nextId = e.a === sig.to ? e.b : e.a;
              const nextNode = nodeMap.get(nextId);
              return Boolean(nextNode && nextNode.lifecycle !== "fading-out");
            });
            if (candidates.length > 0) {
              const nextEdge = candidates[Math.floor(Math.random() * candidates.length)];
              const nextTarget = nextEdge.a === sig.to ? nextEdge.b : nextEdge.a;
              this.signals.push({
                from: sig.to,
                to: nextTarget,
                progress: 0,
                speed: 0.72 + Math.random() * 0.35,
                curveSign: nextEdge.curveSign,
                hop: sig.hop + 1,
              });
            }
          }
        }
        this.signals.splice(s, 1);
      }
    }

    /* Update click refractive waves */
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wv = this.waves[i];
      wv.r += wv.speed * dt;
      wv.life = 1 - wv.r / wv.maxR;
      if (wv.life <= 0) {
        this.waves.splice(i, 1);
      }
    }
  }

  private samplePreparedJelly(wx: number, wy: number, node: PreparedNode): FieldSample {
    const R = node.R;
    const dx = wx - node.x;
    const dy = wy - node.y;

    const lx = dx * node.cosT - dy * node.sinT;
    const ly = dx * node.sinT + dy * node.cosT;

    const elx = lx / node.rx;
    const ely = (ly - 0.07 * R) / node.ry;
    const rad = Math.sqrt(elx * elx + ely * ely);

    let dome = 0;
    let rim = 0;
    let clover = 0;

    const lipY = node.lipY + Math.sin(lx * 0.032 + this.time * 1.35) * (0.04 * R);
    if (ly <= lipY + 0.14 * R && rad < 1.2) {
      const lipFade = smoothstep(lipY + 0.14 * R, lipY - 0.06 * R, ly);
      const baseDome = smoothstep(1.12, 0.14, rad) * lipFade;
      rim = Math.exp(-Math.pow((rad - 0.85) / 0.17, 2)) * lipFade * smoothstep(0.18, -0.35, ely);

      const ang = Math.atan2(ely, elx);
      const canal =
        0.07 *
        (0.5 + 0.5 * Math.cos(ang * 8 + this.time * 0.35)) *
        smoothstep(0.96, 0.25, rad) *
        smoothstep(0.14, 0.44, rad) *
        lipFade;

      dome = clamp(baseDome * 0.78 + canal + rim * 0.35, 0, 1);

      if (rad < 0.82) {
        const cloverMask = smoothstep(0.8, 0.22, rad) * lipFade;
        let petalSum = 0;
        const ringR = 0.12 * R;
        const ringW = Math.max(this.blockSize * 0.36 * node.scale, 0.072 * R);
        for (let k = 0; k < 4; k++) {
          const a = k * 1.5708 + this.time * 0.15 + 0.42 + node.scale * 0.6;
          const pkx = Math.cos(a) * (0.24 * R);
          const pky = -0.09 * R + Math.sin(a) * (0.24 * R) * 0.56;
          const pdx = lx - pkx;
          const pdy = (ly - pky) / 0.68;
          const pdist = Math.sqrt(pdx * pdx + pdy * pdy);
          petalSum += Math.exp(-Math.pow((pdist - ringR) / ringW, 2));
        }
        const cloverBoost = 1.08 + node.excitation * 0.65;
        clover = clamp(petalSum * 0.88 * cloverMask * cloverBoost, 0, 1);
      }
    }

    let veil = 0;
    if (ly > -0.05 * R) {
      const d = clamp((ly + 0.05 * R) / (R * 1.92), 0, 1);
      const sway = Math.sin(d * 5.0 - this.time * 1.45 + lx * 0.012) * (0.12 * R * d);
      const lag = -node.vx * 0.08 * d;

      let wakePush = 0;
      if (this.pointerActive && this.pointerEnergy > 0.05) {
        const wdx = wx - this.px;
        const wdy = wy - this.py;
        const wdist = Math.hypot(wdx, wdy);
        const wakeRadius = R * 0.88;
        if (wdist > 1 && wdist < wakeRadius) {
          wakePush = (wdx / wdist) * (1 - wdist / wakeRadius) * (0.24 * R) * this.pointerEnergy;
        }
      }

      const vxl = lx - sway - lag - wakePush;
      const entry = smoothstep(0, 0.11, d);
      const centralPlume =
        Math.exp(-Math.pow(vxl / (0.18 * R * (1 - 0.3 * d)), 2)) * Math.pow(1 - d, 1.05) * entry;
      const armSep = 0.27 * R * (1 + 0.16 * Math.sin(d * 3.6 - this.time * 1.05));
      const armLeft = Math.exp(-Math.pow((vxl + armSep) / (0.12 * R), 2));
      const armRight = Math.exp(-Math.pow((vxl - armSep) / (0.12 * R), 2));
      const arms = (armLeft + armRight) * Math.pow(1 - d, 1.18) * entry;
      const fringe =
        Math.exp(-Math.pow(vxl / (0.72 * R), 2)) *
        Math.pow(Math.max(0, 1 - d / 0.54), 1.4) *
        entry *
        0.42;

      const shimmer = 0.85 + 0.15 * Math.cos(lx * 0.08 - d * 3.8 + this.time);
      veil = clamp((centralPlume * 0.62 + arms * 0.52 + fringe) * shimmer, 0, 1);
    }

    return { dome, rim, clover, veil };
  }

  private render(): void {
    const bs = this.blockSize;
    const tile = Math.max(2, bs - this.gap);
    const ctx = this.ctx;

    ctx.fillStyle = this.palette.bg;
    ctx.fillRect(0, 0, this.w, this.h);

    const nodeMap = this.buildNodeMap();

    /* Precompute node bounding boxes & trig */
    const preparedNodes: Array<PreparedNode> = [];
    for (const node of this.nodes) {
      const bloom = smoothstep(0, 1, node.lifeAlpha);
      if (bloom <= 0.005) continue;

      const R = this.baseRadius * node.scale * (0.62 + 0.38 * bloom);
      const p = Math.pow(0.5 + 0.5 * Math.sin(node.swimPhase), 1.7);
      preparedNodes.push({
        x: node.x,
        y: node.y,
        vx: node.vx,
        cosT: Math.cos(-node.tilt),
        sinT: Math.sin(-node.tilt),
        rx: R * (1.15 - 0.16 * p),
        ry: R * (0.48 + 0.1 * p),
        R,
        lipY: 0.08 * R,
        scale: node.scale,
        depthAlpha: node.depthAlpha * bloom,
        excitation: node.excitation * bloom,
        minX: node.x - R * 1.65,
        maxX: node.x + R * 1.65,
        minY: node.y - R * 0.9,
        maxY: node.y + R * 2.25,
      });
    }

    /* Precompute curved 4-segment proximity bridges and attach active line signals */
    const edgePad = Math.max(10, bs * 1.45);
    const preparedEdges: Array<PreparedEdge> = [];
    for (const edge of this.activeEdges) {
      const a = nodeMap.get(edge.a);
      const b = nodeMap.get(edge.b);
      if (!a || !b) continue;

      const edgeFade = Math.min(smoothstep(0, 1, a.lifeAlpha), smoothstep(0, 1, b.lifeAlpha));
      if (edgeFade <= 0.01) continue;

      const points = sampleQuadraticBezierPoints(a.x, a.y, b.x, b.y, edge.curveSign);

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const pt of points) {
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
      }

      const edgeSignals: Array<EdgeSignalRef> = [];
      for (const sig of this.signals) {
        if (sig.from === edge.a && sig.to === edge.b) {
          edgeSignals.push({ progress: sig.progress, direction: 1 });
        } else if (sig.from === edge.b && sig.to === edge.a) {
          edgeSignals.push({ progress: sig.progress, direction: -1 });
        }
      }

      preparedEdges.push({
        points,
        strength: edge.strength * edgeFade,
        fade: edgeFade,
        phaseShift: edge.a * 1.3 + edge.b * 0.7,
        signals: edgeSignals,
        minX: minX - edgePad,
        maxX: maxX + edgePad,
        minY: minY - edgePad,
        maxY: maxY + edgePad,
      });
    }

    const lineWidth = Math.max(2.6, bs * 0.58);
    const lineWidthSq = lineWidth * lineWidth;
    const waveBand = Math.max(12, bs * 2.35);
    const wavePad = waveBand * 2.3;
    const pointerHalo = Math.max(24, bs * 4.6);

    for (let row = 0; row < this.rows; row++) {
      const wy = row * bs + bs * 0.5;
      for (let col = 0; col < this.cols; col++) {
        const wx = col * bs + bs * 0.5;

        const ambientWave =
          0.5 +
          0.5 * Math.sin(wx * 0.011 + this.time * 0.35 + Math.cos(wy * 0.013 - this.time * 0.28));
        const ambient = (this.gap > 0 ? 0.018 : 0) + 0.036 * ambientWave;

        let body = 0;
        let rim = 0;
        let clover = 0;

        /* Accumulate Mother + Offspring Moon Jellyfish */
        for (let n = 0; n < preparedNodes.length; n++) {
          const pNode = preparedNodes[n];
          if (wx < pNode.minX || wx > pNode.maxX || wy < pNode.minY || wy > pNode.maxY) {
            continue;
          }
          const s = this.samplePreparedJelly(wx, wy, pNode);
          const alpha = pNode.depthAlpha;
          const jBody = Math.max(s.dome, s.veil * 0.72) * alpha;
          body = Math.max(body, jBody);
          rim = Math.max(rim, s.rim * (alpha + pNode.excitation * 0.25));
          clover = Math.max(clover, s.clover * alpha);
        }

        /* Accumulate crisp curved filaments and traveling light waves strictly along each line */
        let baseLine = 0;
        let lineWave = 0;
        for (let e = 0; e < preparedEdges.length; e++) {
          const ed = preparedEdges[e];
          if (wx < ed.minX || wx > ed.maxX || wy < ed.minY || wy > ed.maxY) {
            continue;
          }

          let minSq = Infinity;
          let bestU = 0;
          const pts = ed.points;
          for (let seg = 0; seg < 4; seg++) {
            const p0 = pts[seg];
            const p1 = pts[seg + 1];
            const res = closestPointOnSegment(wx, wy, p0.x, p0.y, p1.x, p1.y);
            if (res.distSq < minSq) {
              minSq = res.distSq;
              bestU = (seg + res.t) * 0.25;
            }
          }

          if (minSq < lineWidthSq * 3.6) {
            const mask = Math.exp(-minSq / lineWidthSq);
            const endFade = smoothstep(0.03, 0.13, bestU) * smoothstep(0.97, 0.87, bestU);
            const lineMask = mask * endFade;
            if (lineMask > 0.01) {
              const carrier = 0.76 + 0.24 * Math.sin(bestU * 14 - this.time * 2.8 + ed.phaseShift);
              baseLine = Math.max(baseLine, lineMask * ed.strength * carrier);

              for (let s = 0; s < ed.signals.length; s++) {
                const sig = ed.signals[s];
                const wave = evaluateFilamentSignalWave(bestU, sig.progress, sig.direction);
                lineWave = Math.max(lineWave, lineMask * wave * ed.fade);
              }
            }
          }
        }

        let waveLift = 0;
        if (baseLine > 0.01 || lineWave > 0.01) {
          body = clamp(body + baseLine * 0.42 + lineWave * 0.48, 0, 1);
          rim = Math.max(rim, baseLine * 0.46 + lineWave * 0.68);
          clover = clamp(clover + lineWave * 0.72, 0, 1);
          waveLift += lineWave * 0.22;
        }

        /* Accumulate click refractive waves */
        for (let wIdx = 0; wIdx < this.waves.length; wIdx++) {
          const wv = this.waves[wIdx];
          if (Math.abs(wx - wv.x) > wv.r + wavePad || Math.abs(wy - wv.y) > wv.r + wavePad) {
            continue;
          }
          const distW = Math.hypot(wx - wv.x, wy - wv.y);
          const band = Math.exp(-Math.pow((distW - wv.r) / waveBand, 2)) * wv.life;
          waveLift += band * 0.28;
        }

        if (this.pointerActive && this.pointerEnergy > 0.04) {
          const pd = Math.hypot(wx - this.px, wy - this.py);
          waveLift += Math.exp(-Math.pow(pd / pointerHalo, 2)) * 0.12 * this.pointerEnergy;
        }

        const totalDensity = clamp(ambient + body * 0.88 + rim * 0.34 + waveLift, 0, 1);
        const rgb = evaluateColor(totalDensity, rim, clover, waveLift, this.palette);

        ctx.fillStyle = `rgb(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])})`;
        ctx.fillRect(col * bs, row * bs, tile, tile);
      }
    }
  }
}
