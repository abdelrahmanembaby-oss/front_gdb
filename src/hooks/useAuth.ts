import { useContext } from "react";
import { AuthContext, type AuthContextShape } from "../context/AuthContext";

export const useAuth = (): AuthContextShape => {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth must be used within AuthProvider");
    return ctx;
};
