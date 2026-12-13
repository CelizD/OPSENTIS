"use client";
import { useState } from "react";
import { volantiusTemplates } from "@opsentis/contracts";
import Onboarding from "./onboarding";

type Row = Record<string, unknown>;
type Inventory = Record<
  "projects" | "environments" | "services" | "dependencies",
  Row[]
> & {
  githubPilot?: {
    id: string;
    repository_id: string;
    observed_at: string | null;
    revision: number;
    simulated: boolean;
  }[];
  sync?: {
    id: string;
    version: number;
    revision: number;
    cursor: string | null;
    last_success: string | null;
    failure_code: string | null;
    resources: number;
  }[];
  onboarding: {
    id: string;
    project_id: string;
    environment_id: string;
    adapter: string;
    state: string;
    health: string;
    version: number;
    failure_code?: string;
  }[];
};

export default function Catalog() {
  const [tenant, setTenant] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Inventory>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [command, setCommand] = useState(
    '{"kind":"project","action":"create","slug":"example","name":"Example","ownerId":null,"labels":[]}',
  );
  async function request(
    method: "GET" | "POST",
    next = page,
    payload?: unknown,
  ) {
    setBusy(true);
    setError("");
    setData(undefined);
    try {
      const url = "/api/cmdb/" + encodeURIComponent(tenant);
      if (method === "POST") {
        const response = await fetch(url, {
          method,
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload ?? JSON.parse(command)),
        });
        if (!response.ok)
          throw new Error("Operación rechazada (" + response.status + ")");
      }
      const response = await fetch(url + "?page=" + next, {
        cache: "no-store",
      });
      if (!response.ok)
        throw new Error("Consulta no disponible (" + response.status + ")");
      setData(await response.json());
      setPage(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de catálogo");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h2>Inventario CMDB</h2>
      <p>
        Requiere sesión de propietario de organización. No introduzcas
        credenciales ni secretos.
      </p>
      <label>
        Organización (UUID){" "}
        <input
          disabled={busy}
          value={tenant}
          onChange={(e) => {
            setTenant(e.target.value);
            setData(undefined);
            setPage(1);
          }}
        />
      </label>
      <button disabled={busy || !tenant} onClick={() => void request("GET", 1)}>
        Consultar
      </button>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <section>
            <h3>Plantillas Volantius</h3>
            <p>
              Importación voluntaria al catálogo de esta organización. No
              verifica titularidad ni credenciales, ni crea servicios, ambientes
              o conexiones.
            </p>
            {volantiusTemplates.map((template) => (
              <article key={template.key}>
                <strong>{template.name}</strong> · {template.category}
                <p>Sin conexión · salud desconocida · sin métricas</p>
                <button
                  disabled={busy}
                  onClick={() =>
                    void request("POST", 1, {
                      kind: "template",
                      action: "import",
                      templateKey: template.key,
                    })
                  }
                >
                  Importar {template.name}
                </button>
              </article>
            ))}
          </section>
          <section>
            <h3>Sincronización sandbox</h3>
            {(data.sync ?? []).map((row) => (
              <article key={row.id}>
                <p>
                  Conexión {row.id} · Recursos publicados: {row.resources}{" "}
                  (simulados)
                </p>
                <p>
                  Última sincronización completa:{" "}
                  {row.last_success ?? "Sin datos"}
                </p>
                <p>
                  {row.failure_code ??
                    (row.cursor
                      ? "Paginación pendiente"
                      : "Listo para snapshot")}
                </p>
                <button
                  disabled={busy}
                  onClick={() =>
                    void request("POST", page, {
                      kind: "sync",
                      action: "page",
                      id: row.id,
                      version: row.version,
                      revision: row.revision,
                    })
                  }
                >
                  Sincronizar siguiente página
                </button>
              </article>
            ))}
          </section>
          {(data.githubPilot ?? []).length > 0 && (
            <section>
              <h3>Piloto GitHub (solo metadatos)</h3>
              {data.githubPilot?.map((row) => (
                <article key={row.id}>
                  <p>
                    CelizD/OPSENTIS ·{" "}
                    {row.simulated ? "Simulado" : "Piloto real autorizado"}
                  </p>
                  <p>
                    Última observación: {row.observed_at ?? "Sin datos"} ·
                    Revisión {row.revision}
                  </p>
                  <p>Disponibilidad: desconocida</p>
                </article>
              ))}
            </section>
          )}
          <Onboarding
            key={tenant}
            tenant={tenant}
            rows={data.onboarding}
            refresh={() => void request("GET")}
          />
          <p>Página {page}</p>
          <button
            disabled={busy || page <= 1}
            onClick={() => void request("GET", page - 1)}
          >
            Anterior
          </button>
          <button
            disabled={
              busy ||
              !Object.values(data).some(
                (rows) => Array.isArray(rows) && rows.length === 100,
              )
            }
            onClick={() => void request("GET", page + 1)}
          >
            Siguiente
          </button>
          {(
            ["projects", "environments", "services", "dependencies"] as const
          ).map((kind) => (
            <article key={kind}>
              <h3>{kind}</h3>
              {data[kind].length === 0 ? (
                <p>Sin registros en esta página</p>
              ) : (
                <ul>
                  {data[kind].map((row, index) => (
                    <li key={String(row.id ?? index)}>
                      <pre>{JSON.stringify(row, null, 2)}</pre>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </>
      )}
      <h3>Administrar catálogo</h3>
      <label>
        Comando JSON (create, update, archive)
        <textarea
          rows={8}
          value={command}
          onChange={(e) => setCommand(e.target.value)}
        />
      </label>
      <button disabled={busy || !tenant} onClick={() => void request("POST")}>
        Aplicar cambio
      </button>
    </section>
  );
}
