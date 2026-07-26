/**
 * Un fallo, contado siempre igual.
 *
 * El titulo dice que no se pudo hacer y el mensaje viene del backend, que es
 * quien sabe por que. Tenerlo en un sitio evita que cada vista invente su propia
 * forma de dar una mala noticia: el usuario aprende a leer un solo formato.
 */
import { describeError } from "../api/client.js";

interface Props {
  /** Que no se pudo hacer, en las palabras de la vista. */
  title: string;
  /** El fallo tal cual llego. Se traduce aqui, no en quien llama. */
  cause: unknown;
}

export function ErrorNotice({ title, cause }: Props) {
  return (
    <div className="notice is-error" role="alert">
      <h2>{title}</h2>
      <p>{describeError(cause)}</p>
    </div>
  );
}
