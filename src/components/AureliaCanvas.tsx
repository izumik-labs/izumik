import { useEffect, useRef } from "react";
import { AureliaFieldEngine } from "#/lib/aurelia-field";

interface AureliaCanvasProps {
  readonly blockSize?: number;
}

export function AureliaCanvas({ blockSize = 12 }: AureliaCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = motionQuery.matches;

    const engine = new AureliaFieldEngine(canvas, {
      blockSize,
      gap: 1,
    });

    if (motionQuery.matches) {
      engine.renderStaticFrame();
    } else {
      engine.start();
    }

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotionRef.current = event.matches;
      if (event.matches) {
        engine.stop();
        engine.renderStaticFrame();
      } else {
        engine.start();
      }
    };

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            engine.resize();
            if (reducedMotionRef.current) {
              engine.renderStaticFrame();
            }
          })
        : null;

    observer?.observe(container);
    motionQuery.addEventListener("change", handleMotionChange);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("button, a, input, textarea, select")) {
        return;
      }
      event.preventDefault();
      if (!reducedMotionRef.current) {
        engine.triggerPulse();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      motionQuery.removeEventListener("change", handleMotionChange);
      observer?.disconnect();
      engine.destroy();
    };
  }, [blockSize]);

  return (
    <div ref={containerRef} className="absolute inset-0 bg-[#03050A]">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block h-full w-full cursor-crosshair touch-none"
      />
    </div>
  );
}
