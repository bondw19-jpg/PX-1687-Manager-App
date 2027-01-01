import React from 'react';
import { useNavigate } from 'react-router-dom';
import BottomNav from './BottomNav';
import DesktopSidebar from './DesktopSidebar';
import NoteUploadProgress from './NoteUploadProgress';
import { useAppStore } from '../store/appStore';
import { isDemoSession, isDemoUser } from '../lib/demoMode';

export default function Layout({ children }) {
  const navigate = useNavigate();
  const user = useAppStore(s => s.user);
  const exitDemoMode = useAppStore(s => s.exitDemoMode);
  const demo = isDemoSession() || isDemoUser(user);

  const handleExitDemo = async () => {
    await exitDemoMode();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar — visible lg+ via CSS (#desktop-sidebar display:flex) */}
      <DesktopSidebar />

      {/* Main content */}
      {/* Mobile: padded top (header) + bottom (nav) | Desktop: padded left (sidebar) */}
      <main className="layout-main pt-[72px] pb-[72px] min-h-screen lg:pt-0 lg:pb-0 lg:ml-[260px]">
        {demo && (
          <div className="bg-amber-400 text-amber-950 px-3 py-2 flex items-center justify-between gap-3">
            <p className="text-xs font-bold tracking-wide">DEMO - sample data only</p>
            <button
              onClick={handleExitDemo}
              className="text-xs font-bold bg-amber-950 text-amber-50 px-3 py-1.5 rounded-lg"
            >
              Exit demo
            </button>
          </div>
        )}
        {children}
      </main>

      {/* Bottom nav — hidden on desktop via CSS (.bottom-nav display:none) */}
      <div className="bottom-nav">
        <BottomNav />
      </div>

      {/* Attachment upload progress bar — floats above bottom nav */}
      <NoteUploadProgress />
    </div>
  );
}
