import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw } from 'lucide-react';
import { APP_VERSION } from '../lib/appVersion';

const UPDATE_CHECK_MS = 15 * 60 * 1000;

async function fetchDeployedVersion() {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.version === 'string' ? data.version : null;
  } catch {
    return null;
  }
}

export default function PWAUpdatePrompt() {
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [remoteVersion, setRemoteVersion] = useState(null);

  const { updateServiceWorker } = useRegisterSW({
    onNeedRefresh() {
      setVisible(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const check = () => registration.update().catch(() => {});
      check();
      const timer = setInterval(check, UPDATE_CHECK_MS);
      const onVisible = () => {
        if (document.visibilityState === 'visible') check();
      };
      document.addEventListener('visibilitychange', onVisible);
      registration.addEventListener?.('updatefound', () => {});
      return () => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', onVisible);
      };
    },
  });

  useEffect(() => {
    let cancelled = false;

    const checkVersion = async () => {
      const deployed = await fetchDeployedVersion();
      if (cancelled || !deployed) return;
      if (deployed !== APP_VERSION) {
        setRemoteVersion(deployed);
        setVisible(true);
      }
    };

    checkVersion();
    const timer = setInterval(checkVersion, UPDATE_CHECK_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkVersion();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const handleUpdate = async () => {
    try {
      await updateServiceWorker(true);
    } catch {
      // Fall through to a hard reload so a stuck phone still gets the new files.
    }
    window.location.reload();
  };

  if (!visible || location.pathname === '/login') return null;

  return (
    <div className="fixed bottom-[76px] left-1/2 -translate-x-1/2 z-[80] w-full max-w-[480px] px-3 lg:bottom-4 lg:max-w-xl">
      <div className="bg-gray-900 text-white rounded-xl shadow-2xl px-4 py-3 border border-white/10">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
            <RefreshCw size={16} className="text-accent" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold leading-tight">New version available - Update now</p>
            <p className="text-xs text-white/70 leading-tight mt-0.5">
              {remoteVersion ? `You're on v${APP_VERSION}. Tap Update now to load v${remoteVersion}.` : `You're on v${APP_VERSION}. Tap Update now to reload the latest app.`}
            </p>
          </div>
        </div>
        <button
          onClick={handleUpdate}
          className="mt-3 w-full bg-primary text-white text-sm font-bold px-3 py-2.5 rounded-lg active:opacity-80"
        >
          Update now
        </button>
      </div>
    </div>
  );
}
