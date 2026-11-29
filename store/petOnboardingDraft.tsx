import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { draftFromProgress } from '@/services/onboardingProgress';

export type PetType = 'dog' | 'cat';

export interface PetOnboardingDraft {
  name: string;
  type: PetType | null;
  photoUri: string | null;
  /** MIME from the picker — used when uploading at finish (not on Continue). */
  photoMime: string | null;
  birthDate: string | null;
}

interface PetOnboardingDraftContextValue {
  draft: PetOnboardingDraft;
  setName: (name: string) => void;
  setType: (type: PetType) => void;
  setPhotoUri: (uri: string | null, mime?: string | null) => void;
  setBirthDate: (date: string | null) => void;
  resetDraft: () => void;
}

const emptyDraft: PetOnboardingDraft = {
  name: '',
  type: null,
  photoUri: null,
  photoMime: null,
  birthDate: null,
};

const PetOnboardingDraftContext = createContext<PetOnboardingDraftContextValue | null>(null);

export function PetOnboardingDraftProvider({ children }: { children: React.ReactNode }) {
  const { user, onboardingReady, onboardingResume } = useAuth();
  const [draft, setDraft] = useState<PetOnboardingDraft>(emptyDraft);
  const [appliedKey, setAppliedKey] = useState<string | null>(null);
  const resumeKey = onboardingReady && user?.uid ? user.uid : null;
  // Apply the server draft before child screens read it, including a logout wipe.
  if (resumeKey !== appliedKey) {
    setAppliedKey(resumeKey);
    setDraft(resumeKey ? draftFromProgress(onboardingResume) : emptyDraft);
  }

  const setName = useCallback((name: string) => {
    setDraft((prev) => ({ ...prev, name }));
  }, []);

  const setType = useCallback((type: PetType) => {
    setDraft((prev) => ({ ...prev, type }));
  }, []);

  const setPhotoUri = useCallback((photoUri: string | null, mime?: string | null) => {
    setDraft((prev) => ({
      ...prev,
      photoUri,
      photoMime: photoUri ? (mime ?? prev.photoMime) : null,
    }));
  }, []);

  const setBirthDate = useCallback((birthDate: string | null) => {
    setDraft((prev) => ({ ...prev, birthDate }));
  }, []);

  const resetDraft = useCallback(() => {
    setDraft(emptyDraft);
  }, []);

  const value = useMemo(
    () => ({ draft, setName, setType, setPhotoUri, setBirthDate, resetDraft }),
    [draft, setName, setType, setPhotoUri, setBirthDate, resetDraft],
  );

  return (
    <PetOnboardingDraftContext.Provider value={value}>{children}</PetOnboardingDraftContext.Provider>
  );
}

export function usePetOnboardingDraft() {
  const ctx = useContext(PetOnboardingDraftContext);
  if (!ctx) {
    throw new Error('usePetOnboardingDraft must be used within PetOnboardingDraftProvider');
  }
  return ctx;
}
