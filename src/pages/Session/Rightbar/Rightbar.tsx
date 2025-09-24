import type { PanelType } from "../../../types/PanelType";
import { FiFolder, FiTable, FiMap, FiPaperclip } from "react-icons/fi";

interface RightbarProps {
    togglePanel: (panel: PanelType) => void;
    activePanel: PanelType | null; // add active state
}

const Rightbar: React.FC<RightbarProps> = ({ togglePanel, activePanel }) => {
    const baseClasses =
        "cursor-pointer w-10 h-10 rounded-full shadow flex items-center justify-center transition-colors";

    return (
        <aside className="w-16 h-full bg-white shadow-lg border-l border-gray-200 p-3 flex flex-col items-center gap-3">
            <button
                onClick={() => togglePanel("files")}
                className={`${baseClasses} ${activePanel === "files"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-600 text-white hover:bg-gray-700"
                    }`}
                title="Show Uploaded Files"
            >
                <FiFolder size={18} />
            </button>

            <button
                onClick={() => togglePanel("table")}
                className={`${baseClasses} ${activePanel === "table"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-600 text-white hover:bg-gray-700"
                    }`}
                title="Toggle Table Panel"
            >
                <FiTable size={18} />
            </button>

            <button
                onClick={() => togglePanel("map")}
                className={`${baseClasses} ${activePanel === "map"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-600 text-white hover:bg-gray-700"
                    }`}
                title="Toggle Map Panel"
            >
                <FiMap size={18} />
            </button>

            <button
                onClick={() => togglePanel("upload")}
                className={`${baseClasses} ${activePanel === "upload"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-600 text-white hover:bg-gray-700"
                    }`}
                title="Open Upload Panel"
            >
                <FiPaperclip size={18} />
            </button>
        </aside>
    );
};

export default Rightbar;
