// src/components/Sidebar.jsx
import React from "react";
import { useNavigate, useLocation } from "react-router-dom";

const Sidebar = ({ onNavigate, onClose }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = [
    { label: "Dashboard", path: "/dashboard", icon: "🏠" },
    { label: "Approve Signup", path: "/approve-signup", icon: "✅" },
    { label: "Employees List", path: "/employees-list", icon: "👥" },
    { label: "Add Employee", path: "/add-employee", icon: "➕" },
    { label: "Attendance", path: "/attendance", icon: "📅" },
    { label: "Leave Requests", path: "/leave-requests", icon: "📨" },
    { label: "Approve Leave", path: "/approve-leave", icon: "✅" },
    {label: "Add Payroll", path: "/add-payroll", icon: "🧾" },
    { label: "Payroll", path: "/payroll", icon: "💰" },
    { label: "Account Management", path: "/account-management", icon: "🔒" },
    { label: " Profile Settings", path: "/profile-settings", icon: "⚙️" },
  ];

  const handleNavigation = (path) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      navigate(path);
    }
  };

  const handleSignout = () => {
    console.log("Logging out user...");
    navigate("/login");
    if (onClose) onClose();
  };

  // helper to check if this item is active
  const isActive = (path) => location.pathname === path;

  return (
    <aside
      className="h-full w-64 flex flex-col border-r"
      style={{
        background: "rgba(15, 15, 35, 0.96)",
        borderColor: "rgba(0, 243, 255, 0.1)",
        backdropFilter: "blur(12px)",
      }}
    >
      {/* Brand / Logo Area + Close button */}
      <div
        className="px-6 py-5 border-b flex items-center justify-between"
        style={{ borderColor: "rgba(0, 243, 255, 0.1)" }}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-linear-to-r from-cyan-500 to-purple-600 flex items-center justify-center text-white font-bold">
            BI
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Bareera Intl.</h2>
            <p className="text-xs" style={{ color: "#6c6c9c" }}>
              HR Management
            </p>
          </div>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            className="ml-3 p-1.5 rounded-lg hover:bg-gray-800/60 transition-colors"
          >
            <span className="text-gray-400 text-lg leading-none">✕</span>
          </button>
        )}
      </div>

      {/* Menu Items */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {menuItems.map((item, index) => {
          const active = isActive(item.path);

          return (
            <button
              key={index}
              onClick={() => handleNavigation(item.path)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group text-left"
              style={{
                background: active
                  ? "linear-gradient(135deg, rgba(0,243,255,0.12), rgba(157,78,221,0.16))"
                  : "transparent",
                border: active
                  ? "1px solid rgba(0, 243, 255, 0.25)"
                  : "1px solid transparent",
              }}
            >
              <div
                className="w-9 h-9 flex items-center justify-center rounded-xl text-lg shrink-0 transition-transform group-hover:scale-110"
                style={{
                  background: active
                    ? "rgba(0, 243, 255, 0.18)"
                    : "rgba(0, 243, 255, 0.08)",
                  color: "#00f3ff",
                }}
              >
                {item.icon}
              </div>
              <span
                className={`text-white ${
                  active ? "text-cyan-300" : "group-hover:text-cyan-300"
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Footer / Sign Out */}
      <div
        className="px-4 py-4 border-t text-xs space-y-3"
        style={{ borderColor: "rgba(0, 243, 255, 0.1)" }}
      >
        <button
          onClick={handleSignout}
          className="w-full px-3 py-2 rounded-xl text-sm font-medium flex items-center justify-center gap-2 hover:bg-red-900/30 transition-colors border"
          style={{
            color: "#ff6b6b",
            borderColor: "rgba(255, 107, 107, 0.4)",
            background: "rgba(40, 10, 20, 0.6)",
          }}
        >
          <span>Log Out</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
