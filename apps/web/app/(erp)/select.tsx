"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
}

/**
 * Desplegable del ERP con el estilo del sistema: botón con el valor elegido y una lista con tilde en
 * la opción elegida. Reemplaza al <select> del navegador, que no se puede estilar. Se maneja con el
 * mouse o con el teclado (flechas, Enter, Escape). Con `name`, manda el valor en un formulario.
 */
export function Select({
  value,
  onChange,
  options,
  placeholder,
  ariaLabel,
  disabled,
  name,
  required,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  /** Texto cuando no hay nada elegido (value ""). */
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  name?: string;
  required?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => {
    if (open) root.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function show() {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  }

  function pick(option: SelectOption) {
    onChange(option.value);
    setOpen(false);
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") return setOpen(false);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show();
      const step = e.key === "ArrowDown" ? 1 : -1;
      return setActive((a) => (a + step + options.length) % options.length);
    }
    if ((e.key === "Enter" || e.key === " ") && open && options[active]) {
      e.preventDefault();
      pick(options[active]);
    }
  }

  return (
    <div ref={root} className={`vv-select${className ? ` ${className}` : ""}`} data-open={open || undefined}>
      {name && <input type="hidden" name={name} value={value} required={required} />}
      <button
        type="button"
        className="vv-select-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
      >
        <span className={selected?.value ? "" : "muted"}>{selected?.label ?? placeholder ?? ""}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (
        <ul id={listId} role="listbox" className="vv-select-list" aria-label={ariaLabel}>
          {options.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              data-index={i}
              data-active={i === active || undefined}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(o)}
            >
              <span>{o.label}</span>
              {o.value === value && <Check size={16} aria-hidden />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
