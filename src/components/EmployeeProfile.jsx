// src/components/EmployeeProfile.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { account, databases, Query } from '../lib/appwrite';
import Esidebar from './Esidebar';

const EmployeeProfile = () => {
  const navigate = useNavigate();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const toggleSidebar = () => setIsSidebarOpen(prev => !prev);
  const closeSidebar = () => setIsSidebarOpen(false);

  const handleNavigation = (path) => {
    navigate(path);
    closeSidebar();
  };

  /* ---------------- REAL DATA STATES ---------------- */
  const [employee, setEmployee] = useState(null);
  const [attendance, setAttendance] = useState({
    presentDays: 0,
    absentDays: 0,
    lateDays: 0,
    totalDays: 0,
    lastAttendance: null
  });

  const [leaveData, setLeaveData] = useState({
    usedLeave: 0,
    remainingLeave: 0,
    totalLeave: 30,
    pendingRequests: 0,
    lastLeave: null
  });

  const [performance] = useState({
    productivity: 0,
    quality: 0,
    teamwork: 0,
    attendanceScore: 0
  });

  const [loading, setLoading] = useState(true);

  /* ---------------- FETCH DATA ---------------- */
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const authUser = await account.get();

        // USER
        const userRes = await databases.listDocuments(
          import.meta.env.VITE_APPWRITE_DATABASE_ID,
          import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID,
          [Query.equal('email', authUser.email)]
        );

        if (!userRes.documents.length) throw new Error('User not found');

        const user = userRes.documents[0];
        setEmployee({
          firstName: user.fullName.split(' ')[0],
          lastName: user.fullName.split(' ').slice(1).join(' '),
          email: user.email,
          phone: user.phoneNumber || '',
          department: user.department,
          position: user.position,
          salary: 0,
          hireDate: user.dateJoined,
          dateOfBirth: user.dateOfBirth,
          address: user.address,
          city: user.city,
          country: user.country,
          role: user.role,
          status: user.status,
          employeeId: user.$id
        });

        // ATTENDANCE
        const attendanceRes = await databases.listDocuments(
          import.meta.env.VITE_APPWRITE_DATABASE_ID,
          import.meta.env.VITE_APPWRITE_ATTENDANCE_COLLECTION_ID,
          [Query.equal('userId', user.$id)]
        );

        const present = attendanceRes.documents.filter(a => a.status === 'present').length;
        const absent = attendanceRes.documents.filter(a => a.status === 'absent').length;
        const late = attendanceRes.documents.filter(a => a.status === 'late').length;

        setAttendance({
          presentDays: present,
          absentDays: absent,
          lateDays: late,
          totalDays: attendanceRes.documents.length,
          lastAttendance: attendanceRes.documents.at(-1)?.date || null
        });

        // LEAVE
        const leaveRes = await databases.listDocuments(
          import.meta.env.VITE_APPWRITE_DATABASE_ID,
          import.meta.env.VITE_APPWRITE_LEAVEREQUESTS_COLLECTION_ID,
          [Query.equal('userId', user.$id)]
        );

        setLeaveData({
          usedLeave: leaveRes.documents.filter(l => l.status === 'approved').length,
          remainingLeave: 30 - leaveRes.documents.filter(l => l.status === 'approved').length,
          totalLeave: 30,
          pendingRequests: leaveRes.documents.filter(l => l.status === 'pending').length,
          lastLeave: leaveRes.documents.at(-1)?.startDate || null
        });

        // PAYROLL
        const payrollRes = await databases.listDocuments(
          import.meta.env.VITE_APPWRITE_DATABASE_ID,
          import.meta.env.VITE_APPWRITE_PAYROLL_COLLECTION_ID,
          [Query.equal('userId', user.$id)]
        );

        if (payrollRes.documents.length) {
          setEmployee(prev => ({
            ...prev,
            salary: payrollRes.documents[0].baseSalary
          }));
        }

      } catch (err) {
        console.error(err);
        alert('Failed to load profile');
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, []);

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'active': return 'bg-green-900/30 text-green-400';
      case 'inactive': return 'bg-red-900/30 text-red-400';
      case 'on leave': return 'bg-yellow-900/30 text-yellow-400';
      default: return 'bg-gray-900/30 text-gray-400';
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-white">Loading...</div>;
  }

  /* ---------------- UI (UNCHANGED) ---------------- */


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
        <Esidebar onNavigate={handleNavigation} onClose={closeSidebar} />
      </div>

      {/* Dark overlay behind sidebar */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40"
          style={{ background: 'rgba(0, 0, 0, 0.5)' }}
          onClick={closeSidebar}
        />
      )}

      {/* Main Content */}
      <div className="relative z-30 p-6">
        {/* Header */}
        <div className="mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-4">
              {/* Sidebar toggle icon (hamburger) */}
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
                <p className="text-gray-400 mt-1">Employee Profile</p>
              </div>
            </div>
          </div>

          {/* Employee Header Card */}
          <div className="rounded-2xl p-6 mb-8"
            style={{
              background: '#1e1e3a',
              border: '1px solid rgba(0, 243, 255, 0.1)'
            }}
          >
            <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
              {/* Avatar */}
              <div className="w-32 h-32 rounded-full bg-linear-to-r from-cyan-500 to-purple-600 flex items-center justify-center text-white text-4xl font-bold">
                {employee.firstName.charAt(0)}{employee.lastName.charAt(0)}
              </div>
              
              {/* Basic Info */}
              <div className="flex-1">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                  <div>
                    <h2 className="text-2xl font-bold text-white">
                      {employee.firstName} {employee.lastName}
                    </h2>
                    <p className="text-gray-400">{employee.position}</p>
                  </div>
                  
                  <div className="flex flex-wrap gap-2">
                    <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(employee.status)}`}>
                      {employee.status}
                    </span>
                    <span className="px-3 py-1 rounded-full text-sm font-medium"
                      style={{
                        background: 'rgba(0, 243, 255, 0.1)',
                        color: '#00f3ff'
                      }}
                    >
                      {employee.employeeId}
                    </span>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <p className="text-sm text-gray-400">Department</p>
                    <p className="text-white font-medium">{employee.department}</p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm text-gray-400">Email</p>
                    <p className="text-white font-medium">{employee.email}</p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm text-gray-400">Phone</p>
                    <p className="text-white font-medium">{employee.phone}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Personal & Job Details */}
          <div className="lg:col-span-2 space-y-6">
            {/* Personal Information */}
            <div className="rounded-2xl p-6"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{
                    background: 'rgba(0, 243, 255, 0.1)',
                    color: '#00f3ff'
                  }}
                >
                  👤
                </div>
                <h3 className="text-xl font-bold text-white">Personal Information</h3>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[
                  { label: "Date of Birth", value: formatDate(employee.dateOfBirth) },
                  { label: "Address", value: employee.address },
                  { label: "City", value: employee.city },
                  { label: "Country", value: employee.country },
                  { label: "Role", value: employee.role },
                  { label: "Hire Date", value: formatDate(employee.hireDate) }
                ].map((item, index) => (
                  <div key={index} className="space-y-1">
                    <p className="text-sm" style={{ color: '#6c6c9c' }}>{item.label}</p>
                    <p className="text-white font-medium">{item.value}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Performance Metrics */}
            <div className="rounded-2xl p-6"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{
                    background: 'rgba(157, 78, 221, 0.1)',
                    color: '#9d4edd'
                  }}
                >
                  📊
                </div>
                <h3 className="text-xl font-bold text-white">Performance Metrics</h3>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {[
                  { label: "Productivity", value: performance.productivity, color: "from-cyan-500 to-blue-600" },
                  { label: "Quality", value: performance.quality, color: "from-green-500 to-emerald-600" },
                  { label: "Teamwork", value: performance.teamwork, color: "from-purple-500 to-pink-600" },
                  { label: "Attendance", value: performance.attendanceScore, color: "from-yellow-500 to-orange-600" }
                ].map((metric, index) => (
                  <div key={index} className="text-center">
                    <div className="relative w-24 h-24 mx-auto mb-3">
                      <svg className="w-full h-full" viewBox="0 0 100 100">
                        <circle
                          cx="50"
                          cy="50"
                          r="40"
                          fill="none"
                          stroke="rgba(255, 255, 255, 0.1)"
                          strokeWidth="8"
                        />
                        <circle
                          cx="50"
                          cy="50"
                          r="40"
                          fill="none"
                          stroke={`url(#gradient${index})`}
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={`${metric.value * 2.51} 251`}
                          transform="rotate(-90 50 50)"
                        />
                        <defs>
                          <linearGradient id={`gradient${index}`} x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor={metric.color.includes('cyan') ? '#00f3ff' : metric.color.includes('green') ? '#00ff9d' : metric.color.includes('purple') ? '#9d4edd' : '#ffcc00'} />
                            <stop offset="100%" stopColor={metric.color.includes('blue') ? '#2563eb' : metric.color.includes('emerald') ? '#059669' : metric.color.includes('pink') ? '#db2777' : '#ea580c'} />
                          </linearGradient>
                        </defs>
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-2xl font-bold text-white">{metric.value}%</span>
                      </div>
                    </div>
                    <p className="text-sm text-white font-medium">{metric.label}</p>
                  </div>
                ))}
              </div>
            </div>

          </div>

          {/* Right Column - Stats & Quick Actions */}
          <div className="space-y-6">
            {/* Attendance Stats */}
            <div className="rounded-2xl p-6"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{
                    background: 'rgba(0, 255, 157, 0.1)',
                    color: '#00ff9d'
                  }}
                >
                  📅
                </div>
                <h3 className="text-xl font-bold text-white">Attendance Summary</h3>
              </div>
              
              <div className="space-y-4">
                {[
                  { label: "Present Days", value: attendance.presentDays, color: "#00ff9d", percent: Math.round((attendance.presentDays / attendance.totalDays) * 100) },
                  { label: "Absent Days", value: attendance.absentDays, color: "#ff2a6d", percent: Math.round((attendance.absentDays / attendance.totalDays) * 100) },
                  { label: "Late Days", value: attendance.lateDays, color: "#ffcc00", percent: Math.round((attendance.lateDays / attendance.totalDays) * 100) }
                ].map((stat, index) => (
                  <div key={index} className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-400">{stat.label}</span>
                      <span className="text-white font-medium">{stat.value} days ({stat.percent}%)</span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden"
                      style={{ background: 'rgba(255, 255, 255, 0.1)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-1000"
                        style={{
                          background: stat.color,
                          width: `${stat.percent}%`
                        }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
              
              <div className="mt-6 p-4 rounded-xl"
                style={{
                  background: 'rgba(0, 243, 255, 0.1)'
                }}
              >
                <p className="text-sm text-center text-white">
                  Last attendance: <span className="font-medium">{formatDate(attendance.lastAttendance)}</span>
                </p>
              </div>
            </div>

            {/* Leave Summary */}
            <div className="rounded-2xl p-6"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{
                    background: 'rgba(255, 204, 0, 0.1)',
                    color: '#ffcc00'
                  }}
                >
                  🏖️
                </div>
                <h3 className="text-xl font-bold text-white">Leave Summary</h3>
              </div>
              
              <div className="space-y-4">
                {[
                  { label: "Used Leave", value: leaveData.usedLeave, color: "#ffcc00", max: leaveData.totalLeave },
                  { label: "Remaining Leave", value: leaveData.remainingLeave, color: "#00f3ff", max: leaveData.totalLeave },
                  { label: "Pending Requests", value: leaveData.pendingRequests, color: "#9d4edd", max: 5 }
                ].map((stat, index) => (
                  <div key={index} className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-400">{stat.label}</span>
                      <span className="text-white font-medium">{stat.value} days</span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden"
                      style={{ background: 'rgba(255, 255, 255, 0.1)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-1000"
                        style={{
                          background: stat.color,
                          width: `${(stat.value / stat.max) * 100}%`
                        }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>

            </div>

            {/* Salary Information */}
            <div className="rounded-2xl p-6"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{
                    background: 'rgba(0, 255, 157, 0.1)',
                    color: '#00ff9d'
                  }}
                >
                  💰
                </div>
                <h3 className="text-xl font-bold text-white">Salary Information</h3>
              </div>
              
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-gray-400">Annual Salary</span>
                  <span className="text-2xl font-bold text-white">
                    ${employee.salary.toLocaleString()}
                  </span>
                </div>
                
                <div className="space-y-3">
                  {[
                    { label: "Monthly", value: Math.round(employee.salary / 12) },
                    { label: "Bi-weekly", value: Math.round(employee.salary / 26) },
                    { label: "Hourly", value: Math.round(employee.salary / 2080) }
                  ].map((item, index) => (
                    <div key={index} className="flex justify-between text-sm">
                      <span className="text-gray-400">{item.label}</span>
                      <span className="text-white font-medium">${item.value.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="mt-8 pt-6 border-t text-center"
          style={{ borderColor: 'rgba(0, 243, 255, 0.1)' }}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="text-left">
              <p className="text-sm" style={{ color: '#6c6c9c' }}>
                Bareera Intl. - Codecraft Studios Pakistan (CSP) 2025
              </p>
            </div>
            
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
              <p className="text-sm" style={{ color: '#6c6c9c' }}>
                Profile Status: <span className="text-green-400">Complete</span>
              </p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default EmployeeProfile;
