import {
  collection,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';

export type ContactCategory =
  | 'laundry'
  | 'food'
  | 'plumber'
  | 'electrician'
  | 'garden'
  | 'doctor'
  | 'emergency'
  | 'other';

export interface PropertyContact {
  id: string;
  propertyId: string;
  name: string;
  category: ContactCategory;
  phone: string;
  notes?: string;
}

export type ContactInput = Omit<PropertyContact, 'id' | 'propertyId'>;

const COLLECTION = 'propertyContacts';

/** Contactos de una propiedad. Se ordena en el cliente para no exigir un índice compuesto. */
export const getContacts = async (propertyId: string): Promise<PropertyContact[]> => {
  try {
    const snapshot = await getDocs(query(collection(db, COLLECTION), where('propertyId', '==', propertyId)));
    return snapshot.docs
      .map(d => ({ id: d.id, ...d.data() }) as PropertyContact)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  } catch (error) {
    console.error('Error al obtener contactos:', error);
    return [];
  }
};

export const createContact = async (propertyId: string, input: ContactInput) => {
  try {
    await addDoc(collection(db, COLLECTION), {
      ...input,
      propertyId,
      createdAt: Timestamp.now(),
    });
    return { success: true };
  } catch (error) {
    console.error('Error al crear contacto:', error);
    return { success: false, error };
  }
};

export const updateContact = async (contactId: string, input: ContactInput) => {
  try {
    await updateDoc(doc(db, COLLECTION, contactId), { ...input, updatedAt: Timestamp.now() });
    return { success: true };
  } catch (error) {
    console.error('Error al actualizar contacto:', error);
    return { success: false, error };
  }
};

export const deleteContact = async (contactId: string) => {
  try {
    await deleteDoc(doc(db, COLLECTION, contactId));
    return { success: true };
  } catch (error) {
    console.error('Error al eliminar contacto:', error);
    return { success: false, error };
  }
};
