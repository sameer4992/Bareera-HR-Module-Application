// src/components/Dashboard.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import { databases, Query } from "../lib/appwrite";
import { useCurrentUser } from "../hooks/useCurrentUser";

// ======== ENV VALUES ========
const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const USERS_COL = import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID;
const ATTENDANCE_COL = import.meta.env.VITE_APPWRITE_ATTENDANCE_COLLECTION_ID;
const LEAVE_COL = import.meta.env.VITE_APPWRITE_LEAVEREQUESTS_COLLECTION_ID;
const PAYROLL_COL = import.meta.env.VITE_APPWRITE_PAYROLL_COLLECTION_ID;
const ACTIVITIES_COL = "activities";

const Dashboard = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const { profile } = useCurrentUser();
  const [loading, setLoading] = useState(true);

  // ======== REAL DATA STATES ========
  const [statsData, setStatsData] = useState({
    totalEmployees: 0,
    presentToday: 0,
    absentToday: 0,
    pendingLeaveRequests: 0,
    approvedLeaves: 0,
    rejectedLeaves: 0,
    payrollPending: 0,
    payrollProcessed: 0,
    onLeaveToday: 0
  });

  const [recentActivities, setRecentActivities] = useState([]);
  const [nextPayrollDate, setNextPayrollDate] = useState('');

  // Calculate next payroll date (every 15th of month)
  const calculateNextPayrollDate = () => {
    const today = new Date();
    const currentDay = today.getDate();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();
    
    let nextMonth = currentMonth;
    let nextYear = currentYear;
    
    if (currentDay >= 15) {
      // If today is 15th or after, next payroll is 15th of next month
      nextMonth = currentMonth === 11 ? 0 : currentMonth + 1;
      nextYear = currentMonth === 11 ? currentYear + 1 : currentYear;
    }
    
    const nextDate = new Date(nextYear, nextMonth, 15);
    return nextDate.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric' 
    });
  };

  // TOGGLE SIDEBAR
  const toggleSidebar = () => setIsSidebarOpen((prev) => !prev);
  const closeSidebar = () => setIsSidebarOpen(false);

  // ==========================
  // FETCH REAL APPWRITE DATA
  // ==========================
  useEffect(() => {
    if (!profile) return;

    const fetchData = async () => {
      try {
        // 1️⃣ TOTAL EMPLOYEES (only employees, not admins)
        const employeesRes = await databases.listDocuments(DB_ID, USERS_COL, [
          Query.equal("role", "employee") // Assuming you have a role field
        ]);

        // 2️⃣ ATTENDANCE FOR TODAY
        const today = new Date().toISOString().split("T")[0];
        const attendanceRes = await databases.listDocuments(
          DB_ID,
          ATTENDANCE_COL,
          [Query.equal("date", today)]
        );

        // Count present and absent
        const presentToday = attendanceRes.documents.filter(
          doc => doc.status === "present" || doc.status === "late"
        ).length;
        
        const absentToday = attendanceRes.documents.filter(
          doc => doc.status === "absent"
        ).length;

        // 3️⃣ LEAVE REQUESTS - get all statuses
        const [pendingLeaves, approvedLeaves, rejectedLeaves] = await Promise.all([
          databases.listDocuments(DB_ID, LEAVE_COL, [Query.equal("status", "pending")]),
          databases.listDocuments(DB_ID, LEAVE_COL, [Query.equal("status", "approved")]),
          databases.listDocuments(DB_ID, LEAVE_COL, [Query.equal("status", "rejected")])
        ]);

        // 4️⃣ EMPLOYEES ON LEAVE TODAY
        const leaveTodayRes = await databases.listDocuments(
          DB_ID,
          LEAVE_COL,
          [
            Query.equal("status", "approved"),
            Query.lessThanEqual("startDate", today),
            Query.greaterThanEqual("endDate", today)
          ]
        );
        
        const onLeaveToday = leaveTodayRes.total;

        // 5️⃣ PAYROLL DATA
        const [pendingPayroll, processedPayroll] = await Promise.all([
          databases.listDocuments(DB_ID, PAYROLL_COL, [Query.equal("paid", false)]),
          databases.listDocuments(DB_ID, PAYROLL_COL, [Query.equal("paid", true)])
        ]);

        // 6️⃣ RECENT ACTIVITIES
        const activityRes = await databases.listDocuments(
          DB_ID,
          ACTIVITIES_COL,
          [
            Query.orderDesc("$createdAt"),
            Query.limit(10)
          ]
        );

        // Update dashboard stats
        setStatsData({
          totalEmployees: employeesRes.total,
          presentToday,
          absentToday,
          onLeaveToday,
          pendingLeaveRequests: pendingLeaves.total,
          approvedLeaves: approvedLeaves.total,
          rejectedLeaves: rejectedLeaves.total,
          payrollPending: pendingPayroll.total,
          payrollProcessed: processedPayroll.total
        });

        // Map activities into UI format
        const mapped = activityRes.documents.map((doc) => ({
          id: doc.$id,
          user: doc.userName || "Unknown User",
          action: doc.action,
          time: new Date(doc.timestamp || doc.$createdAt).toLocaleString(),
          status: doc.status || "completed"
        }));

        setRecentActivities(mapped);
        
        // Set next payroll date
        setNextPayrollDate(calculateNextPayrollDate());

      } catch (err) {
        console.error("Dashboard fetch error:", err);
        // Set fallback payroll date even if fetch fails
        setNextPayrollDate(calculateNextPayrollDate());
      }

      setLoading(false);
    };

    fetchData();
  }, [profile]);

  // LOADING UI
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white">
        Loading dashboard...
      </div>
    );
  }

  // REAL navigation
  const handleNavigation = (path) => {
    navigate(path);
    closeSidebar();
  };

  const getStatusClasses = (status = '') => {
    switch (status.toLowerCase()) {
      case 'completed':
      case 'approved':
      case 'present':
      case 'success':
        return 'bg-green-900/30 text-green-400';

      case 'pending':
      case 'late':
        return 'bg-yellow-900/30 text-yellow-400';

      case 'rejected':
      case 'absent':
        return 'bg-red-900/30 text-red-400';

      default:
        return 'bg-gray-700/30 text-gray-300';
    }
  };

  // Calculate attendance percentage
  const attendancePercentage = statsData.totalEmployees > 0 
    ? Math.round((statsData.presentToday / statsData.totalEmployees) * 100)
    : 0;

  return (
    <div
      className="min-h-screen relative"
      style={{
        background: '#0a0a1a',
        backgroundImage: `
          radial-gradient(circle at 10% 20%, rgba(157, 78, 221, 0.1) 0%, transparent 20%),
          radial-gradient(circle at 90% 80%, rgba(0, 243, 255, 0.1) 0%, transparent 20%)
        `
      }}
    >
      {/* Sidebar Drawer */}
      <div
        className={`fixed top-0 left-0 h-full z-50 transform transition-transform duration-300 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <Sidebar onNavigate={handleNavigation} onClose={closeSidebar} />
      </div>

      {/* Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40"
          style={{ background: 'rgba(0, 0, 0, 0.5)' }}
          onClick={closeSidebar}
        />
      )}

      {/* Main Content */}
      <div className="relative z-30">
        
        {/* HEADER */}
        <header className="border-b"
          style={{
            borderColor: 'rgba(0, 243, 255, 0.1)',
            background: 'rgba(21, 21, 43, 0.9)'
          }}
        >
          <div className="px-8 py-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={toggleSidebar}
                className="p-2 rounded-xl border transition-all hover:-translate-y-0.5 hover:shadow-lg"
                style={{
                  borderColor: 'rgba(0, 243, 255, 0.25)',
                  background: 'rgba(10, 10, 26, 0.9)'
                }}
              >
                <div className="space-y-1">
                  <span className="block w-5 h-0.5 bg-cyan-400 rounded-full"></span>
                  <span className="block w-4 h-0.5 bg-cyan-400 rounded-full"></span>
                  <span className="block w-6 h-0.5 bg-cyan-400 rounded-full"></span>
                </div>
              </button>

              <div>
                <h1 className="text-3xl font-bold text-white">Bareera Intl.</h1>
                <p className="text-gray-400">HR Dashboard</p>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-linear-to-r from-cyan-500 to-purple-600"></div>
                <span className="text-white font-medium">{profile?.fullName || "Admin User"}</span>
              </div>
            </div>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <div className="p-8">

          {/* ======== Stats Cards ======== */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {[
              {
                title: "Total Employees",
                value: statsData.totalEmployees,
                change: "+12% from last month",
                progress: (statsData.totalEmployees / 150) * 100
              },
              {
                title: "Present Today",
                value: statsData.presentToday,
                change: `${attendancePercentage}% attendance`,
                progress: attendancePercentage
              },
              {
                title: "Pending Leave",
                value: statsData.pendingLeaveRequests,
                change: "Needs review",
                progress: Math.min((statsData.pendingLeaveRequests / 25) * 100, 100)
              },
              {
                title: "Payroll Pending",
                value: statsData.payrollPending,
                change: "Due this week",
                progress: Math.min((statsData.payrollPending / 10) * 100, 100)
              }
            ].map((stat, index) => (
              <div
                key={index}
                className="rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl cursor-pointer"
                style={{
                  background: '#1e1e3a',
                  border: '1px solid rgba(0, 243, 255, 0.1)'
                }}
              >
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <p className="text-gray-400 text-sm mb-1">{stat.title}</p>
                    <h3 className="text-3xl font-bold text-white">{stat.value}</h3>
                  </div>
                </div>
                <p className="text-sm mb-4" style={{ color: '#6c6c9c' }}>{stat.change}</p>
                <div
                  className="h-1 rounded-full overflow-hidden"
                  style={{ background: 'rgba(255, 255, 255, 0.1)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-1500"
                    style={{
                      background: 'linear-gradient(to right, #00f3ff, #9d4edd)',
                      width: `${Math.min(stat.progress, 100)}%`
                    }}
                  ></div>
                </div>
              </div>
            ))}
          </div>

          {/* ======== Recent Activities ======== */}
          <div
            className="rounded-2xl p-6 mb-8"
            style={{
              background: '#1e1e3a',
              border: '1px solid rgba(0, 243, 255, 0.1)'
            }}
          >
            <h3 className="text-xl font-bold text-white mb-6">Recent Activity</h3>

            <div className="space-y-4">
              {recentActivities.map((activity) => (
                <div
                  key={activity.id}
                  className="flex items-center justify-between p-4 rounded-xl hover:bg-gray-800/30 transition-colors"
                  style={{ background: 'rgba(21, 21, 43, 0.5)' }}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-gray-800 flex items-center justify-center">
                      <span className="text-xl">👤</span>
                    </div>

                    <div>
                      <p className="font-medium text-white">
                        {activity.action.includes('(by')
                          ? activity.action
                          : <><span className="font-bold">{activity.user}</span> - {activity.action}</>}
                      </p>

                      <p className="text-sm" style={{ color: '#6c6c9c' }}>
                        {activity.time}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusClasses(activity.status)}`}
                  >
                    {activity.status.charAt(0).toUpperCase() + activity.status.slice(1)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Stats Summary – FIXED DATA */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            {/* Attendance Summary */}
            <div
              className="rounded-2xl p-6"
              style={{
                background: 'rgba(30, 30, 58, 0.7)',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <h4 className="font-bold text-white mb-4">Attendance Summary</h4>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-gray-400">Present</span>
                  <span className="text-white font-medium">{statsData.presentToday}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Absent</span>
                  <span className="text-white font-medium">
                    {statsData.absentToday}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">On Leave</span>
                  <span className="text-white font-medium">
                    {statsData.onLeaveToday}
                  </span>
                </div>
              </div>
            </div>

            {/* Leave Status */}
            <div
              className="rounded-2xl p-6"
              style={{
                background: 'rgba(30, 30, 58, 0.7)',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <h4 className="font-bold text-white mb-4">Leave Status</h4>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-gray-400">Pending Requests</span>
                  <span className="text-yellow-400 font-medium">
                    {statsData.pendingLeaveRequests}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Approved</span>
                  <span className="text-green-400 font-medium">
                    {statsData.approvedLeaves}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Rejected</span>
                  <span className="text-red-400 font-medium">
                    {statsData.rejectedLeaves}
                  </span>
                </div>
              </div>
            </div>

            {/* Payroll Status */}
            <div
              className="rounded-2xl p-6"
              style={{
                background: 'rgba(30, 30, 58, 0.7)',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <h4 className="font-bold text-white mb-4">Payroll Status</h4>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-gray-400">Pending Processing</span>
                  <span className="text-yellow-400 font-medium">
                    {statsData.payrollPending}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Processed</span>
                  <span className="text-green-400 font-medium">
                    {statsData.payrollProcessed}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Next Payroll Date</span>
                  <span className="text-cyan-400 font-medium">
                    {nextPayrollDate}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* FOOTER */}
          <footer
            className="mt-8 pt-6 border-t text-center"
            style={{ borderColor: 'rgba(0, 243, 255, 0.1)' }}
          >
            <div className="flex items-center justify-center gap-2 mb-3">
              <div className="w-3 h-3 rounded-full bg-green-500 animate-pulse"></div>
              <p className="text-sm" style={{ color: '#6c6c9c' }}>
                System Status:{" "}
                <span className="text-green-400 font-medium">
                  All systems operational
                </span>
              </p>
            </div>
            <p className="text-xs" style={{ color: '#6c6c9c' }}>
              Bareera Intl. - Codecraft Studios Pakistan (CSP) 2025
            </p>
          </footer>

        </div>
      </div>
    </div>
  );
};

export default Dashboard;