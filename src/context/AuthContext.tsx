import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { StaffRole } from '../types/database';

interface AuthContextValue {
  session: Session | null;
  role: StaffRole | null;
  loading: boolean;
  refreshRole: (userId?: string) => Promise<StaffRole | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  role: null,
  loading: false,
  refreshRole: async () => null,
  signOut: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<StaffRole | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(supabase));

  const fetchRoleForUser = useCallback(async (userId: string): Promise<StaffRole | null> => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('staff_roles')
      .select('role')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) {
      setRole(null);
      return null;
    }
    const r = data.role === 'admin' || data.role === 'shop' ? data.role : null;
    setRole(r);
    return r;
  }, []);

  const refreshRole = useCallback(
    async (userId?: string) => {
      const targetId = userId ?? session?.user?.id;
      if (!targetId) {
        setRole(null);
        return null;
      }
      return fetchRoleForUser(targetId);
    },
    [session?.user?.id, fetchRoleForUser],
  );

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user?.id) {
        await fetchRoleForUser(data.session.user.id);
      } else {
        setRole(null);
      }
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user?.id) {
        setLoading(true);
        void fetchRoleForUser(nextSession.user.id).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        setRole(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [fetchRoleForUser]);

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setRole(null);
  }, []);

  return (
    <AuthContext.Provider value={{ session, role, loading, refreshRole, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
