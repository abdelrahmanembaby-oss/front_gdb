import loadingGif from "../assets/images/griidai-loading.gif";

const LoadingOverlay = () => {
  return (
    <div className="z-50 fixed inset-0 flex justify-center items-center pointer-events-none bg-white/50 backdrop-blur-sm">
      <div className="h-16 w-16">
        <img
          className="h-full w-full object-contain"
          src={loadingGif}
          alt="Loading..."
        />
      </div>
    </div>
  );
};

export default LoadingOverlay;
