import type { ReactNode } from "react";
import { routes } from "@opsentis/contracts";
import Link from "next/link";
import "./style.css";
export const metadata = { title: "OPSENTIS | Operations Center" };
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <a className="skip" href="#main">
          Saltar al contenido
        </a>
        <aside>
          <strong>OPSENTIS</strong>
          <small>VOLANTIUS</small>
          <nav aria-label="Módulos">
            {routes.map((r) => (
              <Link key={r} href={"/" + r}>
                {r}
              </Link>
            ))}
          </nav>
        </aside>
        <main id="main">
          <div className="banner">
            SANDBOX · Datos sintéticos · Sin conexiones reales
          </div>
          {children}
        </main>
      </body>
    </html>
  );
}
