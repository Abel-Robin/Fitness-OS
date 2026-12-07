import { setPersistListener } from '../store';
import { supabaseCloud } from './supabase';

export const cloud = supabaseCloud;

// Every local write schedules a debounced cloud mirror. No-op without credentials.
setPersistListener(() => cloud.markDirty());

export type { CloudStatus, Snapshot } from './types';
