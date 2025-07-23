const Sidebar = () => {
  return (
    <div className="w-64 h-screen overflow-y-auto bg-white p-5 border-r border-gray-200 space-y-6">
      <div className="flex justify-center">
        <img
          src="/BrainGlobe.png"
          alt="Brain globe"
          className="h-9 w-9 object-contain"
        />
      </div>

      <hr className="my-5" />

      <p className="text-sm text-gray-600 font-semibold">History</p>
      <div className="space-y-2">
        <div className="bg-white px-4 py-2 rounded-md shadow-sm border text-sm w-full break-words">
          📎 Intersect the attached Raster Files
        </div>
        <div className="bg-white px-4 py-2 rounded-md shadow-sm border text-sm w-full break-words">
          🌥️ Process Cloud Masking
        </div>
        <div className="bg-white px-4 py-2 rounded-md shadow-sm border text-sm w-full break-words">
          🗺️ Map Matching
        </div>
      </div>

      <hr className="my-5" />

      <p className="text-sm text-gray-600 font-semibold">🔧 Research Tools</p>
      <div className="space-y-2">
        <div className="bg-white px-4 py-2 rounded-md shadow-sm border text-sm w-full break-words">
          📄 Extractor
        </div>
        <div className="bg-white px-4 py-2 rounded-md shadow-sm border text-sm w-full break-words">
          📘 Reader
        </div>
        <div className="bg-white px-4 py-2 rounded-md shadow-sm border text-sm w-full break-words">
          🖼️ Map Chat
        </div>
        <div className="bg-white px-4 py-2 rounded-md shadow-sm border text-sm w-full flex items-center justify-between">
          <span className="break-words">🌐 Map Generator</span>
          <span className="text-xs bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">BETA</span>
        </div>
        <div className="bg-white px-4 py-2 rounded-md shadow-sm border text-sm w-full break-words">
          🧪 More Beta Tools
        </div>
      </div>
    </div>
  );
};

export default Sidebar;
