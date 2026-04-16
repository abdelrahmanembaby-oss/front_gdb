import React, { useState } from "react";
import { FiX, FiPlay, FiVideo } from "react-icons/fi";
import { useDispatch } from "react-redux";
import { setActivePanel } from "@/redux/slices/sessionSlice";
import { 
  Modal, 
  ModalContent, 
  ModalHeader, 
  ModalBody, 
  useDisclosure,
  Image,
  Tooltip
} from "@heroui/react";

interface Video {
  id: string;
  title: string;
  description: string;
  duration: string;
  youtubeId: string;
  thumbnail: string;
}

const DEFAULT_SAMPLE_YOUTUBE_ID = "aqz-KE-bpKQ";

const DUMMY_VIDEOS: Video[] = [
  {
    id: "1",
    title: "Introduction to GriidAI",
    description: "Learn the basics of how to navigate and use GriidAI for your geospatial data analysis.",
    duration: "3:45",
    youtubeId: DEFAULT_SAMPLE_YOUTUBE_ID,
    thumbnail: "https://images.unsplash.com/photo-1586717791821-3f44a563dc4c?w=400&auto=format&fit=crop&q=60",
  },
  {
    id: "2",
    title: "Uploading Vector Data",
    description: "A step-by-step guide on uploading Shapefiles, GeoJSON, and other vector formats.",
    duration: "5:12",
    youtubeId: DEFAULT_SAMPLE_YOUTUBE_ID,
    thumbnail: "https://images.unsplash.com/photo-1526628953301-3e589a6a8b74?w=400&auto=format&fit=crop&q=60",
  },
  {
    id: "3",
    title: "Analyzing Raster Imagery",
    description: "Discover how to visualize and process large-scale raster datasets efficiently.",
    duration: "4:20",
    youtubeId: DEFAULT_SAMPLE_YOUTUBE_ID,
    thumbnail: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=400&auto=format&fit=crop&q=60",
  },
  {
    id: "4",
    title: "Creating Thematic Maps",
    description: "Learn how to use the visualization tools to create beautiful choropleth and binned maps.",
    duration: "6:30",
    youtubeId: DEFAULT_SAMPLE_YOUTUBE_ID,
    thumbnail: "https://images.unsplash.com/photo-1524661135-423995f22d0b?w=400&auto=format&fit=crop&q=60",
  }
];

const VideoLibraryPanel = () => {
  const dispatch = useDispatch();
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);

  const handleVideoClick = (video: Video) => {
    setSelectedVideo(video);
    onOpen();
  };

  return (
    <div className="w-80 h-full bg-white shadow-sm flex flex-col font-sans">
      {/* Header */}
      <div className="flex justify-between items-center py-4 px-5 bg-white border-b border-gray-100">
        <div className="flex items-center gap-2">
          <FiVideo className="text-gray-600" size={18} />
          <h2 className="font-semibold text-gray-800 text-base">Video Library</h2>
        </div>
        <button
          onClick={() => dispatch(setActivePanel(null))}
          className="cursor-pointer p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition"
        >
          <FiX size={18} />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 scrollbar-thin">
        <div className="space-y-1">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-tight">Tutorials & Guides</p>
          <p className="text-[11px] text-gray-500">
            Master the platform with our quick video tutorials.
          </p>
        </div>

        <div className="space-y-3 pt-2">
          {DUMMY_VIDEOS.map((video) => (
            <div
              key={video.id}
              onClick={() => handleVideoClick(video)}
              className="group cursor-pointer rounded-xl border border-gray-100 bg-white overflow-hidden hover:border-primary-200 hover:shadow-md transition-all duration-200"
            >
              <div className="relative h-32 w-full overflow-hidden bg-gray-100">
                <Image
                  src={video.thumbnail}
                  alt={video.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  removeWrapper
                />
                <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors flex items-center justify-center">
                  <div className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center text-primary-600 shadow-lg group-hover:scale-110 transition-transform">
                    <FiPlay size={20} className="ml-1" fill="currentColor" />
                  </div>
                </div>
                <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-bold text-white">
                  {video.duration}
                </div>
              </div>
              <div className="p-3">
                <h3 className="font-bold text-gray-800 text-xs mb-1 line-clamp-1 group-hover:text-primary-600 transition-colors">
                  {video.title}
                </h3>
                <p className="text-[10px] text-gray-500 line-clamp-2 leading-relaxed">
                  {video.description}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-gray-50">
          <p className="text-[10px] text-gray-400 italic text-center">
            New videos added weekly. Stay tuned for more guides.
          </p>
        </div>
      </div>

      {/* Video Player Modal */}
      <Modal 
        isOpen={isOpen} 
        onOpenChange={onOpenChange}
        size="3xl"
        backdrop="blur"
        classNames={{
          base: "bg-black border border-white/10",
          header: "border-b border-white/5",
          body: "p-0 aspect-video",
        }}
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="flex flex-col gap-1 py-3 px-5">
                <h3 className="text-white text-sm font-bold">{selectedVideo?.title}</h3>
              </ModalHeader>
              <ModalBody>
                {selectedVideo && (
                  <iframe
                    width="100%"
                    height="100%"
                    src={`https://www.youtube.com/embed/${selectedVideo.youtubeId}?autoplay=1`}
                    title={selectedVideo.title}
                    frameBorder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    className="w-full h-full"
                  ></iframe>
                )}
              </ModalBody>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
};

export default VideoLibraryPanel;
