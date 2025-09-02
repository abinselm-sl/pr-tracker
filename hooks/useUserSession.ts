import { useState, useEffect, useCallback, useMemo } from 'react';
import { UserSession } from '../types';

const USER_NAME_KEY = 'logistics-app-user-name';
const SESSIONS_KEY = 'logistics-app-active-sessions';
const HEARTBEAT_INTERVAL = 5000; // 5 seconds
const SESSION_TIMEOUT = 15000; // 15 seconds

const ALLOWED_USERS = ['Shahid', 'Pilot', 'Master', 'Engineer', 'abinselm'];

// Helper to safely interact with localStorage
const safeLocalStorage = {
  getItem: (key: string): string | null => {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      console.error('Failed to read from localStorage', e);
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {
      console.error('Failed to write to localStorage', e);
    }
  },
  removeItem: (key: string) => {
    try {
        window.localStorage.removeItem(key);
    } catch (e) {
        console.error('Failed to remove from localStorage', e);
    }
  }
};

type SessionMap = { [sessionId: string]: UserSession };

export function useUserSession(): [UserSession | null, UserSession[], (name: string) => boolean] {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [activeSessions, setActiveSessions] = useState<SessionMap>({});

  const sessionId = useMemo(() => currentUser?.sessionId, [currentUser]);

  const updateSessions = useCallback((updater: (currentSessions: SessionMap) => SessionMap) => {
    try {
      const rawData = safeLocalStorage.getItem(SESSIONS_KEY) || '{}';
      const currentSessions = JSON.parse(rawData);
      const newSessions = updater(currentSessions);
      const newRawData = JSON.stringify(newSessions);
      safeLocalStorage.setItem(SESSIONS_KEY, newRawData);
      // Manually dispatch a storage event for the current tab to react to its own changes
      window.dispatchEvent(new StorageEvent('storage', {
          key: SESSIONS_KEY,
          newValue: newRawData
      }));
    } catch (e) {
      console.error('Failed to update sessions in localStorage', e);
    }
  }, []);

  const login = useCallback((name: string): boolean => {
    if (!ALLOWED_USERS.includes(name)) {
        safeLocalStorage.removeItem(USER_NAME_KEY);
        return false;
    }

    safeLocalStorage.setItem(USER_NAME_KEY, name);
    const newSessionId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const user: UserSession = {
      sessionId: newSessionId,
      userName: name,
      lastSeen: Date.now(),
    };
    setCurrentUser(user);
    return true;
  }, []);

  // Effect for initialization
  useEffect(() => {
    const storedName = safeLocalStorage.getItem(USER_NAME_KEY);
    if (storedName) {
      const loggedIn = login(storedName);
      if (!loggedIn) {
        setCurrentUser(null);
      }
    }
  }, [login]);

  // Effect for heartbeat and cleanup
  useEffect(() => {
    if (!sessionId || !currentUser) return;

    const intervalId = setInterval(() => {
      const now = Date.now();
      updateSessions(currentSessions => {
        const newSessions = { ...currentSessions };

        // Heartbeat for current user
        newSessions[sessionId] = { ...currentUser, lastSeen: now };
        
        // Cleanup stale sessions
        Object.keys(newSessions).forEach(key => {
          if (now - newSessions[key].lastSeen > SESSION_TIMEOUT) {
            delete newSessions[key];
          }
        });
        
        return newSessions;
      });
    }, HEARTBEAT_INTERVAL);

    return () => clearInterval(intervalId);
  }, [sessionId, currentUser, updateSessions]);

  // Effect for handling graceful exit
  useEffect(() => {
    if (!sessionId) return;
    
    const handleBeforeUnload = () => {
      updateSessions(currentSessions => {
        const newSessions = { ...currentSessions };
        delete newSessions[sessionId];
        return newSessions;
      });
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [sessionId, updateSessions]);

  // Effect for storage event listener (syncing across tabs)
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === SESSIONS_KEY) {
        try {
          const newSessions = event.newValue ? JSON.parse(event.newValue) : {};
          setActiveSessions(newSessions);
        } catch (e) {
          console.error('Failed to parse sessions from storage event', e);
          setActiveSessions({});
        }
      }
    };
    // Initialize from storage
    handleStorageChange({ key: SESSIONS_KEY, newValue: safeLocalStorage.getItem(SESSIONS_KEY) } as StorageEvent);
    
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const sessionsArray = useMemo(() => Object.values(activeSessions), [activeSessions]);

  return [currentUser, sessionsArray, login];
}