import { routes } from "@opsentis/contracts";
import Catalog from "./catalog";
import { notFound } from "next/navigation";
const projects = ["QSS", "TAVORA", "VINCLEA", "BARBETHEUS", "AULENTIS", "KERN"];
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
              <small>Proyectos de demostración</small>
              <h2>6</h2>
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
          <h2>Inventario de demostración</h2>
          <div className="projects">
            {projects.map((p) => (
              <article key={p}>
                <strong>{p}</strong>
                <span>Desconocido · sin integrar</span>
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
