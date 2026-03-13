export type FeedbackType =
  | "Idea/Suggestion"
  | "UI/UX"
  | "Bug (Minor)"
  | "Praise";

export interface FeedbackPayload {
  rating: number;
  feedback_type: FeedbackType;
  message: string;
  stay_in_touch: boolean;
}

export interface FeedbackResponse {
  id: string;
  user_id?: string | null;
  user_name: string;
  user_email: string;
  rating: number;
  feedback_type: FeedbackType;
  message: string;
  stay_in_touch: boolean;
  status: string;
  sentiment_bucket?: string | null;
}