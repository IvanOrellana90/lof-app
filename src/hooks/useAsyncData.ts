import { useCallback, useEffect, useState, type DependencyList } from 'react';

interface AsyncData<T> {
  /** undefined hasta que llega la primera respuesta (úsalo para el esqueleto inicial). */
  data: T | undefined;
  /** true mientras hay una petición en curso, también en recargas. */
  loading: boolean;
  /** Vuelve a pedir los datos (p. ej. tras guardar algo). */
  reload: () => void;
}

/**
 * Carga de datos con cancelación. Reemplaza el patrón repetido en cada pantalla:
 *
 *   const [x, setX] = useState(); const [loading, setLoading] = useState(true);
 *   useEffect(() => { load(); }, [id]);     // ← setState sincrónico dentro del efecto
 *
 * - Ignora respuestas de peticiones viejas (si cambian los parámetros o se desmonta).
 * - La respuesta anterior se conserva mientras llega la nueva (no hay parpadeo al recargar).
 * - `fetcher` debe manejar sus propios errores (los servicios de esta app ya devuelven []/null).
 *   Si lanza, se registra en consola y `data` conserva el último valor.
 */
export function useAsyncData<T>(fetcher: () => Promise<T>, deps: DependencyList): AsyncData<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const result = await fetcher();
        if (!cancelled) setData(result);
      } catch (error) {
        console.error('useAsyncData: error al cargar', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // `fetcher` se redefine en cada render; las dependencias reales las declara quien llama.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  const reload = useCallback(() => setVersion(v => v + 1), []);

  return { data, loading, reload };
}
