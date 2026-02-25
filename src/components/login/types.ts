export type LoginTab = "login" | "register" | "forgot" | "sessions";

export interface LoginFormData {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
}

export interface ActiveSession {
    id: string;
    ip_address?: string;
    user_agent?: string;
    device_name?: string;
    location_city?: string;
    location_country?: string;
    last_active_at: string;
}

