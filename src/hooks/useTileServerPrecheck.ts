import api from "@/axios/Axios";
import { useCallback } from "react";
import { useParams } from "react-router-dom";
import { useTileServerUnavailable } from "@/hooks/useTileServerUnavailable";

export const useTileServerPrecheck = () => {
  const { id: sessionId } = useParams<{ id: string }>();
  const handleTileServerUnavailable = useTileServerUnavailable();

  return useCallback(async () => {
    if (!sessionId) return false;
    try {
      await api.get("/tiles/healthz");
      return true;
    } catch (err) {
      handleTileServerUnavailable(err);
      return false;
    }
  }, [handleTileServerUnavailable, sessionId]);
};
