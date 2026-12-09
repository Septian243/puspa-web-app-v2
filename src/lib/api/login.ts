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
    if (err.response?.status === 401) {
      throw {
        general:
          err.response?.data?.errors?.message?.[0] ||
          err.response?.data?.message ||
          "Username atau password salah.",
      };
    }

    if (err.response?.status === 403 && err.response?.data?.errors?.needs_email_verification) {
      const data = err.response.data;
      throw {
        general: data.message || "Akun Anda belum aktif, silahkan verifikasi email anda terlebih dahulu.",
        needsEmailVerification: true,
        verificationUserId: data.errors.user_id,
        verificationEmail: data.errors.email,
      };
    }

    if (err.response?.status === 422 && err.response?.data?.errors) {
      throw err.response.data.errors;
    }

    if (err.response?.data?.errors) {
      throw err.response.data.errors;
    }

    if (err.errors) {
      throw err.errors;
    }

    throw { general: err.response?.data?.message || err.message || "Terjadi kesalahan login." };
  }
};
