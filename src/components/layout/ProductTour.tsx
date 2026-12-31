import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, HelpCircle, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getProductTourSteps } from '../../lib/productTour';
import type { ScreenId } from '../../types';

const TOUR_STORAGE_PREFIX = 'tsms-product-tour-v1';

export const ProductTour: React.FC = () => {
  const {
    activeScreen,
    currentUser,
    isScreenAllowed,
    mustChangePortalPassword,
    navigateTo,
    t
  } = useApp();
  const [stepIndex, setStepIndex] = useState<number | null>(null);
  const startedUserId = useRef('');
  const returnScreen = useRef<ScreenId>('dashboard');
  const steps = currentUser
    ? getProductTourSteps(currentUser.role, screen => isScreenAllowed(screen, currentUser.role))
    : [];
  const step = stepIndex === null ? undefined : steps[stepIndex];
  const storageKey = currentUser ? `${TOUR_STORAGE_PREFIX}:${currentUser.id}` : '';

  const startTour = () => {
    if (!currentUser || steps.length === 0) return;
    returnScreen.current = activeScreen;
    setStepIndex(0);
  };

  const finishTour = () => {
    setStepIndex(null);
    if (storageKey) {
      try {
        window.localStorage.setItem(storageKey, 'complete');
      } catch {
        console.warn('TSMS could not save this user’s tour completion in browser storage.');
      }
    }
    if (currentUser && isScreenAllowed(returnScreen.current, currentUser.role)) {
      navigateTo(returnScreen.current);
    }
  };

  useEffect(() => {
    if (!currentUser) {
      startedUserId.current = '';
      setStepIndex(null);
      return;
    }
    if (activeScreen === 'login' || mustChangePortalPassword || startedUserId.current === currentUser.id) return;
    startedUserId.current = currentUser.id;

    let completed = false;
    try {
      completed = window.localStorage.getItem(`${TOUR_STORAGE_PREFIX}:${currentUser.id}`) === 'complete';
    } catch {
      console.warn('TSMS could not read this user’s tour completion from browser storage.');
    }
    if (!completed && steps.length > 0) {
      returnScreen.current = activeScreen;
      setStepIndex(0);
    }
  }, [activeScreen, currentUser, mustChangePortalPassword, steps.length]);

  useEffect(() => {
    if (step) navigateTo(step.screen);
  }, [stepIndex, currentUser?.role]);

  useEffect(() => {
    if (stepIndex === null) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finishTour();
      if (event.key === 'ArrowLeft') setStepIndex(current => current === null ? null : Math.max(0, current - 1));
      if (event.key === 'ArrowRight') {
        if (stepIndex >= steps.length - 1) finishTour();
        else setStepIndex(stepIndex + 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stepIndex, steps.length, storageKey, currentUser?.id]);

  if (!currentUser || activeScreen === 'login' || mustChangePortalPassword) return null;

  return (
    <>
      {stepIndex === null && (
        <button
          type="button"
          onClick={startTour}
          aria-label={t('Start the system tour', 'Anza mwongozo wa mfumo')}
          className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 shadow-lg transition hover:bg-slate-50"
        >
          <HelpCircle className="h-4 w-4 text-emerald-700" />
          {t('Take a tour', 'Pata mwongozo')}
        </button>
      )}
      {step && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-tour-title"
            aria-describedby="product-tour-description"
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700">
                  {t('Your TSMS tour', 'Mwongozo wako wa TSMS')}
                </p>
                <h2 id="product-tour-title" className="mt-2 text-xl font-black text-slate-900">
                  {t(step.title, step.titleSw)}
                </h2>
              </div>
              <button
                type="button"
                onClick={finishTour}
                aria-label={t('Skip tour', 'Ruka mwongozo')}
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p id="product-tour-description" className="mt-3 text-sm leading-6 text-slate-600">
              {t(step.description, step.descriptionSw)}
            </p>
            <div className="mt-6">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>{t(`Step ${stepIndex + 1} of ${steps.length}`, `Hatua ${stepIndex + 1} kati ya ${steps.length}`)}</span>
                <button type="button" onClick={finishTour} className="text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-slate-800">
                  {t('Skip tour', 'Ruka mwongozo')}
                </button>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${((stepIndex + 1) / steps.length) * 100}%` }}
                />
              </div>
            </div>
            <div className="mt-6 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStepIndex(index => index === null ? 0 : Math.max(0, index - 1))}
                disabled={stepIndex === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t('Back', 'Rudi')}
              </button>
              <button
                type="button"
                onClick={() => stepIndex >= steps.length - 1 ? finishTour() : setStepIndex(stepIndex + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-800"
              >
                {stepIndex >= steps.length - 1 ? t('Finish tour', 'Maliza mwongozo') : t('Next', 'Endelea')}
                {stepIndex < steps.length - 1 && <ArrowRight className="h-3.5 w-3.5" />}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
};
