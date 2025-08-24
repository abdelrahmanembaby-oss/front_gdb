
const Disclaimer = () => {
    return (
        <div className="mt-10 flex flex-wrap justify-center gap-6 max-w-5xl mx-auto w-full">
            <div className="w-72 p-5 bg-white border border-gray-200 rounded-lg shadow-sm text-left">
                <h4 className="font-semibold text-sm flex items-center gap-2">
                    🌍 Search Datasets
                </h4>
                <p className="text-sm mt-1 text-gray-600">
                    Satellite imagery and .csv files
                </p>
            </div>
            <div className="w-72 p-5 bg-white border border-gray-200 rounded-lg shadow-sm text-left">
                <h4 className="font-semibold text-sm flex items-center gap-2">
                    ⭐ Capabilities
                </h4>
                <p className="text-sm mt-1 text-gray-600">
                    Remembers what user said earlier in the conversation
                </p>
            </div>
            <div className="w-72 p-5 bg-white border border-gray-200 rounded-lg shadow-sm text-left">
                <h4 className="font-semibent text-sm flex items-center gap-2">
                    ⚠️ Limitations
                </h4>
                <p className="text-sm mt-1 text-gray-600">
                    May occasionally generate incorrect information
                </p>
            </div>
        </div>
    )
}

export default Disclaimer
