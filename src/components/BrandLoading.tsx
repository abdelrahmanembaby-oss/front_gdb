import loadingGif from "../assets/images/techgx-loading.gif";

const BrandLoading = () => {
  return (
    <div className="h-6">
      <img
        className="h-full w-full object-contain"
        src={loadingGif}
        alt="Loading..."
      />
    </div>
  );
};

export default BrandLoading;
