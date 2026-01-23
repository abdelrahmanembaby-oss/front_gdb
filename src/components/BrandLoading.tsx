import loadingGif from "../assets/images/griidai-loading.gif";

const BrandLoading = () => {
  return (
    <div className="w-full h-full">
      <img
        className="h-full w-full object-contain"
        src={loadingGif}
        alt="Loading..."
      />
    </div>
  );
};

export default BrandLoading;
