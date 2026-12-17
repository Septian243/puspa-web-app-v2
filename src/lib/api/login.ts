/* eslint-disable @typescript-eslint/no-explicit-any */
import axiosInstance from "@/lib/axios";

export interface LoginPayload {
  identifier: string;
  password: string;
}

export interface LoginResponse {
  user_id: string;
  username: string;
  email: string;
  token: string;
  tokenType: string;
  role: string;
  menus?: string[];
  permissions?: string[];
}

export interface LoginErrorResponse {
  identifier?: string[];
  password?: string[];
  general?: string;
  message?: string[];
  needsEmailVerification?: boolean;
  verificationUserId?: string;
  verificationEmail?: string;
}

export const login = async (payload: LoginPayload): Promise<LoginResponse> => {
  try {
    const res = await axiosInstance.post("/auth/login", payload);

    if (!res.data?.success) {
      throw res.data;
    }

    const { user_id, username, email, token, tokenType, role, menus, permissions } = res.data.data;

    // Simpan ke localStorage agar bisa digunakan di halaman lain
    localStorage.setItem("token", token);
    localStorage.setItem("tokenType", tokenType);
    localStorage.setItem("role", role);
    localStorage.setItem("username", username);
    localStorage.setItem("email", email);
    localStorage.setItem("user_id", user_id);
    if (menus) {
      localStorage.setItem("user_menus", JSON.stringify(menus));
    }
    if (permissions) {
      localStorage.setItem("user_permissions", JSON.stringify(permissions));
    }

    return { user_id, username, email, token, tokenType, role, menus, permissions };
  } catch (err: any) {
    const errorData = err.response?.data;
    const errors = errorData?.errors;

    // Ekstrak pesan utama dari backend
    const serverMessage =
      (Array.isArray(errors?.message) ? errors.message[0] : errors?.message) ||
      errorData?.message ||
      err.message;

    // 1. Akun orangtua belum verifikasi email (HTTP 403)
    if (err.response?.status === 403 && errorData?.errors?.needs_email_verification) {
      throw {
        general:
          errorData.message ||
          "Akun Anda belum aktif, silahkan verifikasi email anda terlebih dahulu.",
        needsEmailVerification: true,
        verificationUserId: errorData.errors.user_id,
        verificationEmail: errorData.errors.email,
      };
    }

    // 2. Validasi spesifik field dari backend (HTTP 422: identifier / password)
    if (errors && (errors.identifier || errors.password)) {
      throw {
        identifier: errors.identifier,
        password: errors.password,
        general: errors.identifier || errors.password ? undefined : serverMessage,
      };
    }

    // 3. Kredensial salah atau akun belum aktif (HTTP 401)
    if (err.response?.status === 401) {
      throw {
        general:
          serverMessage &&
          serverMessage !== "Unauthorized" &&
          serverMessage !== "Unauthenticated"
            ? serverMessage
            : "Username atau email dan password tidak cocok.",
      };
    }

    // 4. Terlalu banyak percobaan login (HTTP 429)
    if (err.response?.status === 429) {
      throw {
        general:
          serverMessage || "Terlalu banyak percobaan login. Silakan tunggu 1 menit.",
      };
    }

    // 4. Fallback error lainnya
    throw {
      general:
        serverMessage || "Terjadi kesalahan saat masuk ke akun.",
    };
  }
};
