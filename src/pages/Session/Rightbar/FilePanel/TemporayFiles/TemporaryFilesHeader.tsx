import {
  addToast,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@heroui/react";
import { useEffect, useState } from "react";
import { FiInfo } from "react-icons/fi";

interface TemporaryFilesHeaderProps {
  hasTemporaryItems: boolean;
}

export default function TemporaryFilesHeader({
  hasTemporaryItems,
}: TemporaryFilesHeaderProps) {
  const [timeLeft, setTimeLeft] = useState<string>("");

  useEffect(() => {
    const updateTimeLeft = () => {
      const now = new Date();
      const estNow = new Date(
        now.toLocaleString("en-US", { timeZone: "America/New_York" })
      );

      // Midnight EST
      const midnightEST = new Date(estNow);
      midnightEST.setHours(24, 0, 0, 0);

      const diffMs = midnightEST.getTime() - estNow.getTime();
      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const minutes = Math.floor((diffMs / (1000 * 60)) % 60);
      const totalMinutes = hours * 60 + minutes;

      setTimeLeft(`${hours}h ${minutes}m`);

      if (!hasTemporaryItems) {
        return;
      }

      // --- Session-based one-time toast logic ---
      const today = estNow.toLocaleDateString("en-US", {
        timeZone: "America/New_York",
      });

      const shown30 = sessionStorage.getItem("shown30_date") === today;
      const shown15 = sessionStorage.getItem("shown15_date") === today;

      // Format time dynamically for toast display
      const timeText =
        totalMinutes >= 60
          ? `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`
          : `${totalMinutes}m`;

      // Show when ≤ 30min left but >15min (only once per day)
      if (totalMinutes <= 30 && totalMinutes > 15 && !shown30) {
        addToast({
          title: "Temporary Files Expiring Soon",
          description: `⚠️ Temporary files will be deleted in ${timeText} (US/Eastern). Make them permanent to keep them.`,
          color: "danger",
          timeout: 10000,
        });
        sessionStorage.setItem("shown30_date", today);
      }

      // Show when ≤ 15min left (only once per day)
      if (totalMinutes <= 15 && !shown15) {
        addToast({
          title: "Temporary Files Deletion Imminent",
          description: `⚠️ Temporary files will be deleted in ${timeText} (US/Eastern). Save or make them permanent now.`,
          color: "danger",
          timeout: 10000,
        });
        sessionStorage.setItem("shown15_date", today);
      }
    };

    // Run immediately and then every minute
    updateTimeLeft();
    const timer = setInterval(updateTimeLeft, 60_000);
    return () => clearInterval(timer);
  }, [hasTemporaryItems]);

  return (
    <div className="flex items-center gap-2 mb-2">
      <h3 className="text-sm font-semibold text-[#2C798C]">Temporary Files</h3>


      <Popover placement="right">
        <PopoverTrigger>
          <button
            type="button"
            className="cursor-pointer text-gray-500 hover:text-gray-700"
            aria-label="Temporary files info"
          >
            <FiInfo size={14} />
          </button>
        </PopoverTrigger>
        <PopoverContent>
          <div className="px-2 py-1 max-w-[260px]">
            <p className="text-sm font-medium mb-1">Temporary Files Info</p>
            <p className="text-xs text-red-600">
              Temporary files are deleted every day at midnight (US/Eastern).
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Time left: <span className="font-semibold">{timeLeft}</span>
            </p>
            <p className="text-xs text-gray-600 mt-2">
              If needed, make them{" "}
              <span className="font-semibold">permanent</span> to avoid losing
              files.
            </p>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
