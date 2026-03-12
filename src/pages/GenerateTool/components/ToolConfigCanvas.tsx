import { useRef, useImperativeHandle, forwardRef } from "react";
import { Button, Checkbox, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger, Input, Select, SelectItem, Textarea } from "@heroui/react";
import { FaCode, FaFileCode } from "react-icons/fa";
import { useDispatch } from "react-redux";
import PythonCodeEditor from "../../../components/PythonCodeEditor";
import { updateManualForm } from "../../../redux/slices/toolGenerationSlice";
import type { ToolCreateRequest } from "../../../types/api.types";

interface ToolConfigCanvasProps {
    manualForm: ToolCreateRequest;
    onTemplateSelect: (key: string) => void;
}

export interface ToolConfigCanvasHandle {
    scrollToTop: () => void;
}

export const ToolConfigCanvas = forwardRef<ToolConfigCanvasHandle, ToolConfigCanvasProps>(({
    manualForm,
    onTemplateSelect
}, ref) => {
    const dispatch = useDispatch();
    const scrollRef = useRef<HTMLDivElement>(null);

    useImperativeHandle(ref, () => ({
        scrollToTop: () => {
            scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        }
    }));

    return (
        <main 
            ref={scrollRef}
            className="h-full overflow-y-auto bg-white p-6 xl:p-10 scrollbar-thin scrollbar-thumb-slate-200"
        >
            <div className="max-w-5xl mx-auto space-y-8">
                
                {/* Tool Metadata Section */}
                <section className="space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                            <FaFileCode className="text-slate-400" /> Tool Configuration
                        </h2>
                        <Dropdown>
                            <DropdownTrigger>
                                <Button
                                    variant="flat"
                                    size="sm"
                                    color="default"
                                    startContent={<FaFileCode />}
                                >
                                    Insert Template
                                </Button>
                            </DropdownTrigger>
                            <DropdownMenu aria-label="Code Templates" onAction={(key) => onTemplateSelect(key as string)}>
                                <DropdownItem key="basic">Basic Tool</DropdownItem>
                                <DropdownItem key="background">Background Task</DropdownItem>
                                <DropdownItem key="file_access">File System Tool</DropdownItem>
                            </DropdownMenu>
                        </Dropdown>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Input
                            label="Internal Name"
                            placeholder="e.g. process_data"
                            value={manualForm.name}
                            onChange={(e) => dispatch(updateManualForm({ name: e.target.value }))}
                            isRequired
                            variant="bordered"
                        />
                        <Select
                            label="Execution Type"
                            selectedKeys={[manualForm.type]}
                            onSelectionChange={(keys) => {
                                const selected = Array.from(keys)[0] as "tool" | "workflow";
                                if (selected) dispatch(updateManualForm({ type: selected }));
                            }}
                            isRequired
                            variant="bordered"
                        >
                            <SelectItem key="tool">Tool</SelectItem>
                            <SelectItem key="workflow">Workflow</SelectItem>
                        </Select>
                    </div>

                    <Input
                        label="Display Name"
                        placeholder="Human friendly name"
                        value={manualForm.display_name}
                        onChange={(e) => dispatch(updateManualForm({ display_name: e.target.value }))}
                        isRequired
                        variant="bordered"
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Input
                            label="Function Entry Point"
                            placeholder="e.g. main"
                            value={manualForm.function_name}
                            onChange={(e) => dispatch(updateManualForm({ function_name: e.target.value }))}
                            variant="bordered"
                        />
                        <Select
                            label="Visibility"
                            selectedKeys={[manualForm.visibility || "user"]}
                            onSelectionChange={(keys) => {
                                const selected = Array.from(keys)[0] as string;
                                if (selected) dispatch(updateManualForm({ visibility: selected }));
                            }}
                            variant="bordered"
                        >
                            <SelectItem key="user">Exposed to Agent</SelectItem>
                            <SelectItem key="system">Internal Only</SelectItem>
                        </Select>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Select
                            label="Status"
                            selectedKeys={[manualForm.status || "approved"]}
                            onSelectionChange={(keys) => {
                                const selected = Array.from(keys)[0] as "pending" | "approved" | "rejected";
                                if (selected) dispatch(updateManualForm({ status: selected }));
                            }}
                            variant="bordered"
                        >
                            <SelectItem key="pending">Pending</SelectItem>
                            <SelectItem key="approved">Approved</SelectItem>
                            <SelectItem key="rejected">Rejected</SelectItem>
                        </Select>
                    </div>

                    <div className="flex flex-wrap gap-8 py-2 px-1">
                        <Checkbox
                            isSelected={!!manualForm.is_background}
                            onValueChange={(val) => dispatch(updateManualForm({ is_background: val }))}
                            color="primary"
                        >
                            <span className="text-sm font-medium">Run in Background</span>
                        </Checkbox>
                        <Checkbox
                            isSelected={!!manualForm.is_active}
                            onValueChange={(val) => dispatch(updateManualForm({ is_active: val }))}
                            color="primary"
                        >
                            <span className="text-sm font-medium">Is Active</span>
                        </Checkbox>
                    </div>

                    <Textarea
                        label="Human Description"
                        placeholder="What does this tool do? (Visible to users in the platform)"
                        value={manualForm.description}
                        onChange={(e) => dispatch(updateManualForm({ description: e.target.value }))}
                        minRows={2}
                        variant="bordered"
                    />
                </section>

                {/* Editor Section */}
                <section className="space-y-4 pb-20">
                    <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                            <FaCode className="text-slate-400" /> Python Implementation
                        </h3>
                    </div>
                    
                    <div>
                        <PythonCodeEditor
                            value={manualForm.code || ""}
                            onChange={(val) => dispatch(updateManualForm({ code: val }))}
                            metadata={{
                                isBackground: !!manualForm.is_background,
                                functionName: manualForm.function_name || "main",
                                type: manualForm.type
                            }}
                            height="600px"
                        />
                    </div>
                </section>
            </div>
        </main>
    );
});

ToolConfigCanvas.displayName = "ToolConfigCanvas";