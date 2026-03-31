import { useState, useMemo, useEffect } from "react";
import { 
    Button, 
    Card, 
    CardBody, 
    Skeleton, 
    Divider, 
    Chip, 
    Tooltip,
    Slider,
    Input,
    addToast
} from "@heroui/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { 
    FaArrowLeft, 
    FaHome, 
    FaCommentDots, 
    FaHistory, 
    FaPlus, 
    FaCheckCircle, 
    FaPlay, 
    FaRocket,
    FaInfoCircle,
    FaTerminal,
    FaRegSave
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import Editor, { DiffEditor } from "@monaco-editor/react";
import api from "../../axios/Axios";

interface PromptSummary {
    name: string;
    active_version: number;
    active_id: string;
    updated_at: string;
}

interface PromptVersion {
    id: string;
    name: string;
    content: string;
    version: number;
    is_active: boolean;
    provider_settings: any;
    metadata: any;
    created_at: string;
    updated_at: string;
}

export default function PromptLabIDE() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const [selectedPromptName, setSelectedPromptName] = useState<string | null>(null);
    const [draftContent, setDraftContent] = useState("");
    const [showDiff, setShowDiff] = useState(false);

    // Hyperparameters state
    const [temp, setTemp] = useState(0.1);
    const [topP, setTopP] = useState(0.95);
    const [maxTokens, setMaxTokens] = useState(4000);

    // Fetch Library
    const { data: prompts, isLoading: promptsLoading } = useQuery({
        queryKey: ["prompts-list"],
        queryFn: async () => {
            const res = await api.get<PromptSummary[]>("/prompts/");
            return res.data;
        }
    });

    // Fetch Version Stack for selected prompt
    const { data: versions, isLoading: versionsLoading } = useQuery({
        queryKey: ["prompt-versions", selectedPromptName],
        queryFn: async () => {
            if (!selectedPromptName) return [];
            const res = await api.get<PromptVersion[]>(`/prompts/${selectedPromptName}/versions`);
            return res.data;
        },
        enabled: !!selectedPromptName
    });

    const activeVersion = useMemo(() => versions?.find(v => v.is_active), [versions]);

    // Initial draft loading
    useEffect(() => {
        if (activeVersion) {
            setDraftContent(activeVersion.content);
            const settings = activeVersion.provider_settings || {};
            setTemp(settings.temperature ?? 0.1);
            setTopP(settings.top_p ?? 0.95);
            setMaxTokens(settings.max_tokens ?? 4000);
        }
    }, [activeVersion]);

    const isDirty = useMemo(() => {
        if (!activeVersion) return draftContent !== "";
        
        const contentDirty = draftContent !== activeVersion.content;
        const settingsDirty = (
            temp !== (activeVersion.provider_settings?.temperature ?? 0.1) ||
            topP !== (activeVersion.provider_settings?.top_p ?? 0.95) ||
            maxTokens !== (activeVersion.provider_settings?.max_tokens ?? 4000)
        );
        
        return contentDirty || settingsDirty;
    }, [activeVersion, draftContent, temp, topP, maxTokens]);

    // Mutation: Deploy new version
    const deployMutation = useMutation({
        mutationFn: async () => {
            if (!selectedPromptName) return;
            await api.post("/prompts/", {
                name: selectedPromptName,
                content: draftContent,
                activate: true,
                provider_settings: {
                    temperature: temp,
                    top_p: topP,
                    max_tokens: maxTokens
                }
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["prompt-versions"] });
            queryClient.invalidateQueries({ queryKey: ["prompts-list"] });
            addToast({ title: "New Version Deployed", color: "success" });
            setShowDiff(false);
        }
    });

    // Mutation: Patch existing version (In-place update)
    const patchMutation = useMutation({
        mutationFn: async () => {
            if (!activeVersion) return;
            await api.patch(`/prompts/${activeVersion.id}`, {
                name: selectedPromptName,
                content: draftContent,
                provider_settings: {
                    temperature: temp,
                    top_p: topP,
                    max_tokens: maxTokens
                }
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["prompt-versions"] });
            queryClient.invalidateQueries({ queryKey: ["prompts-list"] });
            addToast({ title: "Version Updated (Patched)", color: "success" });
            setShowDiff(false);
        }
    });

    // Mutation: Fast Rollback / Switch
    const rollbackMutation = useMutation({
        mutationFn: async (id: string) => {
            await api.patch(`/prompts/${id}/activate`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["prompt-versions"] });
            queryClient.invalidateQueries({ queryKey: ["prompts-list"] });
            addToast({ title: "Switched to Version", color: "success" });
        }
    });

    const handleRestoreToEditor = (content: string) => {
        setDraftContent(content);
        addToast({ title: "Loaded version into workspace", color: "default" });
    };

    return (
        <div className="h-screen bg-slate-50 flex flex-col overflow-hidden text-slate-800 font-sans">
            {/* Dark Header for Pro IDE feel */}
            <header className="h-14 border-b border-white/10 flex items-center justify-between px-4 bg-[#161b22] shrink-0 shadow-md relative z-10">
                <div className="flex items-center gap-4">
                    <Button isIconOnly variant="light" className="text-slate-400 hover:text-white" onPress={() => navigate("/admindashboard")}>
                        <FaArrowLeft size={14} />
                    </Button>
                    <div className="h-6 w-[1px] bg-white/10" />
                    <div className="flex items-center gap-2">
                        <FaTerminal className="text-purple-500" />
                        <span className="font-black text-xs uppercase tracking-widest text-white">Prompt Lab IDE</span>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    {selectedPromptName && (
                        <>
                            <Button 
                                size="sm" 
                                variant="flat" 
                                color={showDiff ? "secondary" : "default"}
                                className="font-bold text-xs text-slate-300 border border-white/5 bg-white/5 hover:bg-white/10"
                                onPress={() => setShowDiff(!showDiff)}
                            >
                                {showDiff ? "Exit Diff" : "Compare with Live"}
                            </Button>
                            
                            {activeVersion && (
                                <Tooltip content="Update current version directly (no history change)">
                                    <Button 
                                        isIconOnly
                                        size="sm" 
                                        color={isDirty ? "warning" : "default"} 
                                        variant="flat"
                                        isDisabled={!isDirty}
                                        className="font-bold text-slate-300 bg-white/5 border border-white/5 hover:bg-white/10"
                                        isLoading={patchMutation.isPending}
                                        onPress={() => patchMutation.mutate()}
                                    >
                                        <FaRegSave />
                                    </Button>
                                </Tooltip>
                            )}

                            <Button 
                                size="sm" 
                                color={isDirty ? "success" : "default"} 
                                variant={isDirty ? "solid" : "flat"}
                                isDisabled={!isDirty}
                                startContent={<FaRocket />}
                                className={`font-bold text-xs px-6 ${isDirty ? "text-white shadow-lg bg-green-600 border-none" : "text-slate-400 bg-white/5 border border-white/5"}`}
                                isLoading={deployMutation.isPending}
                                onPress={() => deployMutation.mutate()}
                            >
                                Deploy Version {activeVersion ? activeVersion.version + 1 : 1}
                            </Button>
                        </>
                    )}
                </div>
            </header>

            {/* main IDE Body */}
            <main className="flex-1 flex overflow-hidden">
                
                {/* Column 1: Library (Left) */}
                <aside className="w-64 border-r border-slate-200 bg-white flex flex-col shrink-0">
                    <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                        <span className="text-[10px] font-black uppercase text-slate-500 tracking-tighter">Prompts Library</span>
                        <Button isIconOnly size="sm" variant="light" className="text-slate-400 hover:text-slate-600 hover:bg-slate-100">
                            <FaPlus size={10} />
                        </Button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2">
                        {promptsLoading ? (
                            <div className="p-4 space-y-4">
                                <Skeleton className="h-8 w-full rounded bg-slate-100" />
                                <Skeleton className="h-8 w-full rounded bg-slate-100" />
                            </div>
                        ) : (
                            prompts?.map(p => (
                                <div 
                                    key={p.name}
                                    onClick={() => setSelectedPromptName(p.name)}
                                    className={`px-3 py-2 rounded-md mb-1 cursor-pointer transition-all flex items-center justify-between group ${
                                        selectedPromptName === p.name ? "bg-purple-50 text-purple-700 border border-purple-100 shadow-sm" : "hover:bg-slate-50 text-slate-600 border border-transparent"
                                    }`}
                                >
                                    <span className="text-sm font-bold truncate">{p.name}</span>
                                    <span className="text-[9px] font-mono opacity-50">v{p.active_version}</span>
                                </div>
                            ))
                        )}
                    </div>
                </aside>

                {/* Column 2: Workspace (Center) */}
                <section className="flex-1 bg-white relative flex flex-col">
                    {!selectedPromptName ? (
                        <div className="flex-1 flex flex-col items-center justify-center opacity-20">
                            <FaCommentDots size={64} className="mb-4 text-slate-400" />
                            <p className="text-xl font-bold uppercase tracking-widest text-slate-500">Select a Prompt</p>
                        </div>
                    ) : (
                        <>
                            {/* Dark Workspace Breadcrumbs to match Monaco */}
                            <div className="h-8 bg-[#252526] px-4 flex items-center gap-2 border-b border-black/20 shrink-0">
                                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter">Workspace</span>
                                <span className="text-[10px] text-slate-600">/</span>
                                <span className="text-[10px] text-white font-bold">{selectedPromptName}</span>
                                {isDirty && (
                                    <div className="flex items-center gap-1.5 ml-4">
                                        <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                        <span className="text-[9px] text-amber-500 font-black uppercase">Unsaved Draft</span>
                                    </div>
                                )}
                            </div>

                            <div className="flex-1 overflow-hidden">
                                {showDiff ? (
                                    <DiffEditor
                                        height="100%"
                                        language="markdown"
                                        original={activeVersion?.content || ""}
                                        modified={draftContent}
                                        theme="vs-dark"
                                        options={{
                                            fontSize: 14,
                                            renderSideBySide: true,
                                            readOnly: false,
                                            minimap: { enabled: false }
                                        }}
                                    />
                                ) : (
                                    <Editor
                                        height="100%"
                                        defaultLanguage="markdown"
                                        value={draftContent}
                                        theme="vs-dark"
                                        onChange={(val) => setDraftContent(val || "")}
                                        options={{
                                            fontSize: 14,
                                            minimap: { enabled: true },
                                            wordWrap: "on",
                                            lineNumbers: "on",
                                            padding: { top: 20 },
                                            scrollBeyondLastLine: false,
                                            smoothScrolling: true
                                        }}
                                    />
                                )}
                            </div>
                        </>
                    )}
                </section>

                {/* Column 3: Inspector (Right) */}
                <aside className="w-80 border-l border-slate-200 bg-white flex flex-col shrink-0">
                    {!selectedPromptName ? (
                        <div className="p-8 text-center text-slate-400 italic text-sm">
                            Inspector inactive
                        </div>
                    ) : (
                        <>
                            {/* Tuning Rules Panel */}
                            <div className="p-4 border-b border-slate-200 bg-slate-50/50">
                                <div className="flex items-center gap-2 mb-6">
                                    <FaInfoCircle className="text-purple-600" size={12} />
                                    <span className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Behavior Rules</span>
                                </div>
                                <div className="space-y-8 px-2">
                                    <Slider 
                                        label="Temperature"
                                        step={0.05}
                                        maxValue={1}
                                        minValue={0}
                                        value={temp}
                                        onChange={(v) => setTemp(v as number)}
                                        className="max-w-md"
                                        size="sm"
                                        color="secondary"
                                        classNames={{
                                            label: "text-[10px] font-bold uppercase text-slate-600",
                                            value: "text-xs font-mono text-purple-600"
                                        }}
                                    />
                                    <Slider 
                                        label="Top P"
                                        step={0.05}
                                        maxValue={1}
                                        minValue={0}
                                        value={topP}
                                        onChange={(v) => setTopP(v as number)}
                                        className="max-w-md"
                                        size="sm"
                                        color="secondary"
                                        classNames={{
                                            label: "text-[10px] font-bold uppercase text-slate-600",
                                            value: "text-xs font-mono text-purple-600"
                                        }}
                                    />
                                    <Input 
                                        type="number"
                                        label="Max Tokens"
                                        labelPlacement="outside"
                                        placeholder="4000"
                                        size="sm"
                                        variant="bordered"
                                        value={maxTokens.toString()}
                                        onValueChange={(v) => setMaxTokens(parseInt(v) || 0)}
                                        classNames={{
                                            label: "text-[10px] font-bold uppercase text-slate-600",
                                            input: "text-xs font-mono text-slate-800",
                                            inputWrapper: "border-slate-200 hover:border-slate-300 bg-white h-8 min-h-unit-8"
                                        }}
                                    />
                                </div>
                            </div>

                            <div className="p-4 border-b border-slate-200 flex items-center gap-2 bg-slate-50/30">
                                <FaHistory className="text-slate-400" size={12} />
                                <span className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Version History</span>
                            </div>
                            
                            <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-white">
                                {versionsLoading ? (
                                    <Skeleton className="h-20 w-full rounded bg-slate-50" />
                                ) : (
                                    versions?.map(v => (
                                        <div 
                                            key={v.id}
                                            className={`p-3 rounded-lg border transition-all ${
                                                v.is_active 
                                                ? "bg-green-50/50 border-green-200 shadow-sm" 
                                                : "bg-white border-slate-100 hover:border-slate-200"
                                            }`}
                                        >
                                            <div className="flex items-center justify-between mb-2">
                                                <div className="flex items-center gap-2">
                                                    <span className={`font-black text-xs ${v.is_active ? "text-green-600" : "text-slate-500"}`}>V{v.version}</span>
                                                    {v.is_active && <Chip size="sm" color="success" variant="flat" className="h-4 text-[8px] uppercase px-1 font-black">Live</Chip>}
                                                </div>
                                                <span className="text-[9px] text-slate-400 font-mono italic">{v.created_at.split('T')[0]}</span>
                                            </div>
                                            
                                            <div className="flex gap-1">
                                                <Button 
                                                    size="sm" 
                                                    variant="light" 
                                                    className="h-7 text-[10px] flex-1 text-slate-600 hover:bg-slate-100"
                                                    onPress={() => handleRestoreToEditor(v.content)}
                                                >
                                                    Copy to Workspace
                                                </Button>
                                                {!v.is_active && (
                                                    <Tooltip content="Instantly make this version live">
                                                        <Button 
                                                            isIconOnly 
                                                            size="sm" 
                                                            variant="flat" 
                                                            color="success" 
                                                            className="h-7 w-7 min-w-0"
                                                            isLoading={rollbackMutation.isPending}
                                                            onPress={() => rollbackMutation.mutate(v.id)}
                                                        >
                                                            <FaPlay size={8} />
                                                        </Button>
                                                    </Tooltip>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </>
                    )}
                </aside>
            </main>
        </div>
    );
}
