import { addToast } from "@heroui/react";
import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Leftbar from "./Leftbar/Leftbar";
import MainPanel from "./MainPanel/MainPanel";
import { useFileAutoRefresh } from "@/hooks/useFileAutoRefresh";
import { useGisTaskNotifications } from "@/hooks/useGisTaskNotifications";
import { SessionProvider } from "./context/SessionProvider";
import api from "@/axios/Axios";

interface SessionExistsResponse {
  session_id: string;
  exists: boolean;
  owned: boolean;
}

export default function Session() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  // 🔹 Global file auto-refresh from background tasks
  useFileAutoRefresh(sessionId);
  // 🔹 Global GIS task completion notifications
  useGisTaskNotifications();

  useEffect(() => {
    const checkSession = async () => {
      if (!sessionId) {
        return;
      }

      try {
        const response = await api.get<SessionExistsResponse>(
          `/session/${sessionId}/exists`
        );

        if (!response.data.exists || !response.data.owned) {
          addToast({
            description: "Unable to load session",
            color: "danger",
          });
          navigate("/", { replace: true });
          return;
        }

      } catch (error: any) {
        console.error("Failed to check session existence:", error);
        addToast({
          description: "Unable to load session",
          color: "danger",
        });
        navigate("/", { replace: true });
      }
    };

    checkSession();
  }, [sessionId, navigate]);

  return (
    <SessionProvider>
      <main className="flex h-screen w-screen overflow-hidden relative">
        <Leftbar />
        <MainPanel />
      </main>
    </SessionProvider>
  );
}
