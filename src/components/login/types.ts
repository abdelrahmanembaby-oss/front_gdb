export type LoginTab = "login" | "register" | "forgot";

export interface LoginFormData {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
}

