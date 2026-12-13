"use client";
import { useState } from "react";

type Mapping = {
  id: string;
  project_id: string;
  environment_id: string;
  adapter: string;
  state: string;
  health: string;
  version: number;
  failure_code?: string;
  auto_sync?: boolean;
};
export default function Onboarding({
  tenant,
  rows,
  refresh,
}: {
  tenant: string;
  rows: Mapping[];
  refresh: () => void;
}) {
  const [projectId, setProject] = useState("");
  const [environmentId, setEnvironment] = useState("");
  const [adapter, setAdapter] = useState("sandbox");
  const [scenario, setScenario] = useState("ok");
  const [step, setStep] = useState(1);
  const [selected, setSelected] = useState<Mapping>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(action: string, row?: Mapping) {
    setBusy(true);
    setMessage("");
    try {
      const mapping = { projectId, environmentId, adapter };
      const body = {
        kind: "integration",
        action,
        ...(row ? { id: row.id, version: row.version } : {}),
        ...(action === "create" || action === "modify" ? mapping : {}),
        ...(action === "test" && row?.adapter === "simulated"
          ? { scenario }
          : {}),
      };
      const result = await fetch("/api/cmdb/" + encodeURIComponent(tenant), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!result.ok)
        throw new Error("Operación rechazada (" + result.status + ")");
      setMessage(
        "Operación registrada. Salud desconocida: no es una conexión real.",
      );
      setSelected(undefined);
      setStep(1);
      refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h2>Onboarding de integraciones</h2>
      <p>
        Solo sandbox: permisos de lectura, sin credenciales, sin tráfico
        externo.
      </p>
      {step === 1 && (
        <>
          <label>
            Proyecto UUID{" "}
            <input
              value={projectId}
              onChange={(e) => setProject(e.target.value)}
              disabled={busy}
            />
          </label>
          <label>
            Ambiente UUID{" "}
            <input
              value={environmentId}
              onChange={(e) => setEnvironment(e.target.value)}
              disabled={busy}
            />
          </label>
          <label>
            Adaptador{" "}
            <select
              value={adapter}
              onChange={(e) => setAdapter(e.target.value)}
            >
              <option>sandbox</option>
              <option>simulated</option>
            </select>
          </label>
          <button
            disabled={busy || !projectId || !environmentId}
            onClick={() => setStep(2)}
          >
            Revisar permisos
          </button>
        </>
      )}
      {step === 2 && (
        <>
          <p>
            Descubrir, comprobar y sincronizar fixtures de solo lectura. Sin
            escritura externa, red ni secretos.
          </p>
          <button disabled={busy} onClick={() => setStep(1)}>
            Atrás
          </button>
          <button
            disabled={busy}
            onClick={() =>
              void submit(selected ? "modify" : "create", selected)
            }
          >
            Guardar borrador
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
      <label>
        Escenario de prueba simulada{" "}
        <select value={scenario} onChange={(e) => setScenario(e.target.value)}>
          {["ok", "429", "500", "expired", "offline", "slow", "partial"].map(
            (s) => (
              <option key={s}>{s}</option>
            ),
          )}
        </select>
      </label>
      {rows.map((row) => (
        <article key={row.id}>
          <p>
            {row.adapter} · {row.state} · salud {row.health}{" "}
            {row.failure_code ?? ""}
          </p>
          <p>Ambiente: {row.environment_id}</p>
          {row.state === "tested" && (
            <>
              <p>
                Sincronización automática:{" "}
                {row.auto_sync ? "solicitada" : "desactivada"}
              </p>
              <button
                disabled={busy}
                onClick={() =>
                  void submit(row.auto_sync ? "pause" : "schedule", row)
                }
              >
                {row.auto_sync
                  ? "Pausar sincronización"
                  : "Activar sincronización"}
              </button>
            </>
          )}
          <button
            disabled={busy || row.state === "revoked"}
            onClick={() => void submit("test", row)}
          >
            Probar / reintentar
          </button>
          <button
            disabled={busy || row.state === "revoked"}
            onClick={() => {
              setSelected(row);
              setProject(row.project_id);
              setEnvironment(row.environment_id);
              setAdapter(row.adapter);
              setStep(1);
            }}
          >
            Modificar
          </button>
          <button
            disabled={busy || row.state === "revoked"}
            onClick={() => void submit("revoke", row)}
          >
            Revocar
          </button>
        </article>
      ))}
    </section>
  );
}
