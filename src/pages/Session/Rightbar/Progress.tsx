interface ProgressProps {
  progress: number | null;
  processingMessage?: string;
}

const Progress = ({ progress, processingMessage }: ProgressProps) => {
  const radius = 35;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="flex flex-col items-center justify-center space-y-4 py-8">
      <div className="relative">
        {progress !== null ? (
          <div className="relative w-32 h-32">
            <svg
              className="w-32 h-32 transform -rotate-90"
              viewBox="0 0 100 100"
            >
              <circle
                cx="50"
                cy="50"
                r={radius}
                stroke="#e5e7eb"
                strokeWidth="8"
                fill="none"
              />
              <circle
                cx="50"
                cy="50"
                r={radius}
                stroke="#3b82f6"
                strokeWidth="8"
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${
                  (progress / 100) * circumference
                } ${circumference}`}
                className="transition-all duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-xl font-bold text-blue-600">
                {Math.round(progress)}%
              </span>
            </div>
          </div>
        ) : (
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
        )}
      </div>
      <div className="text-center space-y-2">
        <p className="text-sm font-medium text-gray-700">
          {processingMessage || "Converting file..."}
        </p>
        <p className="text-xs text-gray-500">
          This may take a while for large files
        </p>
      </div>
    </div>
  );
};

export default Progress;
