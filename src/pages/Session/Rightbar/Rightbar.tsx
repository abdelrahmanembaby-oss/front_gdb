import { useAuth } from "@/hooks/useAuth";
import { Tooltip } from "@heroui/react";
import {
  selectActivePanel,
  setActivePanel,
  setIsUploading,
} from "@/redux/slices/sessionSlice";
import { lazy, Suspense, useEffect, useState } from "react";
import {
  FiFolder,
  FiPaperclip,
  FiTool,
  FiMessageSquare,
  FiHelpCircle,
} from "react-icons/fi";
import { FaMagic } from "react-icons/fa";
import { TbGift } from "react-icons/tb";
import { useDispatch, useSelector } from "react-redux";
import { motion, AnimatePresence } from "framer-motion";
import { useSessionControls } from "../context/SessionContext";
import FeedbackModal from "@/components/feedback/FeedbackModal";
import { useNavigate } from "react-router-dom";
import SupportModal from "@/components/support/SupportModal";

const FilePanel = lazy(() => import("./FilePanel/FilePanel"));
const LLMSelectPanel = lazy(() => import("./LLMSelectPanel/LLMSelectPanel"));
const ToolsPanel = lazy(() => import("./ToolsPanel/ToolsPanel"));
const UploadPanel = lazy(() => import("./UploadPanel/UploadPanel"));

interface RightbarProps {}

const Rightbar: React.FC<RightbarProps> = () => {
  const { isStreaming, isLoading, sessionId } = useSessionControls();
  const { isAuthenticated } = useAuth();

  const activePanel = useSelector(selectActivePanel);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      dispatch(setIsUploading(false));
    }
  }, [isAuthenticated, dispatch]);

  const disableUploadButton =
    isLoading || isStreaming || !isAuthenticated || !sessionId;

  const buttonBase =
    "cursor-pointer group flex items-center justify-center w-10 h-10 rounded-2xl transition-all duration-200 shadow-sm border border-transparent";

  const inactiveClass =
    "bg-white text-slate-500 border-gray-100 hover:border-gray-200 hover:shadow-md hover:text-slate-700";

  const activeClass =
    "bg-[#2C798C] text-white shadow-md ring-2 ring-offset-2 ring-[#2C798C]/20";

  const containerVariants = {
    closed: { width: 0, opacity: 0 },
    open: {
      width: 320,
      opacity: 1,
      transition: {
        type: "spring",
        stiffness: 400,
        damping: 35,
      },
    },
  };

  const contentVariants = {
    initial: { opacity: 0, x: 8 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -8 },
  };

  return (
    <>
      <motion.div
        initial="closed"
        animate={activePanel ? "open" : "closed"}
        variants={containerVariants}
        className="h-full bg-white border-l border-gray-200 overflow-hidden flex-shrink-0 relative"
      >
        <AnimatePresence mode="wait">
          {isAuthenticated && sessionId && activePanel === "files" && (
            <motion.div
              key="files"
              variants={contentVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="absolute inset-0"
              transition={{ duration: 0.15, ease: "easeOut" }}
            >
              <Suspense
                fallback={<div className="w-full h-full bg-white animate-pulse" />}
              >
                <FilePanel />
              </Suspense>
            </motion.div>
          )}

          {isAuthenticated && sessionId && activePanel === "upload" && (
            <motion.div
              key="upload"
              variants={contentVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="absolute inset-0"
              transition={{ duration: 0.15, ease: "easeOut" }}
            >
              <Suspense
                fallback={<div className="w-full h-full bg-white animate-pulse" />}
              >
                <UploadPanel onClose={() => dispatch(setActivePanel(null))} />
              </Suspense>
            </motion.div>
          )}

          {isAuthenticated && sessionId && activePanel === "library" && (
            <motion.div
              key="library"
              variants={contentVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="absolute inset-0"
              transition={{ duration: 0.15, ease: "easeOut" }}
            >
              <Suspense
                fallback={<div className="w-full h-full bg-white animate-pulse" />}
              >
                <ToolsPanel />
              </Suspense>
            </motion.div>
          )}

          {isAuthenticated && sessionId && activePanel === "llm_select" && (
            <motion.div
              key="llm_select"
              variants={contentVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="absolute inset-0"
              transition={{ duration: 0.15, ease: "easeOut" }}
            >
              <Suspense
                fallback={<div className="w-full h-full bg-white animate-pulse" />}
              >
                <LLMSelectPanel />
              </Suspense>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <aside className="w-14 flex-shrink-0 h-full bg-gray-50/50 border-l border-gray-200 py-6 flex flex-col items-center gap-5 z-20">
        {isAuthenticated && sessionId && (
<<<<<<< HEAD
          <Tooltip content="Data Catalog" placement="left" closeDelay={50}>
            <button
              onClick={() => dispatch(setActivePanel("files"))}
              className={`${buttonBase} ${activePanel === "files" ? activeClass : inactiveClass
                }`}
              aria-label="Data Catalog"
            >
              <FiFolder size={16} strokeWidth={activePanel === "files" ? 2.5 : 2} />
            </button>
          </Tooltip>
        )}

        <Tooltip content="Upload Files" placement="left" closeDelay={50}>
=======
          <button
            onClick={() => dispatch(setActivePanel("files"))}
            className={`${buttonBase} ${
              activePanel === "files" ? activeClass : inactiveClass
            }`}
            title="Data Catalog"
          >
            <FiFolder
              size={16}
              strokeWidth={activePanel === "files" ? 2.5 : 2}
            />
          </button>
        )}

        <button
          onClick={() => {
            if (disableUploadButton) return;
            dispatch(setActivePanel("upload"));
          }}
          className={`${buttonBase} ${
            disableUploadButton
              ? "bg-gray-100 text-gray-300 shadow-none cursor-not-allowed"
              : activePanel === "upload"
              ? activeClass
              : inactiveClass
          }`}
          title="Upload Files"
          disabled={disableUploadButton}
        >
          <FiPaperclip
            size={16}
            strokeWidth={activePanel === "upload" ? 2.5 : 2}
          />
        </button>

        {isAuthenticated && sessionId && (
          <button
            onClick={() => dispatch(setActivePanel("library"))}
            className={`${buttonBase} ${
              activePanel === "library" ? activeClass : inactiveClass
            }`}
            title="Tools Library"
          >
            <FiTool
              size={16}
              strokeWidth={activePanel === "library" ? 2.5 : 2}
            />
          </button>
        )}

        {isAuthenticated && sessionId && (
          <button
            onClick={() => dispatch(setActivePanel("llm_select"))}
            className={`${buttonBase} ${
              activePanel === "llm_select" ? activeClass : inactiveClass
            }`}
            title="Model Selection"
          >
            <FaMagic size={16} />
          </button>
        )}

        {isAuthenticated && sessionId && (
>>>>>>> 041eb6e (support request form addition)
          <button
            onClick={async () => {
              if (disableUploadButton) return;
              dispatch(setActivePanel("upload"));
            }}
            className={`${buttonBase} ${disableUploadButton
              ? "bg-gray-100 text-gray-300 shadow-none cursor-not-allowed"
              : activePanel === "upload"
                ? activeClass
                : inactiveClass
              }`}
            aria-label="Upload Files"
            disabled={disableUploadButton}
          >
            <FiPaperclip size={16} strokeWidth={activePanel === "upload" ? 2.5 : 2} />
          </button>
        </Tooltip>

        {isAuthenticated && sessionId && (
          <Tooltip content="Tools Library" placement="left" closeDelay={50}>
            <button
              onClick={() => dispatch(setActivePanel("library"))}
              className={`${buttonBase} ${activePanel === "library" ? activeClass : inactiveClass
                }`}
              aria-label="Tools Library"
            >
              <FiTool size={16} strokeWidth={activePanel === "library" ? 2.5 : 2} />
            </button>
          </Tooltip>
        )}

        {isAuthenticated && sessionId && (
          <Tooltip content="Model Selection" placement="left" closeDelay={50}>
            <button
              onClick={() => dispatch(setActivePanel("llm_select"))}
              className={`${buttonBase} ${activePanel === "llm_select" ? activeClass : inactiveClass
                }`}
              aria-label="Model Selection"
            >
              <FaMagic size={16} strokeWidth={activePanel === "llm_select" ? 2.5 : 2} />
            </button>
          </Tooltip>
        )}

        {isAuthenticated && sessionId && (
          <Tooltip content="Share Feedback" placement="left" closeDelay={50}>
            <button
              onClick={() => setIsFeedbackOpen(true)}
              className={`${buttonBase} ${inactiveClass}`}
              aria-label="Share Feedback"
            >
              <FiMessageSquare size={16} strokeWidth={2} />
            </button>
          </Tooltip>
        )}  
        {isAuthenticated && sessionId && (
          <Tooltip content="Refer & Earn Credits" placement="left" closeDelay={50}>
            <button
              onClick={() => navigate("/referrals")}
              className={`${buttonBase} ${inactiveClass}`}
              aria-label="Refer & Earn Credits"
            >
              <TbGift size={16} />
            </button>
          </Tooltip>
        )}

        {isAuthenticated && sessionId && (
          <Tooltip content="Support Request" placement="left" closeDelay={50}>
            <button
              onClick={() => setIsSupportOpen(true)}
              className={`${buttonBase} ${inactiveClass}`}
              aria-label="Support Request"
            >
              <FiHelpCircle size={16} strokeWidth={2} />
            </button>
          </Tooltip>
        )}
      </aside>

      <FeedbackModal
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
      />

      <SupportModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
      />
    </>
  );
};

export default Rightbar;
