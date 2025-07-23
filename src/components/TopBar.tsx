import React from 'react';

const TopBar: React.FC = () => {
  return (
    <div className="flex justify-between items-center px-5 py-3 border-b border-gray-200 bg-white">
      <div className="flex items-center space-x-[0px]">

        <img
          src="/GriidAiLogo.png"
          alt="GriidAi Logo"
          className="h-12 object-contain"
        />
      </div>

      <div className="flex gap-5 text-gray-700 cursor-pointer text-sm">
        <span>Help</span>
        <span>API 🔗</span>
      </div>
    </div>
  );
};

export default TopBar;
