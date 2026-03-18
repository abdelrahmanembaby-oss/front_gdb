import React from "react";
import { Button, Card, CardBody, Divider } from "@heroui/react";
import { FaDesktop, FaMobileAlt, FaGlobe, FaClock, FaSignOutAlt } from "react-icons/fa";
import type { ActiveSession } from "./types";

interface SessionSelectionProps {
  sessions: ActiveSession[];
  onSelect: (sessionId: string) => void;
  onBack: () => void;
  isLoading: boolean;
}

export const SessionSelection: React.FC<SessionSelectionProps> = ({
  sessions,
  onSelect,
  onBack,
  isLoading,
}) => {
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString();
  };

  const getDeviceIcon = (ua?: string) => {
    if (!ua) return <FaDesktop />;
    const lower = ua.toLowerCase();
    if (lower.includes("mobile") || lower.includes("android") || lower.includes("iphone")) {
      return <FaMobileAlt className="text-blue-500" />;
    }
    return <FaDesktop className="text-slate-600" />;
  };

  const parseUA = (ua?: string) => {
    if (!ua) return "Unknown Device";
    if (ua.includes("Chrome")) return "Google Chrome";
    if (ua.includes("Firefox")) return "Mozilla Firefox";
    if (ua.includes("Safari") && !ua.includes("Chrome")) return "Apple Safari";
    if (ua.includes("Edge")) return "Microsoft Edge";
    return "Web Browser";
  };

  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="text-center space-y-1 mb-6">
        <h3 className="text-lg font-bold text-slate-900">Session Limit Reached</h3>
        <p className="text-xs text-slate-500">
          You have {sessions.length} active sessions. Logout from one device to continue with this login.
        </p>
      </div>

      <div className="space-y-3">
        {sessions.map((session) => (
          <Card 
            key={session.id} 
            isPressable 
            disableAnimation={isLoading}
            onPress={() => onSelect(session.id)}
            className="group border-none bg-slate-50 hover:bg-danger-50 transition-all shadow-none ring-1 ring-transparent hover:ring-danger-100"
          >
            <CardBody className="p-3">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center shadow-sm border border-slate-100 group-hover:border-danger-100">
                  {getDeviceIcon(session.details.user_agent)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-slate-800 truncate">
                      {session.details.device_name || "Unknown Device"}
                    </p>
                    <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full font-medium group-hover:bg-danger-100 group-hover:text-danger-700">Active</span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                    <div className="flex items-center gap-1 text-[10px] text-slate-500">
                      <FaGlobe size={10} />
                      <span>
                        {session.details.location?.city || "Unknown City"},{" "}
                        {session.details.location?.country || "Unknown"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-slate-500">
                      <FaClock size={10} />
                      <span>Last active: {formatDate(session.last_active_at)}</span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-1 opacity-40 group-hover:opacity-100 transition-opacity">
                   <FaSignOutAlt className="text-danger-500" />
                   <span className="text-[8px] text-danger-500 font-bold uppercase">Logout</span>
                </div>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>

      <Divider className="my-4" />

      <Button
        variant="light"
        fullWidth
        onPress={onBack}
        isDisabled={isLoading}
        className="text-slate-500 font-medium"
      >
        Back to Login
      </Button>
    </div>
  );
};
