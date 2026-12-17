"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { AskedFileResult, JobDetail, TransitionInput } from "@viavinilo/contracts";
import { api, downloadFile } from "../../../lib/api";
import { afterDownloadIntent, nextIntent, type PanelMode } from "./board-rules";
import { askedFileText } from "./ask-file";
import { formIntent } from "./order-form";

/** El pedido completo; `load` lo vuelve a pedir. */
function useJobDetail(jobId: string, setError: (message: string | null) => void) {
  const [job, setJob] = useState<JobDetail | null>(null);
  const load = useCallback(async () => {
    try {
      setJob(await api<JobDetail>(`/jobs/${jobId}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [jobId, setError]);
  useEffect(() => {
    void load();
  }, [load]);
  return { job, load };
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
}

interface MutationDeps {
  jobId: string;
  load: () => Promise<void>;
  setMode: (mode: PanelMode) => void;
  setError: (message: string | null) => void;
  onChanged: () => void;
  onClose: () => void;
}

/** Los cambios sobre el pedido: marcan el panel ocupado, muestran el error y recargan. */
function useJobMutations({ jobId, load, setMode, setError, onChanged, onClose }: MutationDeps) {
  const [busy, setBusy] = useState(false);

  /**
   * Un pedido a la API con el panel ocupado y el error a la vista. Un cambio sobre el pedido vuelve a "ver",
   * avisa al tablero y recarga el pedido; `{ changes: false }` es para lo que no lo cambia. Dice si salió bien.
   */
  async function run(fn: () => Promise<unknown>, { changes = true } = {}): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (changes) {
        setMode("view");
        onChanged();
      }
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      if (changes) await load();
      setBusy(false);
    }
  }

  const patch = (path: string, body: Record<string, unknown>) =>
    run(() => api(`/jobs/${jobId}/${path}`, { method: "PATCH", body: JSON.stringify(body) }));
  const move = (body: TransitionInput) =>
    run(() => api(`/jobs/${jobId}/transition`, { method: "POST", body: JSON.stringify(body) }));

  /** Eliminar (D-088) o pasar a otro tablero (D-165): sale de este tablero y se cierra el panel. */
  function leave(request: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    request()
      .then(() => {
        onChanged();
        onClose();
      })
      .catch((err: unknown) => {
        setError((err as Error).message);
        setBusy(false);
      });
  }

  const remove = (reason: string) => leave(() => api(`/jobs/${jobId}`, { method: "DELETE", body: JSON.stringify({ reason }) }));
  const moveBoard = (sector: string) => leave(() => api(`/jobs/${jobId}/board`, { method: "PATCH", body: JSON.stringify({ sector }) }));
  /** D-198: los pedidos tildados se suman a este y dejan de verse en el tablero; este queda abierto. */
  const groupFrom = (from: string[]) => run(() => api(`/jobs/${jobId}/group`, { method: "POST", body: JSON.stringify({ from }) }));

  /** D-160: volver al paso anterior, para cuando se avanzó por error. */
  const stepBack = () => run(() => api(`/jobs/${jobId}/step-back`, { method: "POST" }));

  /** D-176: le vuelve a pedir el archivo corregido al cliente. El pedido no cambia. */
  const [asked, setAsked] = useState<string | null>(null);
  const askFile = () =>
    run(async () => setAsked(askedFileText(await api<AskedFileResult>(`/jobs/${jobId}/ask-file`, { method: "POST" }))), { changes: false });

  return { busy, patch, move, remove, moveBoard, groupFrom, stepBack, asked, askFile };
}

/** Estado y acciones del panel del pedido (D-079). */
export function useOrderPanel({
  jobId,
  initialMode,
  onClose,
  onChanged,
}: {
  jobId: string;
  initialMode: PanelMode;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<PanelMode>(initialMode);
  const [error, setError] = useState<string | null>(null);
  const { job, load } = useJobDetail(jobId, setError);
  const { busy, patch, move, remove, moveBoard, groupFrom, stepBack, asked, askFile } = useJobMutations({
    jobId,
    load,
    setMode,
    setError,
    onChanged,
    onClose,
  });
  useEscape(onClose);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!job) return;
    const form = new FormData(e.currentTarget);
    const text = Object.assign((name: string) => String(form.get(name) || "").trim(), { all: (name: string) => form.getAll(name).map(String) });
    const intent = formIntent(mode, text, job.skipDepositTo);
    switch (intent.kind) {
      case "invalid":
        return setError(intent.message);
      case "move":
        return void move(intent.body);
      case "delete":
        return remove(intent.reason);
      case "board":
        return moveBoard(intent.sector);
      case "group":
        return groupFrom(intent.from);
      case "none":
        return;
      default:
        return intent satisfies never;
    }
  }

  /** El botón de avance del panel; solo se muestra con el pedido cargado. */
  function clickNext(current: JobDetail) {
    const intent = nextIntent(current);
    if (intent.kind === "panel") setMode(intent.mode);
    else if (intent.kind === "move") void move({ to: intent.to });
  }

  /**
   * D-168: con el primer archivo bajado, un pedido recibido pasa a "Archivo descargado". Una sola vez: con
   * varios archivos, el pedido todavía no se recargó y el segundo pediría el mismo paso.
   */
  const markedDownloaded = useRef(false);
  // Con el pedido recargado en "Archivo recibido" (falló el paso, o volvió con el archivo corregido), vale de nuevo.
  useEffect(() => {
    if (job?.status === "RECEIVED") markedDownloaded.current = false;
  }, [job]);
  const download = (file: { id: string; filename: string }) =>
    downloadFile(`/jobs/${jobId}/files/${file.id}`, file.filename)
      .then(async () => {
        const intent = job && afterDownloadIntent(job);
        if (intent?.kind === "move" && !markedDownloaded.current) {
          markedDownloaded.current = true;
          await move({ to: intent.to });
          return;
        }
        // D-193: sin cambio de paso, se recargan el panel y el tablero para que el botón pase a "Descargado".
        onChanged();
        await load();
      })
      .catch((e: unknown) => setError((e as Error).message));

  const backToView = () => {
    setMode("view");
    setError(null);
  };

  return { job, mode, setMode, backToView, busy, error, patch, submit, clickNext, download, stepBack, asked, askFile };
}

export type OrderPanelState = ReturnType<typeof useOrderPanel>;
