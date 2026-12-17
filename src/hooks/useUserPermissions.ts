"use client";

import { useState, useEffect, useCallback } from "react";

export function useUserPermissions() {
  const [role, setRole] = useState<string>("");
  const [permissions, setPermissions] = useState<string[] | null>(null);

  const syncFromStorage = useCallback(() => {
    if (typeof window === "undefined") return;
    setRole((localStorage.getItem("role") || "").toLowerCase());
    const raw = localStorage.getItem("user_permissions");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setPermissions(parsed);
        }
      } catch {
        setPermissions(null);
      }
    }
  }, []);

  useEffect(() => {
    syncFromStorage();

    let channel: BroadcastChannel | null = null;
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      channel = new BroadcastChannel("puspa_rbac");
      channel.onmessage = () => syncFromStorage();
    }

    window.addEventListener("puspa_rbac_updated", syncFromStorage);
    window.addEventListener("storage", syncFromStorage);
    window.addEventListener("focus", syncFromStorage);

    return () => {
      channel?.close();
      window.removeEventListener("puspa_rbac_updated", syncFromStorage);
      window.removeEventListener("storage", syncFromStorage);
      window.removeEventListener("focus", syncFromStorage);
    };
  }, [syncFromStorage]);

  const hasPermission = useCallback(
    (perm: string): boolean => {
      if (role === "owner" || role === "manager") return true;
      if (!permissions) return false;
      return permissions.includes(perm);
    },
    [role, permissions]
  );

  return { role, permissions, hasPermission };
}
