import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { getPropertyById, type Property } from '../services/propertyService';

interface PropertyContextType {
  property: Property | null;
  isAdmin: boolean;
  loading: boolean;
  /** Vuelve a leer la propiedad. Llamar tras cambiar miembros o admins (Configuración). */
  refresh: () => void;
}

const PropertyContext = createContext<PropertyContextType | null>(null);

/**
 * Carga la propiedad actual UNA sola vez y la comparte (nombre, admins).
 * Antes cada componente (Home, Navbar, hooks) la pedía por su cuenta a Firestore.
 */
export const PropertyProvider = ({ children }: { children: ReactNode }) => {
  const { propertyId } = useParams<{ propertyId: string }>();
  const { user } = useAuth();

  const { data, loading, reload } = useAsyncData<Property | null>(
    () => (propertyId ? getPropertyById(propertyId) : Promise.resolve(null)),
    [propertyId]
  );
  const property = data ?? null;

  const value = useMemo<PropertyContextType>(() => ({
    property,
    isAdmin: !!user && !!property?.admins?.includes(user.uid),
    // "cargando" = todavía no hay ninguna respuesta; una recarga no apaga lo ya mostrado.
    loading: loading && data === undefined,
    refresh: reload,
  }), [property, user, loading, data, reload]);

  return <PropertyContext.Provider value={value}>{children}</PropertyContext.Provider>;
};

/**
 * Devuelve null cuando se usa FUERA de una propiedad (ej: "/" o "/profile").
 * Eso permite que el Navbar sea el mismo en ambos contextos.
 */
// eslint-disable-next-line react-refresh/only-export-components
export const usePropertyContext = () => useContext(PropertyContext);
