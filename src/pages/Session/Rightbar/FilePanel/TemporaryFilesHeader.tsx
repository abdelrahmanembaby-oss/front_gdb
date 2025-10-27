import { Popover, PopoverContent, PopoverTrigger } from "@heroui/react";
import { useEffect, useState } from "react";
import { FiInfo } from "react-icons/fi";

export default function TemporaryFilesHeader() {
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

            setTimeLeft(`${hours}h ${minutes}m`);
        };

        updateTimeLeft();
        const timer = setInterval(updateTimeLeft, 60000);
        return () => clearInterval(timer);
    }, []);

    return (
        <div className="flex items-center gap-2 mb-2">
            <h3 className="text-sm font-semibold text-gray-700">Temporary Files</h3>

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
                        <p className="text-xs text-gray-600">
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
