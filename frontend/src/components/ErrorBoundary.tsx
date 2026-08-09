/**
 * Ultima red del frontend.
 *
 * Un fallo al renderizar deja la pagina en blanco sin decir nada, que es la peor
 * forma de fallar: el usuario no sabe si esta cargando, si se rompio o si no hay
 * datos. Aqui al menos se dice, y se ofrece recargar.
 *
 * Es un componente de clase porque React no tiene equivalente en hooks: no hay
 * `useErrorBoundary`.
 *
 * No recoge los rechazos de promesas — para eso cada vista guarda su ApiError.
 */
import { Component, type ErrorInfo, type ReactNode } from "react";
import { describeError } from "../api/client.js";

interface Props {
  children: ReactNode;
}

interface State {
  error: unknown;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    // La traza completa a la consola: el mensaje de la pantalla es para el
    // usuario, esto es para quien tenga que arreglarlo.
    console.error("Fallo al renderizar:", error, info.componentStack);
  }

  override render(): ReactNode {
    if (this.state.error === null) return this.props.children;
    const en = document.documentElement.lang === "en";

    return (
      <div className="notice is-error" role="alert">
        <h2>{en ? "The interface crashed" : "La interfaz se rompió"}</h2>
        <p>{describeError(this.state.error)}</p>
        <p>
          {en ? "Your data is unaffected: the browser did not write anything to the graph. Reload the page to try again." : "Los datos no están afectados: nada se escribe en el grafo desde el navegador. Recarga la página para volver a intentarlo."}
        </p>
      </div>
    );
  }
}
