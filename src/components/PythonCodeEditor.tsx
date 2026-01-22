import { Editor } from "@monaco-editor/react";
import { Button, Tooltip, addToast } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { FaAlignLeft, FaExclamationTriangle, FaTimesCircle } from "react-icons/fa";
import api from "../axios/Axios";
import { validateCode, type ValidationResult, type ToolMetadata } from "../utils/codeValidation";

interface PythonCodeEditorProps {
    value: string;
    onChange: (value: string) => void;
    metadata: ToolMetadata;
    height?: string;
    showFormatButton?: boolean;
    showValidation?: boolean;
    disabled?: boolean;
}

export default function PythonCodeEditor({
    value,
    onChange,
    metadata,
    height = "500px",
    showFormatButton = true,
    showValidation = true,
    disabled = false,
}: PythonCodeEditorProps) {
    const [validationResults, setValidationResults] = useState<ValidationResult[]>([]);
    const [hasValidationErrors, setHasValidationErrors] = useState(false);

    // Debounced validation
    useEffect(() => {
        const timer = setTimeout(() => {
            if (!value) {
                setValidationResults([]);
                setHasValidationErrors(false);
                return;
            }

            const results = validateCode(value, metadata);
            setValidationResults(results);
            setHasValidationErrors(results.some(r => r.severity === 'error') || false);

        }, 500);

        return () => clearTimeout(timer);
    }, [value, metadata.isBackground, metadata.functionName, metadata.type]);

    const formatCodeMutation = useMutation({
        mutationFn: async (code: string) => {
            const res = await api.post<{ formatted_code: string }>("/dev/format-code", { code });
            return res.data;
        },
        onSuccess: (data) => {
            onChange(data.formatted_code);
            addToast({
                title: "Success",
                description: "Code formatted successfully!",
                color: "success"
            });
        },
        onError: (error: any) => {
            addToast({
                title: "Formatting Error",
                description: error?.response?.data?.detail || "Failed to format code. Please check syntax.",
                color: "danger"
            });
        }
    });

    const handleFormatCode = () => {
        if (!value?.trim()) {
            addToast({
                title: "No Code",
                description: "Please enter code to format",
                color: "warning"
            });
            return;
        }
        formatCodeMutation.mutate(value);
    };

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-slate-700">Python Code</label>
                {showFormatButton && (
                    <Tooltip content="Format code using Black formatter">
                        <Button
                            size="sm"
                            variant="light"
                            color="primary"
                            startContent={<FaAlignLeft />}
                            onPress={handleFormatCode}
                            isLoading={formatCodeMutation.isPending}
                            isDisabled={!value?.trim() || formatCodeMutation.isPending || disabled}
                        >
                            Format Code
                        </Button>
                    </Tooltip>
                )}
            </div>
            <div className="border border-slate-200 rounded-lg overflow-hidden flex-shrink-0" style={{ height }}>
                <Editor
                    height="100%"
                    defaultLanguage="python"
                    theme="vs-dark"
                    value={value}
                    onChange={(val) => onChange(val || "")}
                    options={{
                        minimap: { enabled: false },
                        scrollBeyondLastLine: false,
                        fontSize: 14,
                        wordWrap: "on",
                        automaticLayout: true,
                        readOnly: disabled,
                        quickSuggestions: false,
                        suggestOnTriggerCharacters: false,
                        acceptSuggestionOnEnter: "off",
                    }}
                />
            </div>

            {/* Validation Results */}
            {showValidation && validationResults.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                    <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                        <FaExclamationTriangle className="text-orange-500" />
                        Code Validation
                    </h3>
                    <div className="space-y-1">
                        {validationResults.map((result, idx) => (
                            <div
                                key={idx}
                                className={`text-sm flex items-start gap-2 p-2 rounded ${
                                    result.severity === 'error'
                                        ? 'bg-red-50 text-red-700 border border-red-100'
                                        : 'bg-yellow-50 text-yellow-700 border border-yellow-100'
                                }`}
                            >
                                <div className="mt-0.5">
                                    {result.severity === 'error' ? (
                                        <FaTimesCircle className="text-red-500" />
                                    ) : (
                                        <FaExclamationTriangle className="text-yellow-500" />
                                    )}
                                </div>
                                <span>{result.message}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

// Export hook for getting validation state
export function usePythonCodeValidation(code: string, metadata: ToolMetadata) {
    const [validationResults, setValidationResults] = useState<ValidationResult[]>([]);
    const [hasValidationErrors, setHasValidationErrors] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (!code) {
                setValidationResults([]);
                setHasValidationErrors(false);
                return;
            }

            const results = validateCode(code, metadata);
            setValidationResults(results);
            setHasValidationErrors(results.some(r => r.severity === 'error') || false);
        }, 500);

        return () => clearTimeout(timer);
    }, [code, metadata.isBackground, metadata.functionName, metadata.type]);

    return { validationResults, hasValidationErrors };
}
