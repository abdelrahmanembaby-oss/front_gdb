import loadingGif from "../assets/images/techgx-loading.gif";

const LoadingOverlay = () => {
  return (
    <div className="z-20 absolute inset-0 flex justify-center items-center pointer-events-none">
      <div className="h-12">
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
