import { useMemo, useState } from "react";
import {
  Button,
  Input,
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
import { FiPaperclip, FiX } from "react-icons/fi";
import { submitSupportRequest } from "@/services/supportApi";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORY_OPTIONS = [
  { key: "bug", label: "Bug Report" },
  { key: "feature_request", label: "Feature Request" },
  { key: "account_access", label: "Account / Access Issue" },
  { key: "billing", label: "Billing / Subscription" },
  { key: "performance", label: "Performance / Loading Issue" },
  { key: "other", label: "Other" },
];

const PRIORITY_OPTIONS = [
  { key: "low", label: "Low" },
  { key: "medium", label: "Medium" },
  { key: "high", label: "High" },
  { key: "critical", label: "Critical" },
];

export default function SupportModal({ isOpen, onClose }: Props) {
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setCategory("");
    setPriority("");
    setSubject("");
    setMessage("");
    setFiles([]);
  };

  const handleClose = () => {
    if (!loading) {
      reset();
      onClose();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (!selectedFiles.length) return;

    setFiles((prev) => [...prev, ...selectedFiles]);
    e.target.value = "";
  };

  const removeFile = (indexToRemove: number) => {
    setFiles((prev) => prev.filter((_, index) => index !== indexToRemove));
  };

  const selectedCategoryLabel = useMemo(
    () => CATEGORY_OPTIONS.find((item) => item.key === category)?.label ?? "",
    [category]
  );

  const selectedPriorityLabel = useMemo(
    () => PRIORITY_OPTIONS.find((item) => item.key === priority)?.label ?? "",
    [priority]
  );

  const handleSubmit = async () => {
    if (!category || !subject.trim() || !message.trim()) {
      addToast({
        title: "Missing required fields",
        description: "Please fill category, subject, and message.",
        color: "warning",
      });
      return;
    }

    try {
      setLoading(true);

      const formData = new FormData();
      formData.append("category", category);
      if (priority) formData.append("priority", priority);
      formData.append("subject", subject.trim());
      formData.append("message", message.trim());
      formData.append("source", "griidai");

      files.forEach((file) => {
        formData.append("attachments", file);
      });

      await submitSupportRequest(formData);

      addToast({
        title: "Submitted",
        description: "Support request sent successfully.",
        color: "success",
      });

      reset();
      onClose();
    } catch {
      addToast({
        title: "Error",
        description: "Failed to send support request.",
        color: "danger",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      size="3xl"
      hideCloseButton={false}
      scrollBehavior="inside"
      classNames={{
        base: "rounded-2xl",
        header: "px-8 pt-8 pb-2",
        body: "px-8 py-2",
        footer: "px-8 pb-8 pt-4",
        closeButton: "right-4 top-4",
      }}
    >
      <ModalContent>
        <>
          <ModalHeader className="flex flex-col gap-2">
            <h2 className="text-3xl font-semibold text-foreground">
              Support Request Form
            </h2>
            <p className="text-sm leading-6 text-default-500 font-normal max-w-3xl">
              Fill in the required details below. Your support request will be
              submitted directly to the GriidAI support team.
            </p>
          </ModalHeader>

          <ModalBody className="gap-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Select
                label="Request Category *"
                labelPlacement="outside"
                placeholder="Select category"
                selectedKeys={category ? [category] : []}
                onSelectionChange={(keys) =>
                  setCategory((Array.from(keys)[0] as string) || "")
                }
                classNames={{
                  trigger: "min-h-14 rounded-2xl",
                  label:
                    "text-xs font-semibold uppercase tracking-[0.18em] text-default-600",
                  value: "text-base",
                }}
                renderValue={() =>
                  selectedCategoryLabel ? (
                    <span>{selectedCategoryLabel}</span>
                  ) : (
                    <span className="text-default-400">Select category</span>
                  )
                }
              >
                {CATEGORY_OPTIONS.map((option) => (
                  <SelectItem key={option.key}>{option.label}</SelectItem>
                ))}
              </Select>

              <Select
                label="Priority Level"
                labelPlacement="outside"
                placeholder="Select priority"
                selectedKeys={priority ? [priority] : []}
                onSelectionChange={(keys) =>
                  setPriority((Array.from(keys)[0] as string) || "")
                }
                classNames={{
                  trigger: "min-h-14 rounded-2xl",
                  label:
                    "text-xs font-semibold uppercase tracking-[0.18em] text-default-600",
                  value: "text-base",
                }}
                renderValue={() =>
                  selectedPriorityLabel ? (
                    <span>{selectedPriorityLabel}</span>
                  ) : (
                    <span className="text-default-400">Select priority</span>
                  )
                }
              >
                {PRIORITY_OPTIONS.map((option) => (
                  <SelectItem key={option.key}>{option.label}</SelectItem>
                ))}
              </Select>
            </div>

            <Input
              label="Subject *"
              labelPlacement="outside"
              placeholder="Quick summary of the issue"
              value={subject}
              onValueChange={setSubject}
              classNames={{
                inputWrapper: "min-h-14 rounded-2xl",
                label:
                  "text-xs font-semibold uppercase tracking-[0.18em] text-default-600",
                input: "text-base",
              }}
            />

            <Textarea
              label="Message *"
              labelPlacement="outside"
              placeholder="Describe the issue in detail..."
              minRows={6}
              value={message}
              onValueChange={setMessage}
              classNames={{
                inputWrapper: "rounded-2xl",
                label:
                  "text-xs font-semibold uppercase tracking-[0.18em] text-default-600",
                input: "text-base",
              }}
            />

            <div className="flex flex-col gap-3">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-default-600">
                Attachments
              </span>

              <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-default-200 bg-default-50 px-4 py-3 transition hover:bg-default-100">
                <FiPaperclip className="text-default-500" size={18} />
                <span className="text-base text-default-700">
                  Choose attachments
                </span>
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={handleFileChange}
                />
              </label>

              {files.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {files.map((file, index) => (
                    <div
                      key={`${file.name}-${index}`}
                      className="flex items-center gap-2 rounded-full bg-default-100 px-3 py-1.5 text-sm text-default-700"
                    >
                      <span className="max-w-[220px] truncate">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => removeFile(index)}
                        className="text-default-500 hover:text-danger"
                        disabled={loading}
                      >
                        <FiX size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </ModalBody>

          <ModalFooter className="justify-end gap-3">
            <Button
              variant="flat"
              className="min-w-28 rounded-2xl px-6"
              onPress={handleClose}
              isDisabled={loading}
            >
              Cancel
            </Button>

            <Button
              color="primary"
              className="min-w-32 rounded-2xl px-6"
              isLoading={loading}
              onPress={handleSubmit}
            >
              Submit
            </Button>
          </ModalFooter>
        </>
      </ModalContent>
    </Modal>
  );
}