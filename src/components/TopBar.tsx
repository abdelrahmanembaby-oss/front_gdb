const TopBar = () => {
  return (
    <div className="flex justify-between items-center px-5 py-2 border-b border-gray-200">
      <div></div>
      <div className="flex gap-5 text-gray-700 cursor-pointer">
        <span>Help</span>
        <span>API 🔗</span>
      </div>
    </div>
  )
}

export default TopBar
