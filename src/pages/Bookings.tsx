import { useState, useEffect } from 'react';
import { DayPicker, type DateRange } from 'react-day-picker';
import * as XLSX from 'xlsx';
import { format, differenceInDays, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { useParams, useSearchParams } from 'react-router-dom';
import { es } from 'date-fns/locale';
import { useAuth } from '../context/AuthContext';
import {
  Calendar as CalendarIcon,
  X,
  Users,
  Baby,
  Minus,
  Plus,
  Loader2,
  Check,
  Ban,
  Trash2,
  Download,
  Hourglass,
  Share2,
  AlertTriangle
} from 'lucide-react';
import { toast } from 'sonner';
import { useSettings } from '../context/SettingsContext';
import { useLanguage } from '../context/LanguageContext';

// Imports locales (removed static import)
import {
  createBooking,
  getBookings,
  updateBookingStatus,
  deleteBooking,
  updateBooking,
  requestBookingChange,
  cancelBookingChange,
  resolveBookingChange,
  type Booking
} from '../services/bookingService';
import { checkPropertyAdmin } from '../services/propertyService';
import BookingDetailModal from '../components/BookingDetailModal';
import ConfirmationModal, { type ConfirmationType } from '../components/ui/ConfirmationModal';
import PricingRules from '../features/dashboard/PricingRules';
import { formatCLP } from '../lib/format';

/** Reservas que muestra "Estado del calendario" antes de pedir "Ver más". */
const LIST_PAGE_SIZE = 6;

const Bookings = () => {
  const { user } = useAuth();
  const { propertyId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { strings } = useLanguage();

  // --- ESTADOS ---
  const [range, setRange] = useState<DateRange | undefined>();
  const [counts, setCounts] = useState({ adults: 1, children: 0 });
  const [selectedOptionalIds, setSelectedOptionalIds] = useState<string[]>([]);

  // Estados de carga y datos
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [existingBookings, setExistingBookings] = useState<Booking[]>([]);
  const [isPropertyAdmin, setIsPropertyAdmin] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [listTab, setListTab] = useState<'upcoming' | 'past'>('upcoming');
  const [listLimit, setListLimit] = useState(LIST_PAGE_SIZE);

  // Nuevo: Estados para edición
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [changeReason, setChangeReason] = useState('');

  // Confirma modal state
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
    type: ConfirmationType;
    confirmLabel?: string;
  }>({
    isOpen: false,
    title: '',
    description: '',
    onConfirm: () => { },
    type: 'warning'
  });


  const { settings, loading: loadingSettings } = useSettings();

  useEffect(() => {
    const verifyAdmin = async () => {
      if (user && propertyId) {
        const isAdmin = await checkPropertyAdmin(propertyId, user.uid);
        setIsPropertyAdmin(isAdmin);
      }
    };
    verifyAdmin();
  }, [user, propertyId]);

  const loadData = async () => {
    if (!propertyId) return;

    setLoadingList(true);
    // Pasamos el ID al servicio
    const data = await getBookings(propertyId);
    setExistingBookings(data);
    setLoadingList(false);
  };

  useEffect(() => {
    loadData();
  }, [propertyId]);

  // Nuevo: Efecto para manejar edición o vista desde URL
  useEffect(() => {
    const editBookingId = searchParams.get('edit');
    const viewBookingId = searchParams.get('view');

    if (existingBookings.length > 0) {
      if (editBookingId) {
        const bookingToEdit = existingBookings.find(b => b.id === editBookingId);
        if (bookingToEdit) {
          handleEditInit(bookingToEdit);
          setSearchParams({}, { replace: true });
        }
      } else if (viewBookingId) {
        const bookingToView = existingBookings.find(b => b.id === viewBookingId);
        if (bookingToView) {
          setSelectedBooking(bookingToView);
        }
      }
    }
  }, [existingBookings, searchParams]);

  const handleShareBooking = (e: React.MouseEvent, booking: Booking) => {
    e.stopPropagation();
    const shareUrl = `${window.location.origin}/property/${propertyId}/bookings?view=${booking.id}`;
    const dateStr = format(booking.startDate, 'dd/MM/yyyy');
    const message = strings.bookings.shareMessage(booking.userName, dateStr);
    const fullMessage = `${message} ${shareUrl}`;

    if (navigator.share) {
      navigator.share({
        title: `Reserva ${booking.userName}`,
        text: message,
        url: shareUrl,
      }).catch(console.error);
    } else {
      const waUrl = `https://wa.me/?text=${encodeURIComponent(fullMessage)}`;
      window.open(waUrl, '_blank');
    }
  };

  // --- LÓGICA DEL CALENDARIO (BLOQUEOS) ---
  // Bloqueamos días pasados Y cualquier reserva (ya sea pendiente o confirmada)
  // Los días pasados SÍ se pueden elegir: es mejor registrar una estadía que ya ocurrió (con
  // advertencia y aprobación de un admin) que dejarla fuera del seguimiento.
  const disabledDays = [
    // CAMBIO IMPORTANTE: Filtramos para que las rechazadas NO bloqueen el calendario
    // Y también filtramos la que estamos editando para que no bloquee sus propios días
    ...existingBookings
      .filter(b => b.status !== 'rejected' && b.id !== editingBooking?.id)
      .map(b => ({ from: b.startDate, to: b.endDate })),
    // Un cambio solicitado reserva provisoriamente sus fechas nuevas para que nadie más las tome.
    ...existingBookings
      .filter(b => b.pendingChange && b.id !== editingBooking?.id)
      .map(b => ({ from: b.pendingChange!.startDate, to: b.pendingChange!.endDate }))
  ];

  // Modificadores para resaltar reservas en el calendario
  const modifiers = {
    confirmed: existingBookings
      .filter(b => b.status === 'confirmed')
      .map(b => ({ from: b.startDate, to: b.endDate })),
    pending: existingBookings
      .filter(b => b.status === 'pending')
      .map(b => ({ from: b.startDate, to: b.endDate }))
  };

  const modifiersStyles = {
    confirmed: { backgroundColor: '#dce8ef', color: '#254e66', fontWeight: '700' },
    pending: { backgroundColor: '#fef3c7', color: '#92400e', fontWeight: '700' }
  };

  const handleDayClick = (day: Date) => {
    const booking = existingBookings.find(b =>
      b.status !== 'rejected' &&
      isWithinInterval(day, {
        start: startOfDay(b.startDate),
        end: endOfDay(b.endDate)
      })
    );
    if (booking) {
      setSelectedBooking(booking);
    }
  };

  if (loadingSettings) {
    return <div className="flex justify-center p-10"><Loader2 className="animate-spin" /></div>;
  }

  // --- LÓGICA DE PRECIOS Y CONTADORES ---
  // Al corregir una estadía que YA empezó se usan las tarifas del día en que se reservó (si se
  // guardaron), no las de hoy: si no, un cambio de tarifas reprecia lo ya vivido.
  const snapshot = editingBooking?.rateSnapshot;
  const usingSnapshot = !!snapshot && !!editingBooking && editingBooking.startDate < new Date();
  const PRICE_ADULT = usingSnapshot ? snapshot!.adultPerDay : settings.prices.adultPerDay;
  const PRICE_CHILD = usingSnapshot ? snapshot!.childPerDay : settings.prices.childPerDay;
  const activeFixedCosts = usingSnapshot
    ? (settings.fixedCosts || [])
        .filter(c => snapshot!.fixedCosts.some(s => s.id === c.id))
        .map(c => {
          const s = snapshot!.fixedCosts.find(x => x.id === c.id)!;
          return { ...c, value: s.value, isOptional: s.isOptional };
        })
    : settings.fixedCosts || [];
  // Cambiar algo ya vivido exige explicar por qué (lo ve quien aprueba).
  const needsReason = editingBooking?.status === 'confirmed' && editingBooking.startDate < new Date();

  const totalDays = range?.from && range?.to ? differenceInDays(range.to, range.from) : 0;
  // Estadía que ya empezó/ocurrió. Si es una corrección de algo confirmado, ya pide motivo (needsReason).
  const isRetroactive = !!range?.from && startOfDay(range.from) < startOfDay(new Date());
  const showRetroWarning = isRetroactive && !needsReason;

  // Costo variable (días × personas)
  const variableCost = totalDays * (
    (counts.adults * PRICE_ADULT) +
    (counts.children * PRICE_CHILD)
  );

  // Costos fijos obligatorios
  const mandatoryFixedCost = activeFixedCosts
    .filter(cost => !cost.isOptional)
    .reduce((sum, cost) => sum + cost.value, 0);

  // Costos opcionales seleccionados
  const selectedOptionalCost = activeFixedCosts
    .filter(cost => selectedOptionalIds.includes(cost.id))
    .reduce((sum, cost) => sum + cost.value, 0);

  const totalCost = variableCost + mandatoryFixedCost + selectedOptionalCost;

  const updateCount = (type: 'adults' | 'children', delta: number) => {
    setCounts(prev => {
      const newValue = prev[type] + delta;
      if (newValue < 0) return prev;
      if (type === 'adults' && newValue < 1) return prev;
      return { ...prev, [type]: newValue };
    });
  };

  // --- ACCIÓN 1: SOLICITAR / ACTUALIZAR RESERVA ---
  const handleReservation = async () => {
    if (!range?.from || !range?.to || !propertyId) return;

    if (needsReason && changeReason.trim().length < 5) {
      toast.error(strings.bookings.change.reasonRequired);
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading(strings.bookings.processing);

    // Una reserva ya CONFIRMADA no se edita en el lugar: se pide el cambio y la original sigue
    // vigente (y cobrándose) hasta que un admin lo apruebe.
    const isChangeRequest = editingBooking?.status === 'confirmed';

    let result;
    if (editingBooking && isChangeRequest) {
      result = await requestBookingChange(
        editingBooking,
        range,
        counts.adults,
        counts.children,
        totalCost,
        selectedOptionalIds,
        { uid: user!.uid, name: user!.displayName || 'Usuario' },
        needsReason ? changeReason : undefined
      );
    } else if (editingBooking) {
      result = await updateBooking(
        editingBooking.id,
        range,
        counts.adults,
        counts.children,
        totalCost,
        selectedOptionalIds
      );
    } else {
      result = await createBooking(
        propertyId,
        range,
        counts.adults,
        counts.children,
        totalCost,
        { uid: user!.uid, name: user!.displayName || 'Usuario' },
        selectedOptionalIds,
        {
          adultPerDay: settings.prices.adultPerDay,
          childPerDay: settings.prices.childPerDay,
          fixedCosts: (settings.fixedCosts || []).map(c => ({ id: c.id, value: c.value, isOptional: !!c.isOptional })),
        }
      );
    }

    toast.dismiss(toastId);

    if (result.success) {
      toast.success(
        isChangeRequest ? strings.bookings.change.sent : editingBooking ? "Reserva actualizada" : strings.bookings.successTitle,
        {
          description: isChangeRequest
            ? strings.bookings.change.sentDesc
            : editingBooking ? "Tu solicitud de cambio está pendiente de aprobación." : strings.bookings.successMsg,
          duration: 5000,
        }
      );

      // Limpiamos formulario y recargamos la lista
      setRange(undefined);
      setCounts({ adults: 1, children: 0 });
      setSelectedOptionalIds([]);
      setEditingBooking(null);
      setChangeReason('');
      loadData();
    } else {
      toast.error("Error", {
        description: strings.bookings.errorMsg
      });
    }
    setIsSubmitting(false);
  };

  // Registrar una estadía pasada pide confirmación explícita antes de enviar.
  const requestReservation = () => {
    if (showRetroWarning) {
      const r = strings.bookings.retro;
      setConfirmModal({
        isOpen: true,
        title: r.confirmTitle,
        description: r.confirmDesc,
        type: 'warning',
        confirmLabel: r.confirmLabel,
        onConfirm: () => {
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
          handleReservation();
        }
      });
      return;
    }
    handleReservation();
  };

  const handleEditInit = (booking: Booking) => {
    setEditingBooking(booking);
    setChangeReason('');
    // Si ya hay una solicitud en revisión, se edita ESA propuesta (no los valores aprobados).
    const source = booking.pendingChange ?? booking;
    setRange({ from: source.startDate, to: source.endDate });
    setCounts({ adults: source.adults, children: source.children });
    setSelectedOptionalIds(source.selectedOptionalFees || []);
    // Scroll al formulario
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditConfirm = (booking: Booking) => {
    setConfirmModal({
      isOpen: true,
      title: '¿Editar reserva?',
      description: 'Serás llevado al formulario para modificar los detalles de la reserva.',
      type: 'question',
      confirmLabel: 'Editar',
      onConfirm: () => {
        handleEditInit(booking);
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  // --- ACCIÓN 2: ADMINISTRAR (APROBAR/RECHAZAR) ---
  const handleStatusChange = async (id: string, newStatus: 'confirmed' | 'rejected') => {
    const isApprove = newStatus === 'confirmed';

    setConfirmModal({
      isOpen: true,
      title: isApprove ? strings.bookings.btnApprove : strings.bookings.btnReject,
      description: isApprove
        ? '¿Estás seguro de que deseas aprobar esta reserva?'
        : '¿Estás seguro de que deseas rechazar esta reserva?',
      type: isApprove ? 'info' : 'warning',
      confirmLabel: isApprove ? 'Aprobar' : 'Rechazar',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        const toastId = toast.loading(strings.bookings.processing, { id: "status-update" });
        const res = await updateBookingStatus(id, newStatus);
        toast.dismiss(toastId);

        if (res.success) {
          if (newStatus === 'confirmed') {
            toast.success(strings.bookings.toastApproved, { description: strings.bookings.toastApprovedDesc });
          } else {
            toast.info(strings.bookings.toastRejected, { description: strings.bookings.toastRejectedDesc });
          }
          loadData();
        } else {
          toast.error(strings.bookings.toastError);
        }
      }
    });
  };

  // --- ACCIÓN 3: RESOLVER UNA SOLICITUD DE CAMBIO (admin) O RETIRARLA (dueño) ---
  const handleChangeDecision = (booking: Booking, approve: boolean) => {
    const c = strings.bookings.change;
    setConfirmModal({
      isOpen: true,
      title: approve ? c.approve : c.reject,
      description: approve ? c.approveDesc : c.rejectDesc,
      type: approve ? 'info' : 'warning',
      confirmLabel: approve ? strings.bookings.btnApprove : strings.bookings.btnReject,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        const res = await resolveBookingChange(booking.id, approve, user?.displayName || 'Admin');
        if (res.success) {
          toast.success(approve ? c.approved : c.rejected);
          loadData();
        } else {
          toast.error(c.error);
        }
      }
    });
  };

  const handleCancelChange = (booking: Booking) => {
    const c = strings.bookings.change;
    setConfirmModal({
      isOpen: true,
      title: c.cancelTitle,
      description: c.cancelDesc,
      type: 'warning',
      confirmLabel: c.cancel,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        const res = await cancelBookingChange(booking.id);
        if (res.success) {
          toast.success(c.cancelled);
          loadData();
        } else {
          toast.error(c.error);
        }
      }
    });
  };

  const handleDeleteBooking = (booking: Booking) => {
    setConfirmModal({
      isOpen: true,
      title: strings.bookings.deleteConfirmTitle,
      description: strings.bookings.deleteConfirmDesc,
      type: 'danger',
      confirmLabel: strings.common?.delete || 'Eliminar',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        const id = booking.id;
        const toastId = toast.loading(strings.bookings.processing);
        const res = await deleteBooking(id);
        toast.dismiss(toastId);

        if (res.success) {
          toast.success(strings.bookings.toastDeleted);
          loadData();
        } else {
          toast.error(strings.bookings.toastDeleteError);
        }
      }
    });
  };

  // --- ACCIÓN 3: EXPORTAR A EXCEL ---
  const handleExport = () => {
    if (!existingBookings.length) return;

    const data = existingBookings.map(b => {
      // Obtener nombres de servicios seleccionados y obligatorios
      const mandatoryServices = (settings.fixedCosts || [])
        .filter(c => !c.isOptional)
        .map(c => c.name);

      const selectedOptionalServices = (settings.fixedCosts || [])
        .filter(c => b.selectedOptionalFees?.includes(c.id))
        .map(c => c.name);

      const allServices = [...mandatoryServices, ...selectedOptionalServices].join(', ');

      return {
        [strings.bookings.details.requestedBy]: b.userName,
        [strings.bookings.checkIn]: format(b.startDate, 'dd/MM/yyyy'),
        [strings.bookings.checkOut]: format(b.endDate, 'dd/MM/yyyy'),
        [strings.bookings.details.status]: b.status,
        [strings.bookings.details.total]: b.totalCost,
        [strings.bookings.details.adults]: b.adults,
        [strings.bookings.details.children]: b.children,
        [strings.bookings.details.services]: allServices || strings.common?.none || 'Ninguno'
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Reservas");
    XLSX.writeFile(workbook, `Reservas_${propertyId}_${format(new Date(), 'yyyyMMdd')}.xlsx`);
  };

  return (
    <div className="px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">{strings.bookings.title}</h1>
        <p className="text-slate-600 mt-1">{strings.bookings.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

        {/* === COLUMNA IZQUIERDA: CALENDARIO Y LISTA === */}
        <div className="lg:col-span-2 space-y-6">

          {/* 1. Componente Calendario */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex justify-center h-fit">
            <style>{`.rdp-root { --rdp-accent-color: #2c5f7c; }`}</style>
            <DayPicker
              mode="range"
              selected={range}
              onSelect={setRange}
              onDayClick={handleDayClick}
              locale={es}
              min={1}
              disabled={disabledDays}
              modifiers={modifiers}
              modifiersStyles={modifiersStyles}
              showOutsideDays
              className="p-4"
            />
          </div>

          {/* 2. Lista de Reservas / Solicitudes */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-slate-800">{strings.bookings.calendarStatus}</h3>
              <div className="flex items-center gap-3">
                {isPropertyAdmin && existingBookings.length > 0 && (
                  <button
                    onClick={handleExport}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-success-50 text-success-700 hover:bg-success-100 rounded-lg text-xs font-bold transition-colors border border-success-200"
                    title={strings.bookings.btnExport}
                  >
                    <Download size={14} />
                    {strings.bookings.btnExport}
                  </button>
                )}
                {loadingList && <Loader2 className="animate-spin text-slate-400" size={16} />}
              </div>
            </div>

            {existingBookings.length === 0 ? (
              <p className="text-slate-500 text-sm">{strings.bookings.noBookings}</p>
            ) : (() => {
              const now = startOfDay(new Date());
              const upcoming = existingBookings
                .filter(b => endOfDay(b.endDate) >= now)
                .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
              const past = existingBookings
                .filter(b => endOfDay(b.endDate) < now)
                .sort((a, b) => b.startDate.getTime() - a.startDate.getTime());

              const renderBookingCard = (booking: Booking) => {
                const isPending = booking.status === 'pending';
                const isRejected = booking.status === 'rejected';

                let cardStyles = 'bg-slate-50 border-slate-100';
                let badgeStyles = 'bg-success-100 text-success-700';
                let statusText = strings.bookings.statusConfirmed;
                let avatarStyles = 'bg-lof-100 text-lof-700';

                if (isPending) {
                  cardStyles = 'bg-warning-50 border-warning-200';
                  badgeStyles = 'bg-warning-200 text-warning-800';
                  statusText = strings.bookings.statusPending;
                  avatarStyles = 'bg-warning-200 text-warning-800';
                } else if (isRejected) {
                  cardStyles = 'bg-danger-50/50 border-danger-100 opacity-75 grayscale-[0.5]';
                  badgeStyles = 'bg-danger-100 text-danger-600 line-through';
                  statusText = strings.bookings.statusRejected;
                  avatarStyles = 'bg-slate-200 text-slate-500';
                }

                return (
                  <div key={booking.id}>
                  <div
                    onClick={() => setSelectedBooking(booking)}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-lg border transition-colors cursor-pointer hover:shadow-sm ${cardStyles}`}
                  >
                    <div className="flex items-center gap-3 mb-3 sm:mb-0">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${avatarStyles}`}>
                        {booking.userName.charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className={`font-medium text-sm ${isRejected ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
                            {booking.userName}
                          </p>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${badgeStyles}`}>
                            {statusText}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 capitalize">
                          {format(booking.startDate, 'dd MMM', { locale: es })} - {format(booking.endDate, 'dd MMM', { locale: es })}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isPending && isPropertyAdmin && (
                        <div className="flex items-center gap-2 pl-2 border-t sm:border-t-0 sm:border-l border-warning-200 pt-2 sm:pt-0 sm:ml-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStatusChange(booking.id, 'confirmed');
                            }}
                            className="p-2 bg-success-100 text-success-700 hover:bg-success-200 rounded-lg transition-colors"
                            title={strings.bookings.btnApprove}
                          >
                            <Check size={18} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStatusChange(booking.id, 'rejected');
                            }}
                            className="p-2 bg-danger-100 text-danger-700 hover:bg-danger-200 rounded-lg transition-colors"
                            title={strings.bookings.btnReject}
                          >
                            <Ban size={18} />
                          </button>
                        </div>
                      )}

                      {!isPending && isPropertyAdmin && (
                        <div className="flex items-center gap-2 pl-2 border-t sm:border-t-0 sm:border-l border-slate-200 pt-2 sm:pt-0 sm:ml-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteBooking(booking);
                            }}
                            className="p-2 text-slate-400 hover:text-danger-500 hover:bg-danger-50 rounded-lg transition-colors"
                            title={strings.bookings.btnDelete}
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      )}

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleShareBooking(e, booking);
                        }}
                        className="p-2 text-lof-600 hover:bg-lof-50 rounded-lg transition-colors"
                        title={strings.bookings.btnShare}
                      >
                        <Share2 size={18} />
                      </button>

                      {isRejected && (
                        <div className="hidden sm:block text-danger-300 pr-2">
                          <Ban size={20} />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Cambio en revisión: la reserva de arriba sigue vigente y cobrándose igual */}
                  {booking.pendingChange && (() => {
                    const c = strings.bookings.change;
                    const pc = booking.pendingChange;
                    const mine = booking.userId === user?.uid;
                    const dates = `${format(pc.startDate, 'dd MMM', { locale: es })} - ${format(pc.endDate, 'dd MMM', { locale: es })}`;
                    return (
                      <div className="mt-2 sm:ml-12 rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm">
                        <p className="flex items-center gap-2 font-semibold text-warning-800 capitalize">
                          <Hourglass size={14} /> {c.badge}
                        </p>
                        <p className="text-slate-700 mt-1 capitalize">
                          {c.proposed(dates)} · {pc.adults} {strings.bookings.adultsLabel}, {pc.children} {strings.bookings.childrenLabel}
                        </p>
                        {(isPropertyAdmin || mine) && (
                          <p className="text-xs text-slate-500 mt-0.5">{c.adminNote(formatCLP(booking.totalCost), formatCLP(pc.totalCost))}</p>
                        )}
                        {pc.reason && (isPropertyAdmin || mine) && (
                          <p className="text-xs text-slate-600 mt-1">{c.reasonShown(pc.reason)}</p>
                        )}
                        {mine && <p className="text-xs text-slate-500 mt-0.5">{c.keepsOriginal}</p>}
                        <div className="flex flex-wrap gap-2 mt-3">
                          {isPropertyAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleChangeDecision(booking, true)}
                                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-success-100 text-success-700 hover:bg-success-200 text-xs font-bold transition-colors"
                              >
                                <Check size={14} /> {c.approve}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleChangeDecision(booking, false)}
                                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-danger-100 text-danger-700 hover:bg-danger-200 text-xs font-bold transition-colors"
                              >
                                <Ban size={14} /> {c.reject}
                              </button>
                            </>
                          )}
                          {mine && (
                            <button
                              type="button"
                              onClick={() => handleCancelChange(booking)}
                              className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold transition-colors"
                            >
                              {c.cancel}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                  </div>
                );
              };

              const list = listTab === 'upcoming' ? upcoming : past;
              const visible = list.slice(0, listLimit);
              const tabs = [
                { id: 'upcoming' as const, label: strings.bookings.upcoming, count: upcoming.length },
                { id: 'past' as const, label: strings.bookings.past, count: past.length },
              ];

              return (
                <div className="space-y-4">
                  <div role="tablist" className="flex gap-1 p-1 bg-slate-100 rounded-xl w-fit max-w-full">
                    {tabs.map(t => (
                      <button
                        key={t.id}
                        role="tab"
                        aria-selected={listTab === t.id}
                        onClick={() => { setListTab(t.id); setListLimit(LIST_PAGE_SIZE); }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${listTab === t.id ? 'bg-white text-lof-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                        {t.label} <span className="tabular-nums opacity-60">({t.count})</span>
                      </button>
                    ))}
                  </div>

                  {list.length === 0 ? (
                    <p className="text-slate-500 text-sm px-1">
                      {listTab === 'upcoming' ? strings.bookings.noUpcoming : strings.bookings.noPast}
                    </p>
                  ) : (
                    <div className="space-y-3">{visible.map(renderBookingCard)}</div>
                  )}

                  {list.length > LIST_PAGE_SIZE && (
                    <div className="flex items-center justify-center gap-4">
                      {list.length > listLimit && (
                        <button
                          type="button"
                          onClick={() => setListLimit(l => l + LIST_PAGE_SIZE)}
                          className="text-sm font-semibold text-lof-600 hover:text-lof-700"
                        >
                          {strings.bookings.showMore(Math.min(LIST_PAGE_SIZE, list.length - listLimit))}
                        </button>
                      )}
                      {listLimit > LIST_PAGE_SIZE && (
                        <button
                          type="button"
                          onClick={() => setListLimit(LIST_PAGE_SIZE)}
                          className="text-sm font-semibold text-slate-500 hover:text-slate-700"
                        >
                          {strings.bookings.showLess}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* === COLUMNA DERECHA: FORMULARIO + TARIFAS === */}
        <div className="space-y-6 h-fit">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 h-fit">
            <h3 className="font-bold text-slate-800 mb-6 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarIcon size={20} className="text-lof-600" />
                {editingBooking ? 'Editar Reserva' : strings.bookings.summaryTitle}
              </div>
              {editingBooking && (
                <span className="text-[10px] bg-warning-100 text-warning-700 px-2 py-0.5 rounded-full uppercase font-bold tracking-widest animate-pulse">
                  Modo Edición
                </span>
              )}
            </h3>

            <div className="space-y-6">

              {/* Fechas Seleccionadas */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <span className="block text-xs text-slate-500 mb-1">{strings.bookings.checkIn}</span>
                  <span className="block font-medium text-slate-900">
                    {range?.from ? format(range.from, 'dd/MM/yyyy') : '-'}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <span className="block text-xs text-slate-500 mb-1">{strings.bookings.checkOut}</span>
                  <span className="block font-medium text-slate-900">
                    {range?.to ? format(range.to, 'dd/MM/yyyy') : '-'}
                  </span>
                </div>
              </div>

              <hr className="border-slate-100" />

              {/* Contadores */}
              <div className="space-y-4">
                {/* Adultos */}
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className="bg-lof-100 p-2 rounded-full text-lof-600">
                      <Users size={18} />
                    </div>
                    <div>
                      <p className="font-medium text-slate-900">{strings.bookings.adultsLabel}</p>
                      <p className="text-xs text-slate-500">${PRICE_ADULT.toLocaleString('es-CL')} / día</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 bg-slate-50 rounded-lg p-1 border border-slate-200">
                    <button onClick={() => updateCount('adults', -1)} className="w-8 h-8 flex items-center justify-center bg-white rounded shadow-sm hover:bg-slate-50 text-slate-600">
                      <Minus size={14} />
                    </button>
                    <span className="font-bold w-4 text-center">{counts.adults}</span>
                    <button onClick={() => updateCount('adults', 1)} className="w-8 h-8 flex items-center justify-center bg-white rounded shadow-sm hover:bg-slate-50 text-slate-600">
                      <Plus size={14} />
                    </button>
                  </div>
                </div>

                {/* Niños */}
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className="bg-lof-100 p-2 rounded-full text-lof-700">
                      <Baby size={18} />
                    </div>
                    <div>
                      <p className="font-medium text-slate-900">
                        {strings.bookings.childrenLabel} ({'>'} {settings.limits.childMaxAge})
                      </p>
                      <p className="text-xs text-success-600 font-medium">
                        {PRICE_CHILD === 0 ? strings.bookings.freeLabel : `$${PRICE_CHILD} / día`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 bg-slate-50 rounded-lg p-1 border border-slate-200">
                    <button onClick={() => updateCount('children', -1)} className="w-8 h-8 flex items-center justify-center bg-white rounded shadow-sm hover:bg-slate-50 text-slate-600">
                      <Minus size={14} />
                    </button>
                    <span className="font-bold w-4 text-center">{counts.children}</span>
                    <button onClick={() => updateCount('children', 1)} className="w-8 h-8 flex items-center justify-center bg-white rounded shadow-sm hover:bg-slate-50 text-slate-600">
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              </div>

              <hr className="border-slate-100" />

              {/* Total Precio */}
              {totalDays > 0 ? (
                <div className="bg-lof-50 p-4 rounded-xl border border-lof-100">
                  {/* Desglose de costos */}
                  <div className="space-y-2 mb-3">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-600">{strings.bookings.variableCost} ({totalDays} {strings.bookings.totalDays})</span>
                      <span className="font-medium text-slate-800">${variableCost.toLocaleString('es-CL')}</span>
                    </div>

                    {/* Costos Obligatorios */}
                    {activeFixedCosts.filter(c => !c.isOptional).map((cost) => (
                      <div key={cost.id} className="flex justify-between items-center text-sm">
                        <span className="text-slate-600">{cost.name}</span>
                        <span className="font-medium text-slate-800">${cost.value.toLocaleString('es-CL')}</span>
                      </div>
                    ))}

                    {/* Costos Opcionales (Seleccionables) */}
                    {activeFixedCosts.filter(c => c.isOptional).length > 0 && (
                      <div className="pt-2 space-y-2">
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Servicios Opcionales</p>
                        {activeFixedCosts.filter(c => c.isOptional).map((cost) => (
                          <label key={cost.id} className="flex items-center justify-between p-2 rounded-lg border border-slate-100 hover:bg-white cursor-pointer transition-all">
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={selectedOptionalIds.includes(cost.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedOptionalIds([...selectedOptionalIds, cost.id]);
                                  } else {
                                    setSelectedOptionalIds(selectedOptionalIds.filter(id => id !== cost.id));
                                  }
                                }}
                                className="w-4 h-4 text-lof-600 rounded border-slate-300 focus:ring-lof-500"
                              />
                              <span className="text-sm text-slate-700">{cost.name}</span>
                            </div>
                            <span className="text-sm font-bold text-slate-900">${cost.value.toLocaleString('es-CL')}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>

                  <hr className="border-lof-200 mb-3" />

                  {/* Total */}
                  <div className="flex justify-between items-center text-lg">
                    <span className="text-lof-900 font-bold">{strings.bookings.estTotal}</span>
                    <span className="font-bold text-lof-600 text-2xl">
                      ${totalCost.toLocaleString('es-CL')}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-400 text-center italic">
                  {strings.bookings.helperText}
                </p>
              )}

              {usingSnapshot && range?.to && (
                <p className="text-xs text-slate-500 -mt-2">{strings.bookings.change.ratesNote}</p>
              )}

              {needsReason && range?.to && (
                <div>
                  <label htmlFor="change-reason" className="block text-sm font-semibold text-slate-800 mb-1.5">
                    {strings.bookings.change.reasonLabel}
                  </label>
                  <textarea
                    id="change-reason"
                    value={changeReason}
                    onChange={e => setChangeReason(e.target.value)}
                    maxLength={300}
                    rows={3}
                    placeholder={strings.bookings.change.reasonHint}
                    className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-lof-500"
                  />
                </div>
              )}

              {/* Advertencia: estadía que ya ocurrió */}
              {showRetroWarning && (
                <div role="alert" className="flex gap-3 rounded-xl border border-warning-200 bg-warning-50 p-3 text-sm">
                  <AlertTriangle size={18} className="shrink-0 text-warning-600 mt-0.5" />
                  <div>
                    <p className="font-semibold text-warning-800">{strings.bookings.retro.title}</p>
                    <p className="text-warning-700 mt-0.5">{strings.bookings.retro.desc}</p>
                  </div>
                </div>
              )}

              {/* Botón Principal */}
              <div className="space-y-3 pt-2">
                <button
                  onClick={requestReservation}
                  disabled={!range?.to || isSubmitting}
                  className="w-full flex items-center justify-center gap-2 bg-lof-600 disabled:bg-slate-300 disabled:cursor-not-allowed hover:bg-lof-700 text-white py-3.5 px-4 rounded-xl font-bold transition-all shadow-lg shadow-lof-500/20 disabled:shadow-none"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="animate-spin" size={20} />
                      {strings.bookings.processing}
                    </>
                  ) : (
                    editingBooking ? 'Actualizar Reserva' : strings.bookings.btnReserve
                  )}
                </button>

                {editingBooking && !isSubmitting && (
                  <button
                    onClick={() => {
                      setEditingBooking(null);
                      setChangeReason('');
                      setRange(undefined);
                      setCounts({ adults: 1, children: 0 });
                      setSelectedOptionalIds([]);
                    }}
                    className="w-full flex items-center justify-center gap-2 text-slate-500 hover:text-slate-700 text-sm py-2 transition-colors font-medium"
                  >
                    <X size={14} /> Cancelar edición
                  </button>
                )}

                {range?.to && !isSubmitting && !editingBooking && (
                  <button
                    onClick={() => setRange(undefined)}
                    className="w-full flex items-center justify-center gap-2 text-slate-400 hover:text-danger-500 text-xs py-2 transition-colors"
                  >
                    <X size={14} /> {strings.bookings.cleanSelection}
                  </button>
                )}
              </div>

            </div>
          </div>

          {/* Tarifas vigentes, a mano justo cuando se decide la reserva. */}
          <div>
            <PricingRules />
          </div>
        </div>
      </div>

      {selectedBooking && (
        <BookingDetailModal
          booking={selectedBooking}
          onClose={() => setSelectedBooking(null)}
          onEdit={handleEditConfirm}
        />
      )}

      <ConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        description={confirmModal.description}
        type={confirmModal.type}
        confirmLabel={confirmModal.confirmLabel}
        onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmModal.onConfirm}
      />

    </div>
  );
};

export default Bookings;