import loadingGif from "../assets/images/griidai-loading.gif";

const BrandLoading = () => {
  return (
    <div className="w-full h-full flex justify-center items-center">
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

export default BrandLoading;
