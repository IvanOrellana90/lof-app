import { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext';
import { saveSettings, type AppSettings } from '../services/settingsService';
import { usePropertyContext } from '../context/PropertyContext';
import { getPropertyById, updateAllowedEmails, updatePropertyAdmins } from '../services/propertyService';
import { getAllUsers, type UserData } from '../services/userService';
import { useAuth } from '../context/AuthContext';
import { toast } from 'sonner';
import { Save, DollarSign, Baby, CreditCard, Users, Plus, Trash2, Mail, Receipt, AlertCircle, UserCog, Check } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import SegmentedTabs from '../components/ui/SegmentedTabs';

const Settings = () => {
  const { user: currentUser } = useAuth();
  const { propertyId } = useParams();
  const { settings, refreshSettings } = useSettings();
  const propertyCtx = usePropertyContext();
  const { strings } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const [formData, setFormData] = useState<AppSettings>(settings);
  const [allowedEmails, setAllowedEmails] = useState<string[]>([]);
  const [propertyAdmins, setPropertyAdmins] = useState<string[]>([]);
  const [users, setUsers] = useState<UserData[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Estado para trackear cambios pendientes
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Cargar datos iniciales
  useEffect(() => {
    setFormData({
      ...settings,
      fixedCosts: settings.fixedCosts || [],
      bankDetails: settings.bankDetails || {
        accountName: "", rut: "", bankName: "", accountType: "", accountNumber: "", email: ""
      }
    });

    const loadData = async () => {
      if (propertyId) {
        const [prop, usersData] = await Promise.all([
          getPropertyById(propertyId),
          getAllUsers()
        ]);

        if (prop) {
          setAllowedEmails(prop.allowedEmails || []);
          setPropertyAdmins(prop.admins || []);
        }
        setUsers(usersData);
      }
    };
    loadData();
  }, [settings, propertyId]);

  // Detectar cambios en formData
  useEffect(() => {
    const hasChanges = JSON.stringify(formData) !== JSON.stringify(settings);
    setHasUnsavedChanges(hasChanges);
  }, [formData, settings]);



  // Pestaña en la URL (?tab=rentals) para poder enlazarla. Los cambios sin guardar se conservan al cambiar de pestaña.
  type Tab = 'members' | 'rentals' | 'payment';
  const urlTab = searchParams.get('tab');
  const tab: Tab = urlTab === 'rentals' || urlTab === 'payment' ? urlTab : 'members';
  const selectTab = (next: Tab) => setSearchParams(next === 'members' ? {} : { tab: next }, { replace: true });

  // Manejadores de cambios
  const handleNumberChange = <
    S extends keyof AppSettings,
    F extends keyof AppSettings[S]
  >(
    section: S,
    field: F,
    value: string
  ) => {
    setFormData(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: Number(value) || 0,
      },
    }));
  };

  const handleTextChange = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      bankDetails: { ...prev.bankDetails, [field]: value }
    }));
  };

  const addFixedCost = () => {
    const newCost = {
      id: `fc-${Date.now()}`,
      name: "",
      value: 0,
      isOptional: false
    };
    setFormData(prev => ({
      ...prev,
      fixedCosts: [...prev.fixedCosts, newCost]
    }));
  };

  const removeFixedCost = (id: string) => {
    setFormData(prev => ({
      ...prev,
      fixedCosts: prev.fixedCosts.filter(cost => cost.id !== id)
    }));
  };

  const handleFixedCostChange = (id: string, field: 'name' | 'value' | 'isOptional', value: string | number | boolean) => {
    setFormData(prev => ({
      ...prev,
      fixedCosts: prev.fixedCosts.map(cost =>
        cost.id === id ? { ...cost, [field]: value } : cost
      )
    }));
  };

  // --- MIEMBROS: GUARDAR AUTOMÁTICAMENTE ---
  const handleAddEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || !propertyId) return;

    if (!newEmail.includes('@') || !newEmail.includes('.')) {
      toast.error("Ingresa un correo válido");
      return;
    }

    const lowerEmail = newEmail.trim().toLowerCase();

    // ✅ Verificar duplicados antes de agregar
    if (allowedEmails.includes(lowerEmail)) {
      toast.error("Este correo ya está en la lista");
      setNewEmail(""); // Limpiar el input
      return;
    }

    const updatedEmails = [...allowedEmails, lowerEmail];

    try {
      const result = await updateAllowedEmails(propertyId, updatedEmails);
      if (result.success) {
        setAllowedEmails(updatedEmails);
        setNewEmail("");
        propertyCtx?.refresh();
        toast.success("Miembro agregado correctamente");
      } else {
        toast.error("Error al agregar miembro");
      }
    } catch (error) {
      toast.error("Error al guardar");
    }
  };

  const handleRemoveEmail = async (emailToRemove: string) => {
    if (!propertyId) return;

    const updatedEmails = allowedEmails.filter(email => email !== emailToRemove);

    // Guardar inmediatamente
    try {
      const result = await updateAllowedEmails(propertyId, updatedEmails);
      if (result.success) {
        setAllowedEmails(updatedEmails);
        propertyCtx?.refresh();
        toast.success("Miembro eliminado");
      } else {
        toast.error("Error al eliminar miembro");
      }
    } catch (error) {
      toast.error("Error al guardar");
    }
  };

  const handleToggleAdmin = async (email: string) => {
    if (!propertyId) return;

    // Buscar al usuario por email para obtener su UID
    const targetUser = users.find(u => u.email.toLowerCase() === email.toLowerCase());

    if (!targetUser) {
      toast.error("El usuario debe registrarse primero para ser admin");
      return;
    }

    const isAdmin = propertyAdmins.includes(targetUser.uid);
    let updatedAdmins: string[];

    if (isAdmin) {
      // No permitir que el usuario actual se quite a sí mismo de admin
      if (targetUser.uid === currentUser?.uid) {
        toast.error("No puedes quitarte el permiso de admin a ti mismo");
        return;
      }
      updatedAdmins = propertyAdmins.filter(uid => uid !== targetUser.uid);
    } else {
      updatedAdmins = [...propertyAdmins, targetUser.uid];
    }

    try {
      const result = await updatePropertyAdmins(propertyId, updatedAdmins);
      if (result.success) {
        setPropertyAdmins(updatedAdmins);
        propertyCtx?.refresh();
        toast.success(isAdmin ? "Permiso de admin quitado" : "Usuario ahora es admin");
      } else {
        toast.error("Error al actualizar permisos");
      }
    } catch (error) {
      toast.error("Error al guardar");
    }
  };

  // Guardar solo configuración (precios, costos fijos, datos bancarios)
  const handleSaveSettings = async () => {
    if (!propertyId) return;
    setIsSaving(true);

    try {
      const result = await saveSettings(propertyId, formData);
      if (result.success) {
        toast.success("Configuración guardada");
        await refreshSettings();
        setHasUnsavedChanges(false);
      } else {
        toast.error("Error al guardar configuración");
      }
    } catch (error) {
      toast.error("Error crítico al guardar");
    }

    setIsSaving(false);
  };

  return (
    <div className="px-4 py-6 md:py-8 pb-40">
      <div className="space-y-6">

        <div>
          <h1 className="text-2xl md:text-3xl text-slate-900">{strings.nav.settings}</h1>
          <p className="text-slate-600 mt-1">{strings.settings.subtitle}</p>
        </div>

        <SegmentedTabs
          value={tab}
          onChange={selectTab}
          tabs={[
            { id: 'members', label: strings.settings.tabMembers },
            { id: 'rentals', label: strings.settings.tabRentals },
            { id: 'payment', label: strings.settings.tabPayment },
          ]}
        />

        {tab === 'members' && (
          <div className="space-y-6">
          {/* CARD 1: MIEMBROS - Con badge de "Auto-guardado" */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-6 pb-2 border-b border-slate-100">
              <h3 className="flex items-center gap-2 font-bold text-lg text-slate-800">
                <Users className="text-lof-600" size={20} /> {strings.settings.membersTitle}
              </h3>
              <span className="text-xs font-bold text-success-700 bg-success-50 px-3 py-1 rounded-full">
                ✓ Auto-guardado
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
              <div className="lg:col-span-2 space-y-6">
              <p className="text-sm text-slate-500">
                {strings.settings.membersDesc}
              </p>

              <form onSubmit={handleAddEmail} className="flex gap-2">
                <div className="relative flex-1">
                  <Mail className="absolute left-3 top-3.5 text-slate-400" size={18} />
                  <input
                    type="email"
                    placeholder="ejemplo@gmail.com"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="w-full pl-10 p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-lof-500 outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!newEmail}
                  className="bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-4 py-3 rounded-xl transition-colors font-medium"
                >
                  <Plus size={20} />
                </button>
              </form>
              </div>

              <div className="lg:col-span-3 space-y-2">
                {allowedEmails.length === 0 && (
                  <p className="text-center text-slate-400 text-sm italic py-4">
                    {strings.settings.noMembers}
                  </p>
                )}

                {allowedEmails.map((email) => {
                  const registeredUser = users.find(u => u.email.toLowerCase() === email.toLowerCase());
                  const isAdmin = registeredUser && propertyAdmins.includes(registeredUser.uid);

                  return (
                    <div key={email} className="flex justify-between items-center p-3 bg-slate-50 rounded-lg border border-slate-100 group hover:border-slate-300 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-lof-100 text-lof-700 flex items-center justify-center font-bold text-xs relative">
                          {email.charAt(0).toUpperCase()}
                          {isAdmin && (
                            <div className="absolute -top-1 -right-1 bg-lof-600 border-2 border-white rounded-full p-0.5" title="Admin">
                              <Check size={8} className="text-white" />
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col">
                          <span className="text-slate-700 font-medium text-sm">{email}</span>
                          {!registeredUser ? (
                            <span className="text-[10px] text-slate-400">Sin registrar</span>
                          ) : (
                            <span className="text-[10px] text-lof-600 font-medium">{isAdmin ? 'Administrador' : 'Miembro'}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {registeredUser && (
                          <button
                            onClick={() => handleToggleAdmin(email)}
                            className={`p-2 rounded-lg transition-colors ${isAdmin ? 'text-lof-600 hover:bg-lof-50' : 'text-slate-400 hover:text-lof-600 hover:bg-lof-50'}`}
                            title={isAdmin ? "Quitar admin" : "Hacer admin"}
                          >
                            <UserCog size={16} />
                          </button>
                        )}
                        <button
                          onClick={() => handleRemoveEmail(email)}
                          className="text-slate-400 hover:text-danger-600 p-2 transition-colors"
                          title="Eliminar acceso"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          </div>
        )}

        {tab === 'payment' && (
          <div className="space-y-6">
          {/* CARD 2: DATOS BANCARIOS */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <h3 className="flex items-center gap-2 font-bold text-lg text-slate-800 mb-6 pb-2 border-b border-slate-100">
              <CreditCard className="text-lof-600" size={20} /> {strings.settings.bankDetailsTitle}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nombre Titular</label>
                <input type="text" value={formData.bankDetails?.accountName || ''} onChange={(e) => handleTextChange('accountName', e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-lof-500 outline-none" />
                            </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">RUT</label>
                <input type="text" value={formData.bankDetails?.rut || ''} onChange={(e) => handleTextChange('rut', e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-lof-500 outline-none" />
                              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Banco</label>
                <input type="text" value={formData.bankDetails?.bankName || ''} onChange={(e) => handleTextChange('bankName', e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-lof-500 outline-none" placeholder="Ej: Banco de Chile" />
                              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Tipo de Cuenta</label>
                <input type="text" value={formData.bankDetails?.accountType || ''} onChange={(e) => handleTextChange('accountType', e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-lof-500 outline-none" placeholder="Ej: Cta Corriente" />
                              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Número de Cuenta</label>
                <input type="text" value={formData.bankDetails?.accountNumber || ''} onChange={(e) => handleTextChange('accountNumber', e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-lof-500 outline-none" />
                              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{strings.settings.notificationEmail}</label>
                <input type="email" value={formData.bankDetails?.email || ''} onChange={(e) => handleTextChange('email', e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-lof-500 outline-none" />
                            </div>
            </div>
          </div>
          </div>
        )}

        {tab === 'rentals' && (
          <div className="space-y-6">
          {/* CARD 3: PRECIOS Y REGLAS */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-8">
              <div className="space-y-8">
                <div>
                  <h3 className="flex items-center gap-2 font-bold text-lg text-slate-800 mb-4 pb-2 border-b border-slate-100">
                    <DollarSign className="text-lof-600" size={20} /> {strings.settings.pricesTitle}
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{strings.settings.adults}</label>
                      <input type="number" value={formData.prices.adultPerDay} onChange={(e) => handleNumberChange('prices', 'adultPerDay', e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-lof-500 outline-none" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{strings.settings.children}</label>
                      <input type="number" value={formData.prices.childPerDay} onChange={(e) => handleNumberChange('prices', 'childPerDay', e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-lof-500 outline-none" />
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="flex items-center gap-2 font-bold text-lg text-slate-800 mb-4 pb-2 border-b border-slate-100">
                    <Baby className="text-lof-600" size={20} /> {strings.settings.rulesTitle}
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{strings.settings.childMaxAge}</label>
                      <input type="number" value={formData.limits.childMaxAge} onChange={(e) => handleNumberChange('limits', 'childMaxAge', e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-lof-500 outline-none" />
                      <p className="text-xs text-slate-400 mt-1">{strings.settings.childMaxAgeDesc}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* COSTOS FIJOS */}
              <div>
                <h3 className="flex items-center gap-2 font-bold text-lg text-slate-800 mb-4 pb-2 border-b border-slate-100">
                  <Receipt className="text-lof-600" size={20} /> {strings.settings.fixedCostsTitle}
                </h3>
                <p className="text-sm text-slate-500 mb-4">
                  {strings.settings.fixedCostsDesc}
                </p>

                <div className="space-y-3 mb-4">
                  {(formData.fixedCosts || []).map((cost) => (
                    <div key={cost.id} className="flex flex-wrap gap-3">
                      <input
                        type="text"
                        value={cost.name}
                        onChange={(e) => handleFixedCostChange(cost.id, 'name', e.target.value)}
                        placeholder="Nombre (ej: Limpieza)"
                        className="flex-1 min-w-[12rem] p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-lof-500 outline-none"
                      />
                      <input
                        type="number"
                        value={cost.value}
                        onChange={(e) => handleFixedCostChange(cost.id, 'value', Number(e.target.value))}
                        placeholder="Monto"
                        className="w-32 p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-lof-500 outline-none"
                      />
                      <label className="flex items-center gap-2 cursor-pointer bg-slate-50 px-3 border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors">
                        <input
                          type="checkbox"
                          checked={cost.isOptional}
                          onChange={(e) => handleFixedCostChange(cost.id, 'isOptional', e.target.checked)}
                          className="w-4 h-4 text-lof-600 rounded border-slate-300 focus:ring-lof-500"
                        />
                        <span className="text-xs font-medium text-slate-600 uppercase tracking-tight">Opcional</span>
                      </label>
                      <button
                        onClick={() => removeFixedCost(cost.id)}
                        className="p-3 text-danger-600 hover:bg-danger-50 rounded-xl transition-colors"
                        title="Eliminar"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))}

                  {(!formData.fixedCosts || formData.fixedCosts.length === 0) && (
                    <p className="text-center text-slate-400 text-sm italic py-4">
                      {strings.settings.noFixedCosts}
                    </p>
                  )}
                </div>

                <button
                  onClick={addFixedCost}
                  className="flex items-center gap-2 text-lof-600 hover:text-lof-700 font-medium text-sm"
                >
                  <Plus size={16} /> {strings.settings.addFixedCost}
                </button>
              </div>
            </div>
          </div>
          </div>
        )}

      </div>

      {/* Una sola barra de guardado, fija, para todo lo que no se guarda solo.
          Sobre la barra inferior en móvil; a la derecha del menú lateral en escritorio. */}
      {hasUnsavedChanges && (
        <div
          className="fixed inset-x-0 bottom-16 lg:bottom-0 lg:left-64 z-50 bg-white border-t border-slate-200 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <AlertCircle className="text-warning-600 flex-shrink-0" size={20} />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{strings.settings.unsavedTitle}</p>
                <p className="hidden sm:block text-xs text-slate-500">{strings.settings.unsavedHint}</p>
              </div>
            </div>
            <button
              onClick={handleSaveSettings}
              disabled={isSaving}
              className="flex items-center gap-2 bg-lof-600 hover:bg-lof-700 text-white font-bold px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50 flex-shrink-0"
            >
              <Save size={18} />
              {isSaving ? strings.settings.saving : strings.settings.saveChanges}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;
