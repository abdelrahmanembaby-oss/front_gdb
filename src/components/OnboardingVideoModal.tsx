import React from "react";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
} from "@heroui/react";
import { IoSparkles, IoClose, IoPlayCircle } from "react-icons/io5";

interface OnboardingVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoUrl?: string;
  title?: string;
}

const DEFAULT_VIDEO_URL = "https://www.youtube.com/embed/aqz-KE-bpKQ"; // Sample demo video

const OnboardingVideoModal: React.FC<OnboardingVideoModalProps> = ({
  isOpen,
  onClose,
  videoUrl = DEFAULT_VIDEO_URL,
  title = "Welcome to GriidAi",
}) => {
  const finalVideoUrl = videoUrl.includes("?") 
    ? `${videoUrl}&autoplay=1&mute=1` 
    : `${videoUrl}?autoplay=1&mute=1`;

  return (
    <Modal
      size="3xl"
      isOpen={isOpen}
      onClose={onClose}
      backdrop="blur"
      hideCloseButton
      classNames={{
        base: "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl rounded-[2rem] overflow-hidden",
        header: "border-b-0 pt-8 pb-4 px-8 relative overflow-hidden",
        body: "py-0 px-8",
        footer: "border-t-0 pt-4 pb-8 px-8 gap-3 bg-zinc-50/50 dark:bg-zinc-800/20",
        backdrop: "bg-slate-900/40 backdrop-blur-sm",
      }}
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader>
              {/* Spatial Grid Background Decoration */}
              <div 
                className="absolute inset-0 opacity-[0.03] pointer-events-none"
                style={{ 
                  backgroundImage: `url('/src/assets/images/grid.svg')`,
                  backgroundSize: '40px' 
                }}
              />
              
              <div className="flex items-center justify-between w-full relative z-10">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#2C798C]/10 flex items-center justify-center text-[#2C798C] border border-[#2C798C]/20">
                    <IoSparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {title}
                    </h2>
                    <p className="text-sm font-medium text-slate-500">
                      The spatial engineering platform for modern teams
                    </p>
                  </div>
                </div>
                <Button
                  isIconOnly
                  variant="light"
                  radius="full"
                  onPress={onClose}
                  className="text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-all"
                >
                  <IoClose className="text-xl" />
                </Button>
              </div>
            </ModalHeader>
            <ModalBody>
              <div className="relative w-full aspect-video rounded-2xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-800 bg-slate-900 group">
                <iframe
                  width="100%"
                  height="100%"
                  src={finalVideoUrl}
                  title="GriidAi Onboarding Video"
                  frameBorder="0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="absolute inset-0"
                />
              </div>
            </ModalBody>
            <ModalFooter className="justify-between items-center">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-slate-700 shadow-sm">
                  <div className="w-2 h-2 rounded-full bg-[#2C798C] animate-pulse" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Platform Overview</span>
                </div>
              </div>
              <div className="flex gap-3">
                <Button
                  variant="light"
                  onPress={onClose}
                  className="font-bold text-slate-500 hover:text-[#2C798C] transition-all rounded-xl"
                >
                  Skip Intro
                </Button>
                <Button
                  color="primary"
                  onPress={onClose}
                  startContent={<IoPlayCircle className="text-lg" />}
                  className="font-bold px-6 bg-[#2C798C] text-white rounded-xl shadow-lg shadow-[#2C798C]/20 hover:-translate-y-0.5 transition-all"
                >
                  Get Started
                </Button>
              </div>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};

export default OnboardingVideoModal;
