export type LoginTab = "login" | "register" | "forgot" | "sessions";

export interface LoginFormData {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
}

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

