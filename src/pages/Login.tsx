import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Loader2 } from 'lucide-react';
import logo from '../../public/images/logo.png';

const Login = () => {
  const { user, login, loading } = useAuth();
  const { strings } = useLanguage();

  // Si ya está logueado, lo mandamos al Home
  if (user) return <Navigate to="/" replace />;

  return (
    <div className="min-h-screen grid md:grid-cols-[1fr_1.1fr]">
      {/* Saludo: lo único "decorado" de la pantalla. En móvil es un banner superior. */}
      <aside className="bg-lof-800 text-white flex items-end px-8 py-10 md:p-14 order-first">
        <div>
          <span className="inline-block h-3 w-3 rounded-full bg-ember-500 mb-5" aria-hidden />
          <p className="font-display text-4xl md:text-6xl leading-[1.05]">Mari mari<br />kom pu che</p>
        </div>
      </aside>

      <main className="flex items-center justify-center px-6 py-12 bg-slate-50">
        <div className="w-full max-w-sm">
          <img src={logo} alt="Lof App" className="h-16 w-auto -ml-2 mb-8" />

          <h1 className="text-3xl text-slate-900 mb-2">{strings.auth.loginTitle}</h1>
          <p className="text-slate-600 mb-8">{strings.auth.loginSubtitle}</p>

          {loading ? (
            <div className="flex justify-start p-4">
              <Loader2 className="animate-spin text-lof-600" />
            </div>
          ) : (
            <button
              onClick={login}
              className="w-full flex items-center justify-center gap-3 bg-white border border-slate-300 hover:border-lof-400 hover:bg-lof-50 text-slate-800 font-semibold py-3 px-4 rounded-xl transition-colors"
            >
              <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="w-5 h-5" />
              {strings.auth.btnGoogle}
            </button>
          )}

          <p className="text-sm text-slate-500 mt-8">Solo para uso familiar del Lof.</p>
        </div>
      </main>
    </div>
  );
};

export default Login;
