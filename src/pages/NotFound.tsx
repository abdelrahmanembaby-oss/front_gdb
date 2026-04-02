import { Button } from "@heroui/react";
import { FaHome, FaQuestionCircle } from "react-icons/fa";
import { useNavigate } from "react-router-dom";

export default function NotFound() {
    const navigate = useNavigate();

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
            <div className="max-w-md w-full text-center space-y-8 bg-white p-10 rounded-3xl shadow-xl border border-slate-100">
                <div className="flex justify-center text-blue-500">
                    <FaQuestionCircle className="text-8xl animate-pulse" />
                </div>
                
                <div className="space-y-3">
                    <h1 className="text-6xl font-black text-slate-800 font-raleway">404</h1>
                    <h2 className="text-2xl font-bold text-slate-700">Lost in Space?</h2>
                    <p className="text-slate-500">
                        The page you are looking for doesn't exist or has been moved to another coordinate.
                    </p>
                </div>

                <div className="pt-4">
                    <Button
                        color="primary"
                        size="lg"
                        radius="full"
                        className="font-bold shadow-lg shadow-blue-200 px-8"
                        startContent={<FaHome />}
                        onPress={() => navigate("/")}
                    >
                        Back to Base
                    </Button>
                </div>
            </div>
            
            <div className="mt-8 text-slate-400 text-sm font-medium">
                &copy; {new Date().getFullYear()} GriidAi &bull; Error Code: PAGE_NOT_FOUND
            </div>
        </div>
    );
}
