export type LoginTab = "login" | "register" | "forgot" | "sessions" | "referrals";

export interface ActiveSession {
    id: string;
    last_active_at: string;
    details: {
        ip?: string;
        user_agent?: string;
        device_name?: string;
        location?: {
            city?: string;
            region?: string;
            country?: string;
        };
    };
}
