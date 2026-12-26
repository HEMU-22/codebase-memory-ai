import React, { createContext, useContext, useState, useEffect } from 'react';
import { ProjectResponse, HealthResponse } from '../types/api';
import { apiClient } from '../services/api';
import { supabase } from '../lib/supabase';

interface AppContextType {
  activeScreen: string;
  setActiveScreen: (screen: string) => void;
  projects: ProjectResponse[];
  selectedProject: ProjectResponse | null;
  currentProject?: ProjectResponse | null;
  setSelectedProject: (proj: ProjectResponse | null) => void;
  isLoadingProjects: boolean;
  systemHealth: HealthResponse | null;
  refreshProjects: () => Promise<void>;
  user: { email: string; name: string } | null;
  setUser: (u: { email: string; name: string } | null) => void;
  logout: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUserState] = useState<{ email: string; name: string } | null>(() => {
    try {
      const saved = localStorage.getItem('codebase_memory_user');
      if (saved) return JSON.parse(saved);
    } catch { }
    return null;
  });

  const [activeScreen, setActiveScreen] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('codebase_memory_user');
      if (saved) return 'dashboard';
    } catch { }
    return 'auth';
  });

  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [selectedProject, setSelectedProject] = useState<ProjectResponse | null>(null);
  const [isLoadingProjects, setIsLoadingProjects] = useState<boolean>(false);
  const [systemHealth, setSystemHealth] = useState<HealthResponse | null>(null);

  const setUser = (u: { email: string; name: string } | null) => {
    setUserState(u);
    if (u) {
      localStorage.setItem('codebase_memory_user', JSON.stringify(u));
    } else {
      localStorage.removeItem('codebase_memory_user');
      localStorage.removeItem('codebase_memory_token');
    }
  };

  const logout = () => {
    if (supabase) {
      supabase.auth.signOut().catch(() => {});
    }
    setUser(null);
    setActiveScreen('auth');
  };

  const refreshProjects = async () => {
    setIsLoadingProjects(true);
    try {
      const res = await apiClient.listProjects();
      if (res.success && res.data) {
        setProjects(res.data);
        if (!selectedProject && res.data.length > 0) {
          // Prefer user-uploaded repositories over the seeded sample project
          const userRepo = res.data.find(
            (p) =>
              !p.name.toLowerCase().includes('core architecture') &&
              !p.name.toLowerCase().includes('sample')
          );
          setSelectedProject(userRepo || res.data[0]);
        } else if (selectedProject) {
          const updated = res.data.find((p) => p.id === selectedProject.id);
          if (updated) setSelectedProject(updated);
        }
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
    } finally {
      setIsLoadingProjects(false);
    }
  };

  const fetchHealth = async () => {
    try {
      const res = await apiClient.getHealth();
      if (res.success && res.data) {
        setSystemHealth(res.data);
      }
    } catch (err) {
      console.warn('Backend not responding to health check yet:', err);
    }
  };

  useEffect(() => {
    fetchHealth();
    refreshProjects();
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      const session = data.session;
      if (session?.access_token && session.user?.email) {
        localStorage.setItem('codebase_memory_token', session.access_token);
        setUser({
          email: session.user.email,
          name: session.user.email.split('@')[0],
        });
        setActiveScreen('dashboard');
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token && session.user?.email) {
        localStorage.setItem('codebase_memory_token', session.access_token);
        setUser({
          email: session.user.email,
          name: session.user.email.split('@')[0],
        });
      }
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  return (
    <AppContext.Provider
      value={{
        activeScreen,
        setActiveScreen,
        projects,
        selectedProject,
        currentProject: selectedProject,
        setSelectedProject,
        isLoadingProjects,
        systemHealth,
        refreshProjects,
        user,
        setUser,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
