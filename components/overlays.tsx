"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

/** A screen rectangle an overlay opens beside; a point has left = right and top = bottom. */
export interface Anchor {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const MARGIN = 8;

/** The pointer position, or the element's box when the menu key or Shift+F10 opened it. */
export function eventAnchor(event: React.MouseEvent<HTMLElement>): Anchor {
  if (event.clientX === 0 && event.clientY === 0) return event.currentTarget.getBoundingClientRect();
  return { left: event.clientX, top: event.clientY, right: event.clientX, bottom: event.clientY };
}

/** Places `el` beside (popovers) or below (menus) the anchor, flipped to stay on screen. */
function place(el: HTMLElement, anchor: Anchor, side: "beside" | "below") {
  const { width, height } = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = side === "beside" ? anchor.right + MARGIN : anchor.left;
  if (left + width > vw - MARGIN) left = side === "beside" ? anchor.left - MARGIN - width : vw - MARGIN - width;
  let top = side === "beside" ? anchor.top : anchor.bottom + 4;
  if (top + height > vh - MARGIN) top = side === "beside" ? vh - MARGIN - height : anchor.top - height - 4;
  el.style.left = `${Math.max(MARGIN, left)}px`;
  el.style.top = `${Math.max(MARGIN, top)}px`;
}

/** Closes on a press outside, on Escape (returning focus to the opener) and on resize. */
function useDismiss(ref: RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onClose();
      opener?.focus();
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onClose);
    };
  }, [ref, onClose]);
}

export type MenuItem = { label: string; onSelect: () => void; danger?: boolean } | "separator";

export function ContextMenu({
  anchor,
  items,
  label,
  onClose,
}: {
  anchor: Anchor;
  items: MenuItem[];
  label: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    place(ref.current, anchor, "below");
    ref.current.querySelector<HTMLElement>("[role=menuitem]")?.focus();
  }, [anchor]);
  useDismiss(ref, onClose);

  function onKeyDown(e: React.KeyboardEvent) {
    const all = Array.from(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
    const i = all.indexOf(document.activeElement as HTMLElement);
    const moves: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 };
    const next = moves[e.key];
    if (next !== undefined) {
      e.preventDefault();
      all[(next + all.length) % all.length]?.focus();
    }
    if (e.key === "Tab") onClose();
  }

  return (
    <div ref={ref} className="menu" role="menu" aria-label={label} onKeyDown={onKeyDown}>
      {items.map((item, i) =>
        item === "separator" ? (
          <div key={i} className="menu__sep" role="separator" />
        ) : (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            className="menu__item"
            data-danger={item.danger || undefined}
            onClick={() => {
              onClose();
              item.onSelect();
            }}
          >
            {item.label}
          </button>
        ),
      )}
    </div>
  );
}

export function Popover({
  anchor,
  label,
  onClose,
  children,
}: {
  anchor: Anchor;
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) place(ref.current, anchor, "beside");
  }, [anchor]);
  useDismiss(ref, onClose);
  return (
    <div ref={ref} className="popover" role="dialog" aria-label={label}>
      {children}
    </div>
  );
}

/** A native modal dialog: focus trap, Escape and the backdrop come with it. */
export function Modal({
  open,
  onClose,
  label,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && <div className="modal__body">{children}</div>}
    </dialog>
  );
}
