"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import axiosInstance from "@/lib/axios";
import {
  LayoutGrid,
  Settings,
  LogOut,
  Users,
  ChevronDown,
  UserCog,
  UserSquare2,
  CalendarDays,
  ClipboardList,
  FileCheck,
  User,
  Lock,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CalendarCheck,
  ClipboardCheck,
  Wallet,
  ArchiveRestore,
  School
} from "lucide-react";
import { useSidebar } from "@/context/SidebarContext";

interface MenuItem {
  name: string;
  href: string;
  icon?: React.ElementType;
  dropdown?: { name: string; href: string; icon?: React.ElementType }[];
}

interface MenuGroup {
  section: string | null;
  items: MenuItem[];
}

export const baseMenu: MenuGroup[] = [
  {
    section: null,
    items: [{ name: "Dashboard", href: "/admin/dashboard", icon: LayoutGrid }],
  },
  {
    section: "Manajemen Data",
    items: [
      { name: "Admin", href: "/admin/data_admin", icon: UserCog },
      { name: "Terapis", href: "/admin/data_terapis", icon: UserSquare2 },
      { name: "Sekolah", href: "/admin/data_sekolah", icon: School },
      { name: "Pasien / Anak", href: "/admin/data_pasien", icon: Users },
      {
        name: "Jadwal",
        href: "/admin/jadwal",
        icon: CalendarDays,
        dropdown: [
          {
            name: "Observasi",
            href: "/admin/jadwal_observasi",
            icon: ClipboardList,
          },
          { name: "Asesmen", href: "/admin/jadwal_asesmen", icon: FileCheck },
          { name: "Terapi", href: "/admin/jadwal_terapi", icon: CalendarCheck },
        ],
      },
      { name: "Presensi", href: "/admin/presensi", icon: ClipboardCheck },
      { name: "Laporan SOAP", href: "/admin/unduh-soap", icon: ArchiveRestore },
      { name: "Keuangan", href: "/admin/keuangan", icon: Wallet },
    ],
  },
  {
    section: "Kelola Akun",
    items: [
      {
        name: "Pengaturan",
        href: "/admin/pengaturan",
        icon: Settings,
        dropdown: [
          { name: "Ubah Profile", href: "/admin/profile_admin", icon: User },
          { name: "Ubah Password", href: "/admin/ubah_password", icon: Lock },
        ],
      },
      { name: "Log Out", href: "/auth/login", icon: LogOut },
    ],
  },
];

interface SidebarAdminProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SidebarAdmin({ isOpen, onClose }: SidebarAdminProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [allowedMenus, setAllowedMenus] = useState<string[] | null>(null);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const { isCollapsed, toggleSidebar } = useSidebar();

  const [mounted, setMounted] = useState(false);
  const [windowWidth, setWindowWidth] = useState(
    typeof window !== "undefined" ? window.innerWidth : 1200
  );

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const handleLogout = () => {
    localStorage.clear();
    router.push("/auth/login");
    setShowLogoutModal(false);
  };

  const fetchPermissions = useCallback(async () => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      const res = await axiosInstance.get("/auth/me/permissions");
      if (res.data?.data) {
        const { menus, permissions, roles } = res.data.data;
        if (menus && Array.isArray(menus)) {
          setAllowedMenus(menus);
          localStorage.setItem("user_menus", JSON.stringify(menus));
        }
        if (permissions && Array.isArray(permissions)) {
          localStorage.setItem("user_permissions", JSON.stringify(permissions));
        }
        if (roles && Array.isArray(roles) && roles.length > 0) {
          setRole(roles[0]);
          localStorage.setItem("role", roles[0]);
        }
      }
    } catch (err) {
      console.warn("[Sidebar] fetchPermissions failed:", err);
      // Jika 401 (token expired/invalid), hapus stale menus agar tidak menampilkan menu yang seharusnya tidak diizinkan
      if (
        err &&
        typeof err === "object" &&
        "response" in err &&
        (err as { response?: { status?: number } }).response?.status === 401
      ) {
        localStorage.removeItem("user_menus");
        setAllowedMenus(null);
      }
    }
  }, []);

  const fetchPermissionsRef = useRef(fetchPermissions);
  useEffect(() => {
    fetchPermissionsRef.current = fetchPermissions;
  });

  useEffect(() => {
    const currentRole = localStorage.getItem("role");
    if (currentRole) setRole(currentRole);
    setMounted(true);
    setWindowWidth(window.innerWidth);

    const storedMenus = localStorage.getItem("user_menus");
    if (storedMenus) {
      try {
        setAllowedMenus(JSON.parse(storedMenus));
      } catch (e) {
        console.error("Failed to parse user_menus", e);
      }
    }

    // Refresh immediately on mount
    fetchPermissions();

    // 1. Cross-tab BroadcastChannel listener
    let channel: BroadcastChannel | null = null;
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      channel = new BroadcastChannel("puspa_rbac");
      channel.onmessage = (event) => {
        if (event.data?.type === "PERMISSIONS_UPDATED") {
          fetchPermissions();
        }
      };
    }

    // 2. Custom local event listener
    const handleLocalUpdate = () => {
      fetchPermissions();
    };
    window.addEventListener("puspa_rbac_updated", handleLocalUpdate);

    // 3. Tab focus listener: instantly refresh when switching to this tab
    const handleFocus = () => {
      const stored = localStorage.getItem("user_menus");
      if (stored) {
        try {
          setAllowedMenus(JSON.parse(stored));
        } catch {}
      }
      fetchPermissions();
    };
    window.addEventListener("focus", handleFocus);

    // 4. Storage event across tabs
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "user_menus" && e.newValue) {
        try {
          setAllowedMenus(JSON.parse(e.newValue));
        } catch {}
      }
    };
    window.addEventListener("storage", handleStorage);

    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", handleResize);

    return () => {
      channel?.close();
      window.removeEventListener("puspa_rbac_updated", handleLocalUpdate);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("resize", handleResize);
    };
  }, [fetchPermissions]);

  // Close sidebar on path change (mobile) & refresh permissions on navigation
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      onCloseRef.current();
    }
    fetchPermissionsRef.current();
  }, [pathname]);

  const toggleDropdown = (name: string) => {
    setOpenDropdown((prev) => (prev === name ? null : name));
  };

  const menu = useMemo<MenuGroup[]>(() => {
    // If owner or manager, show all menus
    if (role === "owner" || role === "manager") {
      return baseMenu;
    }

    // For admin: if allowedMenus is not yet loaded, NEVER show baseMenu (all 12 menus)!
    // Instead show safe mandatory menu only: Dashboard, Pengaturan, Log Out.
    if (!allowedMenus || !Array.isArray(allowedMenus)) {
      const fallbackMenu: MenuGroup[] = [
        {
          section: null,
          items: [{ name: "Dashboard", href: "/admin/dashboard", icon: LayoutGrid }],
        },
        {
          section: "Kelola Akun",
          items: [
            {
              name: "Pengaturan",
              href: "/admin/pengaturan",
              icon: Settings,
              dropdown: [
                { name: "Ubah Profile", href: "/admin/profile_admin", icon: User },
                { name: "Ubah Password", href: "/admin/ubah_password", icon: Lock },
              ],
            },
            { name: "Log Out", href: "/auth/login", icon: LogOut },
          ],
        },
      ];
      return fallbackMenu;
    }

    const isAllowed = (id: string) => allowedMenus.includes(id);

    return baseMenu
      .map((group) => {
        const filteredItems = group.items
          .map((item) => {
            // Check dropdown items first
            if (item.dropdown && item.dropdown.length > 0) {
              const filteredDropdown = item.dropdown.filter((sub) => {
                const subId =
                  sub.name === "Observasi"
                    ? "observasi"
                    : sub.name === "Asesmen"
                    ? "asesmen"
                    : sub.name === "Terapi"
                    ? "terapi_menu"
                    : sub.name === "Ubah Profile"
                    ? "ubah_profile"
                    : sub.name === "Ubah Password"
                    ? "ubah_password"
                    : "";
                return subId ? isAllowed(subId) : true;
              });

              if (filteredDropdown.length === 0) {
                return null;
              }

              return {
                ...item,
                dropdown: filteredDropdown,
              };
            }

            // Leaf items
            const menuId =
              item.name === "Dashboard"
                ? "dashboard"
                : item.name === "Admin"
                ? "admin"
                : item.name === "Terapis"
                ? "terapis_show"
                : item.name === "Sekolah"
                ? "sekolah_show"
                : item.name === "Pasien / Anak"
                ? "pasien_anak"
                : item.name === "Presensi"
                ? "presensi"
                : item.name === "Laporan SOAP"
                ? "laporan_soap"
                : item.name === "Keuangan"
                ? "keuangan"
                : item.name === "Log Out"
                ? "logout"
                : "";

            if (menuId === "logout") return item;
            if (!menuId) return null; // menu tidak dikenali → sembunyikan
            return isAllowed(menuId) ? item : null;
          })
          .filter(Boolean) as MenuItem[];

        return {
          ...group,
          items: filteredItems,
        };
      })
      .filter((group) => group.items.length > 0);
  }, [role, allowedMenus]);

  return (
    <>
      {/* Backdrop for mobile */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1E5C58]/30 backdrop-blur-sm z-40 md:hidden"
          />
        )}
      </AnimatePresence>

      <motion.aside
        initial={false}
        animate={{
          x: mounted && windowWidth < 768 ? (isOpen ? 0 : -300) : 0,
        }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className={`fixed md:sticky top-0 left-0 h-screen w-64 shrink-0 bg-white/95 backdrop-blur-xl flex flex-col font-medium border-r border-teal-50 shadow-[2px_0_24px_rgba(0,0,0,0.02)] z-50 md:z-40 overflow-y-auto`}
      >
        {/* Scrollable Handle Customization */}
        <style
          dangerouslySetInnerHTML={{
            __html: `
        .sidebar-scroll::-webkit-scrollbar { width: 4px; }
        .sidebar-scroll::-webkit-scrollbar-track { background: transparent; }
        .sidebar-scroll::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
        .sidebar-scroll::-webkit-scrollbar-thumb:hover { background: #cbd5e1; }
      `,
          }}
        />

        {/* Header / Logo */}
        <div className="relative flex items-center justify-between h-24 px-6 border-b border-gray-100 shrink-0">
          <div className="sidebar-logo-wide">
            <Link
              href="/admin/dashboard"
              className="transition-transform duration-300 hover:scale-105"
            >
              <Image
                src="/logo.png"
                alt="Logo Puspa"
                width={120}
                height={32}
                priority
                className="object-contain"
              />
            </Link>
          </div>
          <div className="justify-center hidden w-full sidebar-logo-mini">
            <Image
              src="/favicon.ico"
              alt="Logo"
              width={28}
              height={28}
              priority
              className="object-contain"
            />
          </div>
          <button
            onClick={toggleSidebar}
            className={`text-[#2B7A75] hover:bg-[#2B7A75]/10 p-1.5 rounded-lg transition-colors cursor-pointer ${isCollapsed ? "mx-auto" : ""}`}
            title={isCollapsed ? "Tampilkan Menu" : "Sembunyikan Menu"}
          >
            {isCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>

        <nav className="flex-1 px-4 py-8 overflow-y-auto space-y-7 sidebar-scroll" suppressHydrationWarning>
          {!mounted ? (
            <div className="flex flex-col gap-3 px-1 animate-pulse">
              <div className="h-10 bg-teal-50/70 rounded-xl w-full" />
              <div className="h-3 bg-teal-50/50 rounded w-20 mt-4 mb-1 px-3" />
              <div className="h-10 bg-teal-50/70 rounded-xl w-full" />
              <div className="h-10 bg-teal-50/70 rounded-xl w-full" />
              <div className="h-3 bg-teal-50/50 rounded w-24 mt-4 mb-1 px-3" />
              <div className="h-10 bg-teal-50/70 rounded-xl w-full" />
            </div>
          ) : (
            menu.map((group, idx) => (
              <div key={idx} className="flex flex-col gap-1.5">
                {group.section && (
                  <p className="sidebar-section-title text-[11px] font-bold tracking-wider uppercase mb-1 px-3 text-[#2B7A75]/60">
                    {group.section}
                  </p>
                )}

              {group.items.map((item, i) => {
                const isParentActive =
                  pathname === item.href ||
                  pathname.startsWith(item.href + "/");

                const isChildActive =
                  item.dropdown?.some(
                    (sub) =>
                      pathname === sub.href ||
                      pathname.startsWith(sub.href + "/"),
                  ) ?? false;

                if (item.dropdown) {
                  const isOpen =
                    openDropdown === item.name ||
                    isChildActive ||
                    isParentActive;

                  return (
                    <div key={i} className="relative flex flex-col group/menu">
                      <button
                        onClick={() => {
                          if (!isCollapsed) {
                            toggleDropdown(item.name);
                          }
                        }}
                        className={`w-full flex justify-between items-center px-3.5 py-3 rounded-xl transition-all duration-300 group
                        ${isCollapsed
                            ? (isChildActive
                              ? "bg-[#2B7A75] text-white shadow-md shadow-teal-500/20"
                              : "text-gray-600 hover:bg-[#F4F9F8] hover:text-[#2B7A75]")
                            : ((isOpen || isChildActive)
                              ? "bg-[#F4F9F8] text-[#1E5C58]"
                              : "text-gray-600 hover:bg-[#F4F9F8] hover:text-[#2B7A75]")
                          }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`p-1.5 rounded-lg transition-colors duration-300 ${isCollapsed
                              ? (isChildActive
                                ? "text-white bg-transparent"
                                : "text-gray-400 group-hover:text-[#2B7A75] bg-transparent")
                              : ((isOpen || isChildActive)
                                ? "bg-[#2B7A75]/10 text-[#2B7A75]"
                                : "text-gray-400 group-hover:bg-[#2B7A75]/10 group-hover:text-[#2B7A75]")
                              }`}
                          >
                            {item.icon && (
                              <item.icon size={18} strokeWidth={2.5} />
                            )}
                          </div>
                          <span
                            className="text-sm font-bold sidebar-text"
                          >
                            {item.name}
                          </span>
                        </div>
                        <ChevronDown
                          size={16}
                          strokeWidth={3}
                          className={`sidebar-chevron transition-transform duration-300 text-gray-400 group-hover:text-[#2B7A75] ${isOpen ? "rotate-180 text-[#2B7A75]" : ""}`}
                        />
                      </button>

                      <AnimatePresence>
                        {isOpen && !isCollapsed && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.2, ease: "easeInOut" }}
                            className="overflow-hidden sidebar-text"
                          >
                            <div className="ml-10 mt-1 space-y-1 relative before:absolute before:inset-y-0 before:left-[-14px] before:w-px before:bg-gray-200">
                              {item.dropdown.map((sub, j) => {
                                const isSubActive =
                                  pathname === sub.href ||
                                  pathname.startsWith(sub.href + "/");

                                return (
                                  <Link
                                    key={j}
                                    href={sub.href}
                                    className={`relative flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13.5px] transition-all duration-300
                                    ${isSubActive
                                        ? "text-[#1E5C58] bg-[#F4F9F8] font-bold before:absolute before:left-[-15px] before:w-[3px] before:h-5 before:bg-[#2B7A75] before:rounded-r-full"
                                        : "text-gray-500 hover:text-[#2B7A75] hover:bg-gray-50 font-medium"
                                      }`}
                                  >
                                    {sub.icon && (
                                      <sub.icon
                                        size={15}
                                        strokeWidth={2.5}
                                        className={
                                          isSubActive
                                            ? "text-[#2B7A75]"
                                            : "opacity-60"
                                        }
                                      />
                                    )}
                                    <span>{sub.name}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Floating Submenu for Collapsed State */}
                      <div className="absolute left-full top-0 ml-2 hidden group-hover/menu:block sidebar-collapsed-submenu bg-white shadow-xl border border-teal-50 rounded-xl p-2 min-w-[200px] z-50 space-y-1">
                        <div className="px-3 py-1 text-xs font-bold text-[#2B7A75]/60 border-b border-gray-100 mb-1">
                          {item.name}
                        </div>
                        {item.dropdown.map((sub, j) => {
                          const isSubActive =
                            pathname === sub.href ||
                            pathname.startsWith(sub.href + "/");

                          return (
                            <Link
                              key={j}
                              href={sub.href}
                              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13.5px] transition-all duration-300 ${isSubActive
                                ? "text-[#1E5C58] bg-[#F4F9F8] font-bold"
                                : "text-gray-500 hover:text-[#2B7A75] hover:bg-gray-50 font-medium"
                                }`}
                            >
                              {sub.icon && (
                                <sub.icon
                                  size={15}
                                  strokeWidth={2.5}
                                  className={isSubActive ? "text-[#2B7A75]" : "opacity-60"}
                                />
                              )}
                              <span>{sub.name}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                // Normal Link
                const isLogout = item.name === "Log Out";

                if (isLogout) {
                  return (
                    <button
                      key={i}
                      onClick={() => setShowLogoutModal(true)}
                      className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all duration-300 group text-red-500 hover:bg-red-50 hover:text-red-600 mt-4 cursor-pointer`}
                    >
                      <div
                        className={`p-1.5 rounded-lg transition-colors duration-300 ${isCollapsed
                          ? "text-gray-400 group-hover:text-red-600 bg-transparent"
                          : "group-hover:bg-red-100/50 text-gray-400"
                          }`}
                      >
                        {item.icon && <item.icon size={18} strokeWidth={2.5} />}
                      </div>
                      <span className="text-sm font-bold sidebar-text">
                        {item.name}
                      </span>
                    </button>
                  );
                }

                return (
                  <Link
                    key={i}
                    href={item.href}
                    onClick={() => setOpenDropdown(null)}
                    className={`flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all duration-300 group
                    ${isParentActive
                        ? "bg-[#2B7A75] text-white shadow-md shadow-teal-500/20"
                        : "text-gray-600 hover:bg-[#F4F9F8] hover:text-[#2B7A75]"
                      }`}
                  >
                    <div
                      className={`p-1.5 rounded-lg transition-colors duration-300 
                    ${isParentActive
                          ? (isCollapsed ? "text-white bg-transparent" : "bg-white/20 text-white")
                          : `text-gray-400 ${isCollapsed ? "group-hover:text-[#2B7A75]" : "group-hover:bg-[#2B7A75]/10 group-hover:text-[#2B7A75]"}`
                        }`}
                    >
                      {item.icon && <item.icon size={18} strokeWidth={2.5} />}
                    </div>
                    <span
                      className="text-sm font-bold sidebar-text"
                    >
                      {item.name}
                    </span>
                  </Link>
                );
              })}
            </div>
          ))
        )}
      </nav>

        {/* Small footer branding in sidebar */}
        <div className="flex items-center justify-center gap-2 p-4 border-t border-gray-100">
          <div className="w-1.5 h-1.5 rounded-full bg-[#1E5C58]"></div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
            Puspa Admin v1.0
          </p>
          <div className="w-1.5 h-1.5 rounded-full bg-[#1E5C58]"></div>
        </div>
      </motion.aside>

      {/* Logout Confirmation Modal */}
      <AnimatePresence>
        {showLogoutModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/20 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-sm overflow-hidden bg-white shadow-2xl rounded-3xl shadow-teal-900/10"
            >
              <div className="p-8 text-center">
                <div className="relative flex items-center justify-center w-20 h-20 mx-auto mb-6 rounded-full bg-red-50">
                  <motion.div
                    animate={{ scale: [1, 1.1, 1] }}
                    transition={{ repeat: Infinity, duration: 2 }}
                    className="absolute inset-0 scale-125 rounded-full bg-red-100/50 opacity-20"
                  />
                  <AlertTriangle className="w-10 h-10 text-red-500" />
                </div>

                <h3 className="text-xl font-extrabold text-[#1E5C58] mb-2 tracking-tight">
                  Konfirmasi Logout
                </h3>
                <p className="px-4 mb-8 text-sm font-medium leading-relaxed text-gray-500">
                  Apakah Anda yakin ingin keluar dari sistem? Anda harus login
                  kembali untuk mengakses data.
                </p>

                <div className="flex flex-col gap-3">
                  <button
                    onClick={handleLogout}
                    className="cursor-pointer w-full py-3.5 bg-red-500 hover:bg-red-600 text-white rounded-2xl font-bold text-sm transition-all shadow-md shadow-red-500/20 active:scale-95"
                  >
                    Ya, Keluar Sekarang
                  </button>
                  <button
                    onClick={() => setShowLogoutModal(false)}
                    className="cursor-pointer w-full py-3.5 bg-gray-50 hover:bg-gray-100 text-gray-700 rounded-2xl font-bold text-sm transition-all border border-gray-100 active:scale-95"
                  >
                    Batal
                  </button>
                </div>
              </div>

              {/* Decorative line */}
              <div className="h-1.5 w-full bg-linear-to-r from-red-500/10 via-red-500 to-red-500/10" />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
