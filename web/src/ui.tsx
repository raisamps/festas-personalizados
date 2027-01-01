import { useCallback, useEffect, useState, type ReactNode } from "react";

export function useLoad<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(() => loader().then(setData).catch((e: Error) => setError(e.message)), deps);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, error, reload };
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label>{label}</label>
      {children}
    </div>
  );
}

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="head">
      <h1>{title}</h1>
      <div>{children}</div>
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return message ? <div className="err">{message}</div> : null;
}

export async function confirmDelete(what: string, action: () => Promise<void>, onError: (m: string) => void) {
  if (!window.confirm(`Excluir ${what}?`)) return;
  try {
    await action();
  } catch (e) {
    onError((e as Error).message);
  }
}
