import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { DashboardSection } from "@wrapt/contracts";

const MOVE_THRESHOLD = 5;
const TOUCH_MOVE_THRESHOLD = 8;
const LONG_PRESS_MS = 320;

interface DropTarget {
  section: DashboardSection;
  after: boolean;
}

interface PendingDrag {
  section: DashboardSection;
  pointerId: number;
  startX: number;
  startY: number;
  longPress: number | null;
}

interface DashboardSectionDragOptions {
  sections: readonly DashboardSection[];
  moveBefore: (section: DashboardSection, target: DashboardSection, after?: boolean) => void;
}

/** Zeilen sortieren per Maus, Touch-Long-Press oder Alt + Pfeiltasten. */
export function useDashboardSectionDrag({ sections, moveBefore }: DashboardSectionDragOptions) {
  const [dragging, setDragging] = useState<DashboardSection | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const draggingRef = useRef<DashboardSection | null>(null);
  const targetRef = useRef<DropTarget | null>(null);
  const pendingRef = useRef<PendingDrag | null>(null);

  const updateTarget = (next: DropTarget | null) => {
    const current = targetRef.current;
    if (current?.section === next?.section && current?.after === next?.after) return;
    targetRef.current = next;
    setTarget(next);
  };

  const clearLongPress = () => {
    const pending = pendingRef.current;
    if (pending?.longPress !== null && pending?.longPress !== undefined) window.clearTimeout(pending.longPress);
    if (pending) pending.longPress = null;
  };

  const reset = () => {
    clearLongPress();
    pendingRef.current = null;
    draggingRef.current = null;
    updateTarget(null);
    setDragging(null);
  };

  useEffect(() => () => {
    const pending = pendingRef.current;
    if (pending?.longPress !== null && pending?.longPress !== undefined) window.clearTimeout(pending.longPress);
  }, []);

  const activate = (section: DashboardSection) => {
    clearLongPress();
    draggingRef.current = section;
    setDragging(section);
  };

  const targetAt = (clientX: number, clientY: number): DropTarget | null => {
    const dragged = draggingRef.current;
    if (!dragged) return null;
    const row = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>("[data-dashboard-section]");
    const section = row?.dataset.dashboardSection as DashboardSection | undefined;
    if (!row || !section || section === dragged || !sections.includes(section)) return null;
    const bounds = row.getBoundingClientRect();
    return { section, after: clientY > bounds.top + bounds.height / 2 };
  };

  const commit = (drop: DropTarget | null) => {
    const dragged = draggingRef.current;
    if (dragged && drop) moveBefore(dragged, drop.section, drop.after);
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>, section: DashboardSection) => {
    if (event.button !== 0 || event.isPrimary === false) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const pointerType = event.pointerType;
    const longPress = pointerType === "mouse"
      ? null
      : window.setTimeout(() => {
          if (pendingRef.current?.pointerId === event.pointerId) activate(section);
        }, LONG_PRESS_MS);
    pendingRef.current = {
      section,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      longPress,
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const pending = pendingRef.current;
    if (!pending || pending.pointerId !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY);
    if (!draggingRef.current) {
      if (pending.longPress !== null) {
        if (distance > TOUCH_MOVE_THRESHOLD) clearLongPress();
        return;
      }
      if (distance < MOVE_THRESHOLD) return;
      activate(pending.section);
    }
    event.preventDefault();
    updateTarget(targetAt(event.clientX, event.clientY));
  };

  const onPointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    const pending = pendingRef.current;
    if (!pending || pending.pointerId !== event.pointerId) return;
    if (draggingRef.current) {
      event.preventDefault();
      commit(targetAt(event.clientX, event.clientY));
    }
    reset();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, section: DashboardSection) => {
    if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const index = sections.indexOf(section);
    const targetSection = sections[index + (event.key === "ArrowDown" ? 1 : -1)];
    if (targetSection) moveBefore(section, targetSection, event.key === "ArrowDown");
  };

  return {
    dragging,
    target,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: reset,
    onLostPointerCapture: reset,
    onKeyDown,
  };
}
