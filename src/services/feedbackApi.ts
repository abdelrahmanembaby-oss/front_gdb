import api from "@/axios/Axios";
import type { FeedbackPayload, FeedbackResponse } from "@/types/feedback";

export async function submitFeedback(
  payload: FeedbackPayload
): Promise<FeedbackResponse> {
  const response = await api.post<FeedbackResponse>("/feedback", payload);
  return response.data;
}