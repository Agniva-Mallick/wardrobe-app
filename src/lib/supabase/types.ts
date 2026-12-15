import type { Tables, TablesInsert, TablesUpdate } from './database.types';

/** Short names for row types used across features. */
export type Profile = Tables<'profiles'>;
export type ProfileUpdate = TablesUpdate<'profiles'>;

export type Item = Tables<'items'>;
export type ItemInsert = TablesInsert<'items'>;
export type ItemUpdate = TablesUpdate<'items'>;
