"use client";

import { Check, MessageSquarePlus, Pin, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export type LessonPinItem = {
  id: string;
  quote: string;
  note: string | null;
  createdAt: string;
};

type SelectionPopover = {
  quote: string;
  top: number;
  left: number;
};

function clearHighlights(root: Element) {
  const marks = root.querySelectorAll("mark[data-lesson-pin]");
  for (const mark of marks) {
    const parent = mark.parentNode;
    if (!parent) continue;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize();
  }
}

function highlightQuoteInContainer(root: Element, pinId: string, quote: string) {
  const normalizedTarget = quote.replace(/\s+/g, " ").trim();
  if (normalizedTarget.length < 3) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || parent.closest("pre, mark[data-lesson-pin], button, textarea")) {
        return NodeFilter.FILTER_REJECT;
      }
      return node.nodeValue && node.nodeValue.trim().length > 0
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_SKIP;
    },
  });

  const nodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    nodes.push(current as Text);
    current = walker.nextNode();
  }

  // Build a normalized string with a map back to (node, offset) for each character
  const map: { node: Text; offset: number }[] = [];
  let combined = "";
  let prevWasSpace = true;

  for (const node of nodes) {
    const text = node.nodeValue ?? "";
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i]!;
      const isSpace = /\s/.test(ch);
      if (isSpace) {
        if (!prevWasSpace) {
          combined += " ";
          map.push({ node, offset: i });
          prevWasSpace = true;
        }
      } else {
        combined += ch;
        map.push({ node, offset: i });
        prevWasSpace = false;
      }
    }
    if (!prevWasSpace) {
      combined += " ";
      map.push({ node, offset: text.length });
      prevWasSpace = true;
    }
  }

  const startIndex = combined.indexOf(normalizedTarget);
  if (startIndex === -1) return;
  const endIndex = startIndex + normalizedTarget.length - 1;
  const startPos = map[startIndex];
  const endPos = map[endIndex];
  if (!startPos || !endPos) return;

  // Group character offsets by text node so we can safely wrap each slice without breaking DOM trees
  const slices = new Map<Text, { start: number; end: number }>();
  for (let i = startIndex; i <= endIndex; i += 1) {
    const entry = map[i];
    if (!entry) continue;
    const prev = slices.get(entry.node);
    const charEnd = Math.min((entry.node.nodeValue ?? "").length, entry.offset + 1);
    if (!prev) {
      slices.set(entry.node, { start: entry.offset, end: charEnd });
    } else {
      prev.end = Math.max(prev.end, charEnd);
    }
  }

  for (const [node, { start, end }] of slices.entries()) {
    if (end <= start) continue;
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, end);
    const mark = document.createElement("mark");
    mark.className = "lesson-pin-highlight";
    mark.dataset.lessonPin = pinId;
    try {
      range.surroundContents(mark);
    } catch {
      // Skip if range cannot be surrounded cleanly
    }
  }
}

export function LessonPins({
  lessonId,
  initialPins,
}: {
  lessonId: string;
  initialPins: LessonPinItem[];
}) {
  const [pins, setPins] = useState<LessonPinItem[]>(initialPins);
  const [popover, setPopover] = useState<SelectionPopover | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState("");

  useEffect(() => {
    const body = document.querySelector(".lesson-article .lesson-body") ?? document.querySelector(".lesson-article");
    if (!body) return;
    clearHighlights(body);
    for (const pin of pins) {
      highlightQuoteInContainer(body, pin.id, pin.quote);
    }
    return () => {
      clearHighlights(body);
    };
  }, [pins]);

  useEffect(() => {
    function readSelection() {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        setPopover(null);
        return;
      }

      const article = document.querySelector(".lesson-article");
      if (!article) return;

      const range = selection.getRangeAt(0);
      if (!article.contains(range.commonAncestorContainer)) {
        setPopover(null);
        return;
      }

      const quote = selection.toString().replace(/\s+/g, " ").trim();
      if (quote.length < 3) {
        setPopover(null);
        return;
      }

      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setPopover(null);
        return;
      }

      setPopover({
        quote: quote.slice(0, 1000),
        top: Math.max(12, rect.top - 46),
        left: Math.min(window.innerWidth - 150, Math.max(16, rect.left + rect.width / 2)),
      });
    }

    function handleMouseUp() {
      setTimeout(readSelection, 10);
    }

    function handleScroll() {
      setPopover(null);
    }

    document.addEventListener("mouseup", handleMouseUp);
    document.addEventListener("keyup", handleMouseUp);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      document.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("keyup", handleMouseUp);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  async function handlePin() {
    if (!popover || saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/programa/pins", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lessonId, quote: popover.quote }),
      });
      const data = (await res.json()) as { pin?: LessonPinItem; error?: string };
      if (!res.ok || !data.pin) {
        toast.error(data.error ?? "No se pudo fijar la nota.");
        return;
      }
      setPins((current) => [data.pin!, ...current]);
      window.getSelection()?.removeAllRanges();
      setPopover(null);
      toast.success("Nota fijada");
    } catch {
      toast.error("No se pudo fijar la nota.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const previous = pins;
    setPins((current) => current.filter((pin) => pin.id !== id));
    try {
      const res = await fetch(`/api/programa/pins/${id}`, { method: "DELETE" });
      if (!res.ok) {
        setPins(previous);
        toast.error("No se pudo eliminar la nota.");
      }
    } catch {
      setPins(previous);
      toast.error("No se pudo eliminar la nota.");
    }
  }

  async function handleSaveNote(id: string) {
    try {
      const res = await fetch(`/api/programa/pins/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ note: draftNote }),
      });
      const data = (await res.json()) as { pin?: LessonPinItem; error?: string };
      if (!res.ok || !data.pin) {
        toast.error(data.error ?? "No se pudo guardar el comentario.");
        return;
      }
      setPins((current) => current.map((item) => (item.id === id ? data.pin! : item)));
      setEditingId(null);
      setDraftNote("");
    } catch {
      toast.error("No se pudo guardar el comentario.");
    }
  }

  return (
    <>
      {popover ? (
        <button
          className="lesson-pin-popover"
          disabled={saving}
          onClick={handlePin}
          onMouseDown={(event) => event.preventDefault()}
          style={{ left: `${popover.left}px`, top: `${popover.top}px` }}
          type="button"
        >
          <Pin size={14} />
          <span>{saving ? "Fijando…" : "Fijar nota"}</span>
        </button>
      ) : null}

      <aside aria-label="Mis notas fijadas" className="lesson-pins">
        <header className="lesson-pins__header">
          <span className="lesson-pins__title">
            <Pin size={13} />
            Mis notas
          </span>
          {pins.length > 0 ? <span className="lesson-pins__count">{pins.length}</span> : null}
        </header>

        {pins.length > 0 ? (
          <ul className="lesson-pins__list">
            {pins.map((pin) => (
              <li className="lesson-pin-bubble" key={pin.id}>
                <button
                  aria-label="Quitar nota"
                  className="lesson-pin-bubble__remove"
                  onClick={() => handleDelete(pin.id)}
                  title="Quitar nota"
                  type="button"
                >
                  <X size={13} />
                </button>
                <p className="lesson-pin-bubble__quote">“{pin.quote}”</p>

                {editingId === pin.id ? (
                  <div className="lesson-pin-bubble__editor">
                    <textarea
                      autoFocus
                      maxLength={500}
                      onChange={(event) => setDraftNote(event.target.value)}
                      placeholder="Escribe tu comentario…"
                      rows={2}
                      value={draftNote}
                    />
                    <div className="lesson-pin-bubble__editor-actions">
                      <button
                        onClick={() => {
                          setEditingId(null);
                          setDraftNote("");
                        }}
                        type="button"
                      >
                        Cancelar
                      </button>
                      <button
                        className="is-primary"
                        onClick={() => handleSaveNote(pin.id)}
                        type="button"
                      >
                        <Check size={12} /> Guardar
                      </button>
                    </div>
                  </div>
                ) : pin.note ? (
                  <button
                    className="lesson-pin-bubble__note"
                    onClick={() => {
                      setEditingId(pin.id);
                      setDraftNote(pin.note ?? "");
                    }}
                    title="Editar comentario"
                    type="button"
                  >
                    {pin.note}
                  </button>
                ) : (
                  <button
                    className="lesson-pin-bubble__add-note"
                    onClick={() => {
                      setEditingId(pin.id);
                      setDraftNote("");
                    }}
                    type="button"
                  >
                    <MessageSquarePlus size={12} />
                    Agregar nota
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="lesson-pins__empty">
            Subraya cualquier fragmento de la lección para fijarlo aquí como nota.
          </p>
        )}
      </aside>
    </>
  );
}
