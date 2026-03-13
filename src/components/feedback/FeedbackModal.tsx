import { useState } from "react";
import {
  Button,
  Checkbox,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Textarea,
} from "@heroui/react";
import { addToast } from "@heroui/react";
import { submitFeedback } from "@/services/feedbackApi";
import type { FeedbackType } from "@/types/feedback";

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const feedbackTypes: FeedbackType[] = [
  "Idea/Suggestion",
  "UI/UX",
  "Bug (Minor)",
  "Praise",
];

export default function FeedbackModal({
  isOpen,
  onClose,
}: FeedbackModalProps) {
  const [rating, setRating] = useState<number>(0);
  const [feedbackType, setFeedbackType] = useState<FeedbackType | "">("");
  const [message, setMessage] = useState("");
  const [stayInTouch, setStayInTouch] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setRating(0);
    setFeedbackType("");
    setMessage("");
    setStayInTouch(false);
  };

  const handleCancel = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async () => {
    if (!rating) {
      addToast({
        title: "Rating required",
        description: "Please select a rating from 1 to 5.",
        color: "warning",
      });
      return;
    }

    if (!feedbackType) {
      addToast({
        title: "Feedback type required",
        description: "Please select a feedback type.",
        color: "warning",
      });
      return;
    }

    if (!message.trim()) {
      addToast({
        title: "Feedback message required",
        description: "Please tell us what we can improve.",
        color: "warning",
      });
      return;
    }

    try {
      setSubmitting(true);

      await submitFeedback({
        rating,
        feedback_type: feedbackType,
        message: message.trim(),
        stay_in_touch: stayInTouch,
      });

      addToast({
        title: "Feedback submitted",
        description: "Thank you for helping us improve GriidAi.",
        color: "success",
      });

      resetForm();
      onClose();
    } catch (error: any) {
      addToast({
        title: "Submission failed",
        description:
          error?.response?.data?.detail || "Unable to submit feedback right now.",
        color: "danger",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={handleCancel} size="lg">
      <ModalContent className="p-2">
        <ModalHeader className="flex flex-col gap-1">
          Share Feedback
        </ModalHeader>

        <ModalBody className="gap-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Experience Rating <span className="text-red-500">*</span>
            </label>

            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(value)}
                  className={`h-10 w-10 rounded-xl border text-sm font-semibold transition ${
                    rating === value
                      ? "border-[#2C798C] bg-[#2C798C] text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>

          <Select
            label="Feedback Type"
            placeholder="Select feedback type"
            selectedKeys={feedbackType ? [feedbackType] : []}
            onSelectionChange={(keys) => {
              const selected = Array.from(keys)[0] as FeedbackType | undefined;
              setFeedbackType(selected || "");
            }}
          >
            {feedbackTypes.map((type) => (
              <SelectItem key={type}>{type}</SelectItem>
            ))}
          </Select>

          <Textarea
            label="What can we improve?"
            placeholder="Tell us what worked well or what needs improvement..."
            minRows={5}
            value={message}
            onValueChange={setMessage}
          />

          <Checkbox
            isSelected={stayInTouch}
            onValueChange={setStayInTouch}
          >
            Stay in touch for follow-up
          </Checkbox>
        </ModalBody>

        <ModalFooter>
          <Button variant="flat" onPress={handleCancel} isDisabled={submitting}>
            Cancel
          </Button>
          <Button
            color="primary"
            onPress={handleSubmit}
            isLoading={submitting}
            className="bg-[#2C798C] text-white"
          >
            Submit
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}