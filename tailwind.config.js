import colors from "tailwindcss/colors";

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        // Texto: Instrument Sans. Títulos y cifras grandes: Young Serif (un solo peso: no usar font-bold).
        sans: ['"Instrument Sans Variable"', "ui-sans-serif", "system-ui", "sans-serif"],
        display: ['"Young Serif"', "ui-serif", "Georgia", "serif"],
      },
      colors: {
        // Marca: "azul lago", sale del azul marino del logo. Acciones primarias,
        // navegación activa, estados informativos.
        lof: {
          50: "#f0f5f8",
          100: "#dce8ef",
          200: "#bcd3e0",
          300: "#8fb5cb",
          400: "#5a90ae",
          500: "#3a7595",
          600: "#2c5f7c",
          700: "#254e66",
          800: "#1f3f52",
          900: "#192f3e",
          earth: "#78350f",
        },
        // Brasa: el punto naranja del logo. Un único uso: lo que está pasando AHORA.
        ember: {
          400: "#f59e42",
          500: "#ec8a1f",
          600: "#d97706",
        },
        // Neutros cálidos: toda la app usa slate-*; lo remapeamos a "piedra" de una vez
        // para que los grises tiren a madera/arena y no a azul de Tailwind.
        slate: colors.stone,
        // Colores SEMÁNTICOS: usar estos (y no emerald/amber/rose directo)
        // para que cada color signifique una sola cosa en toda la app.
        success: colors.emerald, // dinero recibido, pagado, disponible
        warning: colors.amber,   // pendiente, requiere atención
        danger: colors.rose,     // vencido, error, acciones destructivas
      },
      keyframes: {
        // El sol del Login: sale una sola vez al cargar.
        sunrise: {
          "0%": { opacity: "0", transform: "translateY(48px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in-down": {
          "0%": { opacity: "0", transform: "translateY(-4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "slide-up": {
          "0%": { opacity: "0", transform: "translateY(16px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        sunrise: "sunrise 1.4s cubic-bezier(0.2, 0.7, 0.2, 1) both",
        "fade-in-down": "fade-in-down 0.15s ease-out",
        "slide-up": "slide-up 0.2s ease-out",
      },
    },
  },
  plugins: [],
};
