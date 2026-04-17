import React, { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import BrandLoading from "../components/BrandLoading";

const AuthCallback: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { exchangeGoogleTicket } = useAuth();
  const navigate = useNavigate();
  const finalizedRef = useRef(false);

  useEffect(() => {
    // 🚀 Clean Long-term Fix: Prevent multiple execution of the login callback
    // due to strict mode or React double-mounting effects.
    if (finalizedRef.current) return;

    const finalize = async () => {
      const ticket = searchParams.get("ticket");

      if (ticket) {
        finalizedRef.current = true;
        try {
          await exchangeGoogleTicket(ticket);
          navigate("/", { replace: true });
        } catch (err) {
          console.error("Login finalization failed", err);
          navigate("/", { replace: true });
        }
      } else {
        console.error("Missing OAuth ticket in callback URL");
        navigate("/", { replace: true });
      }
    };

    finalize();
  }, [searchParams, exchangeGoogleTicket, navigate]);

  return (
    <div className="h-screen w-screen bg-white">
      <BrandLoading />
    </div>
  );
};

export default AuthCallback;
