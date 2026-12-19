import React from 'react';
import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-[#D99B26]/30 bg-[#141418]/95 px-3 py-2 text-xs font-medium text-[#F4F4F5] shadow-lg backdrop-blur-md"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#D99B26]" />
      <span>Offline mode — SD card playback ready</span>
    </div>
  );
};
