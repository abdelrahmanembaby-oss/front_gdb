import React, { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import BrandLoading from "../components/BrandLoading";

const AuthCallback: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { handleExternalAuth } = useAuth();
  const navigate = useNavigate();
  const finalizedRef = useRef(false);

  useEffect(() => {
    // 🚀 Clean Long-term Fix: Prevent multiple execution of the login callback
    // due to strict mode or React double-mounting effects.
    if (finalizedRef.current) return;

    const finalize = async () => {
      const access_token = searchParams.get("access_token");
      const refresh_token = searchParams.get("refresh_token");
      const expires_at = searchParams.get("expires_at");
      const refresh_expires_at = searchParams.get("refresh_expires_at");

      if (access_token && refresh_token) {
        finalizedRef.current = true;
        try {
          await handleExternalAuth({
            access_token,
            refresh_token,
            token_type: "bearer",
            expires_at: expires_at || "",
            refresh_expires_at: refresh_expires_at || "",
          });
          navigate("/", { replace: true });
        } catch (err) {
          console.error("Login finalization failed", err);
          navigate("/", { replace: true });
        }
      } else {
        console.error("Missing tokens in callback URL");
        navigate("/", { replace: true });
      }
    };

    finalize();
  }, [searchParams, handleExternalAuth, navigate]);

  return (
    <div className="h-screen w-screen bg-white">
      <BrandLoading />
    </div>
  );
};

export default AuthCallback;
