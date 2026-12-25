import { useEffect, type RefObject } from "react";
import { engine } from "../engine";

/** Tells the stage which edges the panels cover, so the band stays in the clear part of the screen. */
export function useInset(...panels: RefObject<HTMLElement | null>[]) {
  useEffect(() => {
    const measure = () => {
      const inset = { left: 0, right: 0, top: 0, bottom: 0 };
      const { innerWidth: w, innerHeight: h } = window;
      for (const { current } of panels) {
        if (!current) continue;
        const r = current.getBoundingClientRect();
        if (r.width > w * 0.6) {
          if (r.top + r.height / 2 < h / 2) inset.top = Math.max(inset.top, r.bottom / h);
          else inset.bottom = Math.max(inset.bottom, (h - r.top) / h);
        } else if (r.left + r.width / 2 > w / 2) inset.right = Math.max(inset.right, (w - r.left) / w);
        else inset.left = Math.max(inset.left, r.right / w);
      }
      engine.stage?.setInset(inset);
    };
    const watch = new ResizeObserver(measure);
    for (const { current } of panels) if (current) watch.observe(current);
    addEventListener("resize", measure);
    measure();
    return () => {
      watch.disconnect();
      removeEventListener("resize", measure);
    };
    // The refs themselves never change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
