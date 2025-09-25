import { FiFolder, FiPaperclip } from "react-icons/fi";
import type { PanelType } from "../../../types/PanelType";

interface RightbarProps {
    togglePanel: (panel: PanelType) => void;
    activePanel: PanelType | null; // add active state
}

const Rightbar: React.FC<RightbarProps> = ({ togglePanel, activePanel }) => {
    const baseClasses =
        "cursor-pointer w-9 h-9 rounded-full shadow flex items-center justify-center transition-colors";

    return (
        <aside className="w-14 h-full bg-white shadow-lg border-l border-gray-200 p-3 flex flex-col items-center gap-3">
            <button
                onClick={() => togglePanel("files")}
                className={`${baseClasses} ${activePanel === "files"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-600 text-white hover:bg-gray-700"
                    }`}
                title="Show Uploaded Files"
            >
                <FiFolder size={16} />
            </button>

            <button
                onClick={() => togglePanel("upload")}
                className={`${baseClasses} ${activePanel === "upload"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-600 text-white hover:bg-gray-700"
                    }`}
                title="Open Upload Panel"
            >
                <FiPaperclip size={16} />
            </button>
        </aside>
    );
};

export default Rightbar;
