export interface SupabaseRuntimeOverride {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

let supabaseOverride: SupabaseRuntimeOverride | null = null;

export function getSupabaseRuntimeOverride(): SupabaseRuntimeOverride | null {
  return supabaseOverride;
}

export function isSupabaseRuntimeOverrideActive(): boolean {
  return supabaseOverride !== null;
}

export function applySupabaseRuntimeOverride(next: SupabaseRuntimeOverride): void {
  supabaseOverride = {
    url: next.url,
    anonKey: next.anonKey,
    serviceRoleKey: next.serviceRoleKey,
  };
}

export function clearSupabaseRuntimeOverride(): void {
  supabaseOverride = null;
}
