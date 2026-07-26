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

    return (
      <div className="notice is-error" role="alert">
        <h2>La interfaz se rompio</h2>
        <p>{describeError(this.state.error)}</p>
        <p>
          Los datos no estan afectados: nada se escribe en el grafo desde el
          navegador. Recarga la pagina para volver a intentarlo.
        </p>
      </div>
    );
  }
}
