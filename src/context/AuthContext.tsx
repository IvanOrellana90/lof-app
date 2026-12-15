import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  signInWithPopup,
  signInWithRedirect,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { auth, db, googleProvider } from '../services/firebase';
import { useLanguage } from './LanguageContext';

interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  role: 'admin' | 'member';
}

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  isAdmin: boolean;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const { strings } = useLanguage();

  // --- LOGIN CON POPUP ---
  // Antes un fallo solo iba a la consola y la persona no veía nada. Ahora se explica la causa.
  const login = async () => {
    const t = strings.auth.errors;
    try {
      setLoading(true);
      // El Popup no recarga la página, espera aquí mismo el resultado
      await signInWithPopup(auth, googleProvider);
      // No necesitamos hacer nada más, onAuthStateChanged detectará el login
    } catch (error) {
      const code = (error as { code?: string }).code ?? 'unknown';
      console.error('Error al iniciar sesión con Popup', code, error);

      // Muchos navegadores móviles bloquean el popup: reintentamos redirigiendo la página.
      if (code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectError) {
          console.error('Error al iniciar sesión con redirección', redirectError);
        }
      }

      setLoading(false); // Quitamos loading si falla o el usuario cierra la ventana

      // Cerrar la ventana a propósito no es un error.
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;

      const message =
        code === 'auth/unauthorized-domain' ? t.domain(window.location.hostname)
          : code === 'auth/popup-blocked' ? t.popupBlocked
            : code === 'auth/network-request-failed' ? t.network
              : code === 'auth/operation-not-allowed' ? t.notEnabled
                : t.generic;
      toast.error(message, { description: code, duration: 10000 });
    }
  };

  const logout = async () => {
    await signOut(auth);
    setUser(null);
  };

  const refreshUser = async () => {
    if (!auth.currentUser) return;
    try {
      const userRef = doc(db, "users", auth.currentUser.uid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        setUser(userSnap.data() as UserProfile);
      }
    } catch (error) {
      console.error("Error refrescando usuario", error);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {

        try {
          const userRef = doc(db, "users", firebaseUser.uid);
          const userSnap = await getDoc(userRef);

          if (userSnap.exists()) {
            setUser(userSnap.data() as UserProfile);
          } else {
            // Crear usuario si es la primera vez
            const newUser: UserProfile = {
              uid: firebaseUser.uid,
              email: firebaseUser.email?.toLowerCase() || null,
              displayName: firebaseUser.displayName,
              photoURL: firebaseUser.photoURL,
              role: 'member'
            };
            await setDoc(userRef, newUser);
            setUser(newUser);
          }
        } catch (error) {
          console.error("🔥 Error leyendo BD, usando modo básico:", error);
          // Si falla Firestore, dejamos entrar al usuario igual
          setUser({
            uid: firebaseUser.uid,
            email: firebaseUser.email?.toLowerCase() || null,
            displayName: firebaseUser.displayName,
            photoURL: firebaseUser.photoURL,
            role: 'member'
          });
        }
      } else {
        console.log("⚠️ No hay usuario logueado (Esperando login...)");
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      login,
      logout,
      isAdmin: user?.role === 'admin',
      refreshUser
    }}>
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider');
  }
  return context;
};