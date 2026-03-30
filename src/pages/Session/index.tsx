import api from "@/axios/Axios";
import { addToast } from "@heroui/react";
import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import type { LLMModel } from "../../types/api.types";
import {
  setAvailableModels,
  setModelsError,
  setModelsStatus,
} from "../../redux/slices/sessionSlice";
import Leftbar from "./Leftbar/Leftbar";
import MainPanel from "./MainPanel/MainPanel";
import { useFileAutoRefresh } from "@/hooks/useFileAutoRefresh";
import { SessionProvider } from "./context/SessionProvider";

interface SessionExistsResponse {
  session_id: string;
  exists: boolean;
  owned: boolean;
}

export default function Session() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  // 🔹 Global file auto-refresh from background tasks
  useFileAutoRefresh(sessionId);

  useEffect(() => {
    const checkSession = async () => {
      if (!sessionId) {
        return;
      }

      try {
        const response = await api.get<SessionExistsResponse>(
          `/session/${sessionId}/exists`
        );

        if (!response.data.exists) {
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

  useEffect(() => {
    const loadModels = async () => {
      try {
        dispatch(setModelsStatus("loading"));
        dispatch(setModelsError(null));
        const response = await api.get<LLMModel[]>("/dev/llm-models");
        const models = response.data || [];
        dispatch(setAvailableModels(models));
        dispatch(setModelsStatus("ready"));
        if (sessionId) {
          const saved = localStorage.getItem(`llm_model_${sessionId}`);
          const exists = models.some((model) => model.value === saved);
          if (!saved || !exists) {
            const defaultModel = models.find((m) => m.isDefault) ?? models[0];
            localStorage.setItem(`llm_model_${sessionId}`, defaultModel.value);
          }
        }
      } catch (error) {
        console.error("Failed to load LLM models:", error);
        dispatch(setAvailableModels([]));
        dispatch(setModelsStatus("error"));
        dispatch(setModelsError("Unable to load models right now."));
      }
    };

    loadModels();
  }, [dispatch, sessionId]);


  return (
    <SessionProvider>
      <main className="flex h-screen w-screen overflow-hidden relative">
        <Leftbar />
        <MainPanel />
      </main>
    </SessionProvider>
  );
}
