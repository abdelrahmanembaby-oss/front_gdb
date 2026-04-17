import { addToast } from "@heroui/react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Leftbar from "./Leftbar/Leftbar";
import MainPanel from "./MainPanel/MainPanel";
import { useFileAutoRefresh } from "@/hooks/useFileAutoRefresh";
import { SessionProvider } from "./context/SessionProvider";
import api from "@/axios/Axios";
import OnboardingVideoModal from "@/components/OnboardingVideoModal";

interface SessionExistsResponse {
  session_id: string;
  exists: boolean;
  owned: boolean;
}

export default function Session() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  useFileAutoRefresh(sessionId);

  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);

  useEffect(() => {
    // Check if we should show onboarding
    const justSignedUp = sessionStorage.getItem("griidai_just_signed_up") === "true";
    const alreadyWatched = localStorage.getItem("griidai_onboarding_watched") === "true";

    // Show if they just signed up OR if they haven't watched it yet and are on the main page
    if (!alreadyWatched) {
      // Small delay to ensure everything is rendered
      const timer = setTimeout(() => {
        setIsOnboardingOpen(true);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleCloseOnboarding = () => {
    setIsOnboardingOpen(false);
    localStorage.setItem("griidai_onboarding_watched", "true");
    sessionStorage.removeItem("griidai_just_signed_up");
  };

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
      
      <OnboardingVideoModal 
        isOpen={isOnboardingOpen} 
        onClose={handleCloseOnboarding} 
      />
    </SessionProvider>
  );
}
