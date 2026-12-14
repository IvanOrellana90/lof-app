import {
  WashingMachine, UtensilsCrossed, Wrench, Zap, Flower2, Stethoscope, Siren, BookUser,
  type LucideIcon,
} from 'lucide-react';
import type { ContactCategory } from '../../services/contactsService';

/** Orden en que se muestran los grupos: lo urgente primero. */
export const CATEGORY_ORDER: ContactCategory[] = [
  'emergency', 'doctor', 'plumber', 'electrician', 'laundry', 'food', 'garden', 'other',
];

export const CATEGORY_ICONS: Record<ContactCategory, LucideIcon> = {
  emergency: Siren,
  doctor: Stethoscope,
  plumber: Wrench,
  electrician: Zap,
  laundry: WashingMachine,
  food: UtensilsCrossed,
  garden: Flower2,
  other: BookUser,
};

const digitsOf = (phone: string) => phone.replace(/\D/g, '');

/** Un teléfono es válido si tiene al menos 8 dígitos (permite +, espacios y guiones). */
export const isValidPhone = (phone: string) => digitsOf(phone).length >= 8;

/** Valor para `tel:`: conserva el "+" inicial si lo hay. */
export const telHref = (phone: string) => `tel:${phone.trim().startsWith('+') ? '+' : ''}${digitsOf(phone)}`;

/**
 * Enlace de WhatsApp. Si es un celular chileno sin código de país (9 dígitos que empiezan con 9)
 * se le antepone 56; el resto se usa tal cual lo escribió la persona.
 */
export const whatsappHref = (phone: string) => {
  let digits = digitsOf(phone).replace(/^0+/, '');
  if (digits.length === 9 && digits.startsWith('9')) digits = `56${digits}`;
  return `https://wa.me/${digits}`;
};
