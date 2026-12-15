import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Loader2 } from 'lucide-react';
import logo from '../../public/images/logo.png';

/**
 * Paisaje del Lof: un lago, cerros y una cabaña. El sol es el punto naranja del logo y es lo
 * único que se mueve (sale una vez al cargar). Formas planas, sin degradés: los colores salen
 * de la escala `lof`, así que si cambia la marca, cambia el paisaje.
 */
const Landscape = () => (
  <svg
    aria-hidden
    viewBox="0 0 800 600"
    preserveAspectRatio="xMidYMax slice"
    className="absolute inset-0 h-full w-full"
  >
    <rect width="800" height="600" className="fill-lof-100" />

    {/* Sol: halo + disco */}
    <g className="animate-sunrise">
      <circle cx="560" cy="205" r="72" className="fill-ember-400" opacity="0.2" />
      <circle cx="560" cy="205" r="44" className="fill-ember-500" />
    </g>

    {/* Cerros, de lejos a cerca */}
    <path d="M0 370 L120 280 L220 340 L360 230 L500 350 L620 290 L800 380 V600 H0Z" className="fill-lof-200" />
    <path d="M0 425 L150 335 L270 405 L420 305 L580 415 L700 355 L800 405 V600 H0Z" className="fill-lof-300" />
    <path d="M0 470 C150 420 300 440 420 470 S680 450 800 482 V600 H0Z" className="fill-lof-500" />

    {/* Cabaña con la luz encendida */}
    <polygon points="138,422 162,404 186,422" className="fill-lof-900" />
    <rect x="144" y="422" width="36" height="24" className="fill-lof-900" />
    <rect x="156" y="430" width="7" height="9" className="fill-ember-400" />

    {/* Lago y reflejo del sol */}
    <rect y="478" width="800" height="122" className="fill-lof-800" />
    <g className="fill-ember-400" opacity="0.65">
      <rect x="520" y="498" width="80" height="3" rx="1.5" />
      <rect x="532" y="518" width="56" height="3" rx="1.5" />
      <rect x="542" y="540" width="36" height="3" rx="1.5" />
      <rect x="550" y="564" width="20" height="3" rx="1.5" />
    </g>
    <g className="fill-lof-600" opacity="0.55">
      <rect x="120" y="506" width="90" height="3" rx="1.5" />
      <rect x="300" y="532" width="120" height="3" rx="1.5" />
      <rect x="640" y="520" width="70" height="3" rx="1.5" />
    </g>
  </svg>
);

const Login = () => {
  const { user, login, loading } = useAuth();
  const { strings } = useLanguage();

  // Si ya está logueado, lo mandamos al Home
  if (user) return <Navigate to="/" replace />;

  return (
    <div className="min-h-screen flex flex-col md:grid md:grid-cols-[1.1fr_1fr]">
      {/* Paisaje: franja baja en móvil (no le quita la pantalla al formulario), panel completo en escritorio */}
      <aside className="relative h-60 md:h-auto md:min-h-screen overflow-hidden bg-lof-100">
        <Landscape />
        <p className="relative font-display text-3xl md:text-6xl leading-[1.05] text-lof-900 px-6 pt-8 md:px-12 md:pt-14">
          Mari mari<br />kom pu che
        </p>
      </aside>

      {/* En móvil el formulario sube como una hoja sobre el lago */}
      <main className="relative z-10 -mt-7 md:mt-0 flex-1 flex flex-col justify-center rounded-t-3xl md:rounded-none bg-slate-50 px-6 pt-8 pb-10 md:px-16">
        <div className="w-full max-w-sm mx-auto md:mx-0">
          <img src={logo} alt="Lof App" className="h-14 w-auto -ml-2 mb-6" />

          <h1 className="text-3xl md:text-4xl text-slate-900 mb-3">{strings.auth.loginTitle}</h1>
          <p className="text-slate-600 mb-8">{strings.auth.loginSubtitle}</p>

          {loading ? (
            <div className="flex justify-start p-4">
              <Loader2 className="animate-spin text-lof-600" />
            </div>
          ) : (
            <button
              onClick={login}
              className="w-full flex items-center justify-center gap-3 bg-white border border-slate-300 hover:border-lof-400 hover:bg-lof-50 text-slate-800 font-semibold py-3.5 px-4 rounded-xl transition-colors"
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
