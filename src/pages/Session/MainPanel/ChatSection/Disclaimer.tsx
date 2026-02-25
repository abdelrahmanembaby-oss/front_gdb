import { PiGlobe } from 'react-icons/pi';
import { TbCube } from 'react-icons/tb';
import { FiAlertTriangle } from 'react-icons/fi';
import { Button } from '@heroui/react';
import { GoPlus } from 'react-icons/go';

interface DisclaimerProps {
  onCreateSession: () => void;
  isCreatingSession: boolean;
  isHomePage?: boolean;
}

const Disclaimer: React.FC<DisclaimerProps> = ({ onCreateSession, isCreatingSession, isHomePage }) => {
  if (!isHomePage) {
    return (
      <div className="h-full text-center flex flex-col items-center justify-center py-10 opacity-80 animate-in fade-in duration-500">
        <div className="flex flex-col items-center justify-center gap-4">
          <img
            src="/logo.png"
            alt="GriidAi Logo"
            className="h-12 object-contain grayscale-[0.2]"
          />
          <div className="space-y-1">
            <h1 className="text-3xl font-extrabold text-gray-800 tracking-tight">
              How can I help you?
            </h1>
            <p className="text-base text-gray-500 font-medium">
              Upload data or describe a spatial task to get started.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full text-center flex flex-col items-center justify-center py-10">
      <div className="flex flex-col items-center justify-center gap-4">
        <img
          src="/logo.png"
          alt="GriidAi Logo"
          className="h-14 object-contain"
        />
        <div className="space-y-1">
          <h1 className="text-4xl font-extrabold text-gray-800 tracking-tight">
            Welcome to GriidAI
          </h1>
          <p className="text-base text-gray-500 font-medium">
            Simplify Spatial Engineering with AI
          </p>
        </div>
      </div>

      {isHomePage && (
        <div className="mt-8">
          <Button
            color="primary"
            size="md"
            onPress={onCreateSession}
            isLoading={isCreatingSession}
            className="bg-[#2C798C] text-white font-medium px-6 rounded-xl shadow-md hover:shadow-lg transition-all"
            startContent={!isCreatingSession && <GoPlus size={18} />}
          >
            Start New Chat
          </Button>
        </div>
      )}

      <div className="mt-12 flex flex-wrap justify-center gap-6 max-w-5xl mx-auto w-full">

        {/* Box 1: Vision (Blue Globe) */}
        <div className="p-5 bg-white border border-gray-200 rounded-lg shadow-sm text-left flex-1 min-w-[260px] max-w-sm">

          {/* Icon placed INLINE with the heading, colored blue */}
          <h4 className="font-semibold text-sm flex items-center gap-2">
            <PiGlobe className="text-blue-500 w-5 h-5" />
            Vision
          </h4>

          <p className="text-sm mt-2 text-gray-600">
            A borderless GeoAI platform that makes spatial intelligence accessible to everyone. Create, process, and explore geospatial data using natural language—no traditional GIS tools required.
          </p>
        </div>

        {/* Box 2: Capabilities (Orange Cube) */}
        <div className="p-5 bg-white border border-gray-200 rounded-lg shadow-sm text-left flex-1 min-w-[260px] max-w-sm">

          {/* Icon placed INLINE with the heading, colored orange */}
          <h4 className="font-semibold text-sm flex items-center gap-2">
            <TbCube className="text-orange-500 w-5 h-5" />
            Capabilities
          </h4>

          <p className="text-sm mt-2 text-gray-600">
            Transforms complex geospatial workflows into simple, prompt-based actions. Supports data ingestion, processing, conversions, spatial analytics, and automated workflow creation across global datasets.
          </p>
        </div>

        {/* Box 3: Limitation (Red Alert) */}
        <div className="p-5 bg-white border border-gray-200 rounded-lg shadow-sm text-left flex-1 min-w-[260px] max-w-sm">

          {/* Icon placed INLINE with the heading, colored red */}
          <h4 className="font-semibold text-sm flex items-center gap-2">
            <FiAlertTriangle className="text-red-500 w-5 h-5" />
            Limitation
          </h4>

          <p className="text-sm mt-2 text-gray-600">
            GridAi may occasionally misinterpret ambiguous prompts or unusual geoprocessing logic. Clear instructions lead to the most accurate outputs.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Disclaimer;