import { routes, volantiusTemplates } from "@opsentis/contracts";
import Catalog from "./catalog";
import { notFound } from "next/navigation";
export default async function Section({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!routes.some((r) => r === section)) notFound();
  return (
    <>
      <header>
        <p>OPERACIONES / {section.toUpperCase()}</p>
        <h1>{section === "overview" ? "Centro de operaciones" : section}</h1>
      </header>
      {section === "overview" ? (
        <>
          <section className="tiles">
            <article>
              <small>Plantillas Volantius · no verificadas</small>
              <h2>{volantiusTemplates.length}</h2>
            </article>
            <article>
              <small>Disponibilidad real</small>
              <h2>Sin datos</h2>
            </article>
            <article>
              <small>Incidentes reales</small>
              <h2>Sin datos</h2>
            </article>
          </section>
          <h2>Plantillas de planificación (sin conexiones reales)</h2>
          <div className="projects">
            {volantiusTemplates.map((p) => (
              <article key={p.key}>
                <strong>{p.name}</strong>
                <small>{p.category}</small>
                <span>
                  Desconocido · sin integrar · titularidad no verificada
                </span>
              </article>
            ))}
          </div>
        </>
      ) : section === "projects" ? (
        <Catalog />
      ) : (
        <article>
          <h2>Módulo planificado</h2>
          <p>
            La implementación se realizará en la fase correspondiente. No se
            muestran métricas inventadas ni datos de producción.
          </p>
        </article>
      )}
    </>
  );
}
