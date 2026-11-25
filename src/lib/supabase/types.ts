import type { Tables, TablesUpdate } from './database.types';

/** Short names for row types used across features. */
export type Profile = Tables<'profiles'>;
export type ProfileUpdate = TablesUpdate<'profiles'>;
