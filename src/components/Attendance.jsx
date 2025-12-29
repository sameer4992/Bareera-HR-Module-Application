// src/components/Attendance.jsx
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import Esidebar from './Esidebar';
import * as XLSX from 'xlsx';
import { databases, ID, Query } from '../lib/appwrite';
import { useCurrentUser } from '../hooks/useCurrentUser';

const getTodayRange = () => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const end = new Date();
  end.setHours(23, 59, 59, 999);

  return {
    start: start.toISOString(),
    end: end.toISOString()
  };
};

const Attendance = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const { profile, loading } = useCurrentUser();
  const toggleSidebar = () => setIsSidebarOpen(prev => !prev);
  const closeSidebar = () => setIsSidebarOpen(false);
  const handleNavigation = (path) => {
    navigate(path);
    closeSidebar();
  };

  const [attendanceData, setAttendanceData] = useState([]);
  const [departments, setDepartments] = useState([]);
  
  // Get today's actual date
  const today = new Date();
  const todayDateString = today.toLocaleDateString('en-CA');

  
  // Filters state - Note: Date filters are for UI consistency with LeaveRequests page
  // but don't affect data fetching (which always fetches today's data)
  const [filters, setFilters] = useState({
    search: '',
    department: 'all',
    status: 'all',
    selectedDate: todayDateString,
  });

  const [summary, setSummary] = useState({
    totalEmployees: 0,
    present: 0,
    absent: 0,
    late: 0,
    onLeave: 0,
    notMarked: 0,
    todayDate: new Date().toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    })
  });

  // Determine if current user is admin or employee
  const isAdmin = profile?.role?.toLowerCase() === 'admin';
  const currentUserId = profile?.$id || '';

  // For employees, filter data to show only their own attendance
const filteredData = useMemo(() => {
  let data = isAdmin
    ? attendanceData
    : attendanceData.filter(emp => emp.id === currentUserId);

  // Search (admin only)
  if (isAdmin && filters.search) {
    const searchLower = filters.search.toLowerCase();
    data = data.filter(emp =>
      emp.name.toLowerCase().includes(searchLower) ||
      emp.department.toLowerCase().includes(searchLower) ||
      emp.id.toLowerCase().includes(searchLower)
    );
  }

  // Department (admin only)
  if (isAdmin && filters.department !== 'all') {
    data = data.filter(
      emp => emp.department.toLowerCase() === filters.department.toLowerCase()
    );
  }

  // Status (both admin & employee)
  if (filters.status !== 'all') {
    data = data.filter(emp => emp.status === filters.status);
  }

  return data;
}, [
  attendanceData,
  isAdmin,
  currentUserId,
  filters.search,
  filters.department,
  filters.status
]);


  const getStatusColor = (status) => {
    switch (status) {
      case 'present':
        return 'bg-green-900/30 text-green-400';
      case 'absent':
        return 'bg-red-900/30 text-red-400';
      case 'late':
        return 'bg-yellow-900/30 text-yellow-400';
      case 'on_leave':
        return 'bg-purple-900/30 text-purple-400';
      case 'not_marked':
        return 'bg-gray-900/30 text-gray-400';
      default:
        return 'bg-gray-900/30 text-gray-400';
    }
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'present':
        return 'Present';
      case 'absent':
        return 'Absent';
      case 'late':
        return 'Late';
      case 'on_leave':
        return 'On Leave';
      case 'not_marked':
        return 'Not Marked';
      default:
        return status;
    }
  };

  // Calculate hours worked
  const calculateHours = (checkIn, checkOut) => {
    if (!checkIn || !checkOut || checkIn === '-' || checkOut === '-') return '0';

    const start = new Date(checkIn);
    const end = new Date(checkOut);

    if (isNaN(start) || isNaN(end)) return '0';

    const diffMs = end - start;
    const diffHours = diffMs / (1000 * 60 * 60);

    return diffHours.toFixed(2);
  };

  const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
  const USERS_COL = import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID;
  const ATTENDANCE_COL = import.meta.env.VITE_APPWRITE_ATTENDANCE_COLLECTION_ID;
  const LEAVEREQUESTS_COL = import.meta.env.VITE_APPWRITE_LEAVEREQUESTS_COLLECTION_ID;
  const ACTIVITIES_COL = import.meta.env.VITE_APPWRITE_ACTIVITIES_COLLECTION_ID;

  // Function to check if an employee is on leave today
  const checkIfOnLeaveToday = useCallback(async (userIds) => {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Fetch all APPROVED leave requests for these users
      const leaveRequests = await databases.listDocuments(
        DB_ID,
        LEAVEREQUESTS_COL,
        [
          Query.contains('userId', userIds),
          Query.equal('status', 'approved')
        ]
      );

      // Create a map of userId -> isOnLeave
      const leaveMap = {};
      
      leaveRequests.documents.forEach(leave => {
        const leaveStart = new Date(leave.startDate);
        const leaveEnd = new Date(leave.endDate);
        
        // Normalize times to compare dates only
        leaveStart.setHours(0, 0, 0, 0);
        leaveEnd.setHours(23, 59, 59, 999);
        
        // Check if today falls within the leave period
        if (today >= leaveStart && today <= leaveEnd) {
          leaveMap[leave.userId] = {
            isOnLeave: true,
            leaveType: leave.leaveType,
            reason: leave.reason,
            startDate: leave.startDate,
            endDate: leave.endDate
          };
        }
      });

      return leaveMap;
    } catch (error) {
      console.error('Error checking leave status:', error);
      return {};
    }
  }, [DB_ID, LEAVEREQUESTS_COL]);

  /* ---------------- FETCH DEPARTMENTS (ADMIN ONLY) ---------------- */
  useEffect(() => {
    const fetchDepartments = async () => {
      if (!isAdmin) return;
      
      try {
        const deptRes = await databases.listDocuments(DB_ID, 'departments', []);
        setDepartments(deptRes.documents.map(dept => dept.name));
      } catch (err) {
        console.error('Error fetching departments:', err);
      }
    };

    fetchDepartments();
  }, [DB_ID, isAdmin]);

  /* ---------------- FETCH ATTENDANCE WITH LEAVE CHECK ---------------- */
  useEffect(() => {
    const fetchAttendance = async () => {
      try {
const effectiveDate = filters.selectedDate
  ? new Date(filters.selectedDate)
  : new Date(); // fallback to today

effectiveDate.setHours(0, 0, 0, 0);

const endDate = new Date(effectiveDate);
endDate.setHours(23, 59, 59, 999);

const start = effectiveDate.toISOString();
const end = endDate.toISOString();


        // If employee, fetch only their data
        const query = isAdmin 
          ? [Query.notEqual('role', 'admin')] 
          : [Query.equal('$id', currentUserId)];

        const usersRes = await databases.listDocuments(
          DB_ID,
          USERS_COL,
          query
        );

        // Get user IDs to fetch attendance
        const userIds = usersRes.documents.map(u => u.$id);

        // Check which users are on leave today
        const leaveMap = await checkIfOnLeaveToday(userIds);

        // Fetch today's attendance records
        let attendanceRes = { documents: [] };
        if (userIds.length > 0) {
attendanceRes = await databases.listDocuments(
  DB_ID,
  ATTENDANCE_COL,
  [
    ...(start ? [Query.greaterThanEqual('date', start)] : []),
    ...(end ? [Query.lessThanEqual('date', end)] : []),
    Query.contains('userId', userIds)
  ]
);
        }

        // Process each user to determine status
        const rows = [];
        for (const user of usersRes.documents) {
           if (isAdmin && user.role?.toLowerCase() === 'admin') {
          continue; // Skip admin users
        }
   
const record = attendanceRes.documents.find(
  a => a.userId === user.$id
);

          
          let status = 'not_marked'; // Default status
          let leaveInfo = null;
          
          // Check if employee is on leave today
          const leaveData = leaveMap[user.$id];
          if (leaveData && leaveData.isOnLeave) {
            status = 'on_leave';
            leaveInfo = {
              type: leaveData.leaveType,
              reason: leaveData.reason,
              startDate: leaveData.startDate,
              endDate: leaveData.endDate
            };
          }
          // If there's an attendance record, use its status (overrides leave status)
          else if (record) {
            status = record.status;
          }

          rows.push({
            id: user.$id,
            name: user.fullName,
            department: user.department || '—',
            status: status,
            checkIn: record?.checkIn || '-',
            checkOut: record?.checkOut || '-',
            recordId: record?.$id || null,
            leaveInfo: leaveInfo
          });
        }

        setAttendanceData(rows);

        // Calculate summary statistics
        const present = rows.filter(r => r.status === 'present').length;
        const absent = rows.filter(r => r.status === 'absent').length;
        const late = rows.filter(r => r.status === 'late').length;
        const onLeave = rows.filter(r => r.status === 'on_leave').length;
        const notMarked = rows.filter(r => r.status === 'not_marked').length;

        setSummary({
          totalEmployees: rows.length,
          present,
          absent,
          late,
          onLeave,
          notMarked,
          todayDate: new Date().toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric'
          })
        });
      } catch (err) {
        console.error('Error fetching attendance:', err);
      }
    };

    if (!loading) {
      fetchAttendance();
    }
 }, [
  DB_ID,
  USERS_COL,
  ATTENDANCE_COL,
  isAdmin,
  currentUserId,
  loading,
  checkIfOnLeaveToday,
  filters
]);


  /* ---------------- FILTER HANDLERS ---------------- */
  const handleFilterChange = (filterType, value) => {
    setFilters(prev => ({
      ...prev,
      [filterType]: value
    }));
  };

  // These functions are for UI consistency but don't affect data fetching
  // since Attendance page always shows today's data
const handleDateFilterChange = (value) => {
  setFilters(prev => ({
    ...prev,
    selectedDate: value
  }));
};
const handleClearDateFilter = () => {
  setFilters(prev => ({
    ...prev,
    selectedDate: todayDateString,
  }));
};


  /* ---------------- MARK ATTENDANCE (ADMIN ONLY) ---------------- */
  const handleMarkAttendance = async (userId, newStatus) => {
    if (!isAdmin) return; // Only admin can mark attendance

    try {
      const { start, end } = getTodayRange();
      const now = new Date().toISOString();

      const existing = await databases.listDocuments(
        DB_ID,
        ATTENDANCE_COL,
        [
          Query.equal('userId', userId),
          Query.greaterThanEqual('date', start),
          Query.lessThanEqual('date', end)
        ]
      );

      let recordId;
      let employee = attendanceData.find(e => e.id === userId);

      // If marking as "on_leave", check if they actually have an approved leave
      if (newStatus === 'on_leave') {
        const leaveMap = await checkIfOnLeaveToday([userId]);
        if (!leaveMap[userId] || !leaveMap[userId].isOnLeave) {
          alert('Cannot mark as On Leave: Employee does not have an approved leave request for today');
          return;
        }
      }

      if (existing.documents.length) {
        recordId = existing.documents[0].$id;

        await databases.updateDocument(
          DB_ID,
          ATTENDANCE_COL,
          recordId,
          {
            status: newStatus,
            checkIn: newStatus === 'present' || newStatus === 'late' ? now : null,
            checkOut: null
          }
        );
      } else {
        const doc = await databases.createDocument(
          DB_ID,
          ATTENDANCE_COL,
          ID.unique(),
          {
            userId,
            date: now,
            status: newStatus,
            checkIn: newStatus === 'present' || newStatus === 'late' ? now : null,
            checkOut: null
          }
        );
        recordId = doc.$id;
      }

      // Log activity
      try {
        await databases.createDocument(
          DB_ID,
          ACTIVITIES_COL,
          ID.unique(),
          {
            userId: profile?.$id || 'admin',
            userName: employee?.name || 'Employee',
            action: 'Attendance Marked',
            status: newStatus,
            details: `${employee?.name} marked as ${getStatusText(newStatus)} by admin`,
            timestamp: now
          }
        );
      } catch (logError) {
        console.warn('Activity log failed', logError);
      }

      // Update local state
      setAttendanceData(prev =>
        prev.map(emp =>
          emp.id === userId
            ? {
                ...emp,
                status: newStatus,
                checkIn: newStatus === 'present' || newStatus === 'late' ? now : emp.checkIn,
                checkOut: '-',
                // If marking as on_leave, preserve leave info
                leaveInfo: newStatus === 'on_leave' ? emp.leaveInfo : null
              }
            : emp
        )
      );

      // Update summary
      setSummary(prev => {
        const newSummary = { ...prev };
        
        // Remove from old status count
        if (employee.status === 'present') newSummary.present--;
        if (employee.status === 'absent') newSummary.absent--;
        if (employee.status === 'late') newSummary.late--;
        if (employee.status === 'on_leave') newSummary.onLeave--;
        if (employee.status === 'not_marked') newSummary.notMarked--;
        
        // Add to new status count
        if (newStatus === 'present') newSummary.present++;
        if (newStatus === 'absent') newSummary.absent++;
        if (newStatus === 'late') newSummary.late++;
        if (newStatus === 'on_leave') newSummary.onLeave++;
        if (newStatus === 'not_marked') newSummary.notMarked++;
        
        return newSummary;
      });
    } catch (err) {
      console.error(err);
      alert('Failed to update attendance');
    }
  };

  /* ---------------- CHECK OUT ---------------- */
  const handleCheckOut = async (userId) => {
    try {
      // SECURITY FIX: Prevent employees from checking out others
      if (!isAdmin && userId !== currentUserId) {
        alert('You can only check out yourself');
        return;
      }
      
      const now = new Date().toISOString();
      const { start, end } = getTodayRange();

      const res = await databases.listDocuments(
        DB_ID,
        ATTENDANCE_COL,
        [
          Query.equal('userId', userId),
          Query.greaterThanEqual('date', start),
          Query.lessThanEqual('date', end)
        ]
      );

      if (!res.documents.length) return;

      await databases.updateDocument(
        DB_ID,
        ATTENDANCE_COL,
        res.documents[0].$id,
        { checkOut: now }
      );

      // Log activity
      try {
        const employee = attendanceData.find(e => e.id === userId);
        await databases.createDocument(
          DB_ID,
          ACTIVITIES_COL,
          ID.unique(),
          {
            userId: isAdmin ? profile?.$id : userId,
            userName: isAdmin ? profile?.fullName : employee?.name,
            action:  isAdmin ? `Checked out ${employee?.name}` : `${employee?.name} checked out self`,
            status: 'completed',
            details: isAdmin ? `Checked out ${employee?.name}` : `${employee?.name} checked out self`,
            timestamp: now
          }
        );
      } catch (logError) {
        console.warn('Activity log failed', logError);
      }

      setAttendanceData(prev =>
        prev.map(emp =>
          emp.id === userId
            ? {
                ...emp,
                checkOut: now
              }
            : emp
        )
      );
    } catch (err) {
      console.error(err);
      alert('Failed to check out');
    }
  };

  /* ---------------- EXPORT (ADMIN ONLY) ---------------- */
  const handleExportAttendance = () => {
    if (!isAdmin) return;
    
    // Prepare data for export
    const exportData = filteredData.map(emp => ({
      'Employee Name': emp.name,
      'Department': emp.department,
      'Status': getStatusText(emp.status),
      'Check In': emp.checkIn !== '-' 
        ? new Date(emp.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '-',
      'Check Out': emp.checkOut !== '-' 
        ? new Date(emp.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '-',
      'Hours Worked': calculateHours(emp.checkIn, emp.checkOut) + ' hrs',
      'Employee ID': emp.id,
      'Leave Type': emp.leaveInfo?.type || '-',
      'Leave Reason': emp.leaveInfo?.reason || '-'
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance Report');
    XLSX.writeFile(workbook, `attendance_report_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // Function to display leave info in a tooltip or modal
  const showLeaveInfo = (employee) => {
    if (!employee.leaveInfo) return null;
    
    const startDate = new Date(employee.leaveInfo.startDate).toLocaleDateString();
    const endDate = new Date(employee.leaveInfo.endDate).toLocaleDateString();
    
    alert(`Leave Information:
    
Employee: ${employee.name}
Leave Type: ${employee.leaveInfo.type}
Reason: ${employee.leaveInfo.reason}
Leave Period: ${startDate} to ${endDate}
Status: Approved`);
  };

  if (loading) {
    return (
       <div className="min-h-screen flex items-center justify-center text-white text-xl">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-400 mx-auto mb-4"></div>
        Loading profile data...
      </div>
    </div>
    );
  }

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
      {/* Sidebar Drawer - Show correct sidebar based on role */}
      <div
        className={`fixed top-0 left-0 h-full z-50 transform transition-transform duration-300 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {isAdmin ? (
          <Sidebar onNavigate={handleNavigation} onClose={closeSidebar} />
        ) : (
          <Esidebar onNavigate={handleNavigation} onClose={closeSidebar} />
        )}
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
                <p className="text-gray-400 mt-1">
                  {isAdmin ? 'Attendance Management' : 'My Attendance'}
                </p>
              </div>
            </div>
            
            {/* Export button moved to far right of header - Admin only */}
            {isAdmin && (
              <div className="flex items-center">
                <button
                  onClick={handleExportAttendance}
                  className="px-4 py-2 rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2"
                  style={{
                    background: 'rgba(157, 78, 221, 0.1)',
                    color: '#9d4edd',
                    border: '1px solid rgba(157, 78, 221, 0.2)'
                  }}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Export to Excel
                </button>
              </div>
            )}
          </div>

          {/* Summary Cards - Only show for admin */}
          {isAdmin && (
            <div className="grid grid-cols-1 md:grid-cols-6 gap-4 mb-8">
              {[
                { label: "Total Employees", value: summary.totalEmployees, color: "from-cyan-500 to-blue-600" },
                { label: "Present Today", value: summary.present, color: "from-green-500 to-emerald-600" },
                { label: "Absent", value: summary.absent, color: "from-red-500 to-pink-600" },
                { label: "Late", value: summary.late, color: "from-yellow-500 to-orange-600" },
                { label: "On Leave", value: summary.onLeave, color: "from-purple-500 to-indigo-600" },
                { label: "Not Marked", value: summary.notMarked, color: "from-gray-500 to-gray-700" }
              ].map((stat, index) => (
                <div
                  key={index}
                  className="rounded-xl p-5 transition-all hover:-translate-y-1 hover:shadow-xl"
                  style={{
                    background: '#1e1e3a',
                    border: '1px solid rgba(0, 243, 255, 0.1)'
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-400 mb-1">{stat.label}</p>
                      <p className="text-2xl font-bold text-white">{stat.value}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Search & Filter Section - Admin only */}
          {isAdmin && (
            <div className="mb-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {/* Search Employees */}
                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-400">
                    Search Attendance
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Search by name, department, ID..."
                      value={filters.search}
                      onChange={(e) => handleFilterChange('search', e.target.value)}
                      className="w-full px-4 py-2.5 rounded-lg text-sm text-white placeholder-gray-500 transition-all focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                      style={{
                        background: '#1e1e3a',
                        border: '1px solid rgba(0, 243, 255, 0.2)'
                      }}
                    />
                    <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Department Filter */}
                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-400">
                    Department
                  </label>
                  <div className="relative">
                    <select
                      value={filters.department}
                      onChange={(e) => handleFilterChange('department', e.target.value)}
                      className="w-full px-4 py-2.5 rounded-lg text-sm text-white appearance-none transition-all focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                      style={{
                        background: '#1e1e3a',
                        border: '1px solid rgba(0, 243, 255, 0.2)'
                      }}
                    >
                      <option value="all">All Departments</option>
                      {departments.map((dept, index) => (
                        <option key={index} value={dept}>{dept}</option>
                      ))}
                    </select>
                    <div className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Status Filter */}
                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-400">
                    Status
                  </label>
                  <div className="relative">
                    <select
                      value={filters.status}
                      onChange={(e) => handleFilterChange('status', e.target.value)}
                      className="w-full px-4 py-2.5 rounded-lg text-sm text-white appearance-none transition-all focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                      style={{
                        background: '#1e1e3a',
                        border: '1px solid rgba(0, 243, 255, 0.2)'
                      }}
                    >
                      <option value="all">All Status</option>
                      <option value="present">Present</option>
                      <option value="absent">Absent</option>
                      <option value="late">Late</option>
                      <option value="on_leave">On Leave</option>
                      <option value="not_marked">Not Marked</option>
                    </select>
                    <div className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Empty column for layout consistency */}
                <div></div>
              </div>
            </div>
          )}
        </div>

        {/* Attendance Table */}
        <div
          className="rounded-2xl overflow-hidden mb-8"
          style={{
            background: '#1e1e3a',
            border: '1px solid rgba(0, 243, 255, 0.1)'
          }}
        >
          {/* Table Header with Date Filters on far right */}
          <div className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            style={{
              background: 'rgba(21, 21, 43, 0.9)',
              borderBottom: '1px solid rgba(0, 243, 255, 0.1)'
            }}
          >
            <div>
              <h3 className="text-lg font-bold text-white">
  {isAdmin
    ? `Attendance for ${new Date(filters.selectedDate || todayDateString)
        .toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric'
        })}`
    : 'My Attendance'}
</h3>

              <p className="text-sm text-gray-400">
                {isAdmin 
                  ? `Showing ${filteredData.length} employees` 
                  : 'Your attendance record for today'}
              </p>
            </div>
            
            {/* Date/Month/Year Filters - Available for both admin and employee */}
            <div className="flex flex-wrap gap-3">
              {/* Date Filter */}
              <div>
                <label className="block text-sm font-medium mb-1 text-gray-400">Date</label>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={filters.selectedDate}
                    onChange={(e) => handleDateFilterChange(e.target.value)}
                    className="px-3 py-2 rounded-lg text-sm text-white transition-all focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                    style={{
                      background: '#1e1e3a',
                      border: '1px solid rgba(0, 243, 255, 0.2)'
                    }}
                  />
                  {filters.selectedDate && (
                    <button
                      onClick={handleClearDateFilter}
                      className="p-2 rounded hover:bg-gray-800/50 transition-colors"
                      title="Clear date filter"
                    >
                      <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>
              
              {/* Status Filter for Employee View */}
              {!isAdmin && (
                <div>
                  <label className="block text-sm font-medium mb-1 text-gray-400">
                    Status
                  </label>
                  <div className="relative">
                    <select
                      value={filters.status}
                      onChange={(e) => handleFilterChange('status', e.target.value)}
                      className="px-3 py-2 rounded-lg text-sm text-white appearance-none transition-all focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                      style={{
                        background: '#1e1e3a',
                        border: '1px solid rgba(0, 243, 255, 0.2)'
                      }}
                    >
                      <option value="all">All Status</option>
                      <option value="present">Present</option>
                      <option value="absent">Absent</option>
                      <option value="late">Late</option>
                      <option value="on_leave">On Leave</option>
                      <option value="not_marked">Not Marked</option>
                    </select>
                    <div className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>
              )}

              {/* Last Updated time (for admin only) */}
              {isAdmin && (
                <div className="text-sm text-gray-400 flex items-center">
                  Last Updated: {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(0, 243, 255, 0.1)' }}>
                  {isAdmin ? (
                    ['Employee', 'Department', 'Status', 'Check In', 'Check Out', 'Hours', 'Actions'].map((header) => (
                      <th key={header} className="py-4 px-6 text-left">
                        <span className="text-sm font-semibold text-gray-400">{header}</span>
                      </th>
                    ))
                  ) : (
                    ['Employee', 'Department', 'Status', 'Check In', 'Check Out', 'Hours'].map((header) => (
                      <th key={header} className="py-4 px-6 text-left">
                        <span className="text-sm font-semibold text-gray-400">{header}</span>
                      </th>
                    ))
                  )}
                </tr>
              </thead>
              <tbody>
                {filteredData.map((employee) => (
                  <tr
                    key={employee.id}
                    className="hover:bg-gray-800/30 transition-colors"
                    style={{ borderBottom: '1px solid rgba(0, 243, 255, 0.05)' }}
                  >
                    {/* Employee */}
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-linear-to-r from-cyan-500 to-purple-600 flex items-center justify-center text-white font-bold">
                          {employee.name.charAt(0)}
                        </div>
                        <div>
                          <p className="font-medium text-white">{employee.name}</p>
                          {isAdmin && (
                            <p className="text-xs" style={{ color: '#6c6c9c' }}>ID: {employee.id}</p>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Department */}
                    <td className="py-4 px-6">
                      <span
                        className="px-3 py-1 rounded-full text-sm"
                        style={{
                          background: 'rgba(0, 243, 255, 0.1)',
                          color: '#00f3ff'
                        }}
                      >
                        {employee.department}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="py-4 px-6">
                      <span 
                        className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(employee.status)} ${employee.status === 'on_leave' && employee.leaveInfo ? 'cursor-pointer hover:opacity-80' : ''}`}
                        onClick={() => employee.status === 'on_leave' && employee.leaveInfo && showLeaveInfo(employee)}
                        title={employee.status === 'on_leave' && employee.leaveInfo ? "Click to view leave details" : ""}
                      >
                        {getStatusText(employee.status)}
                        {employee.status === 'on_leave' && employee.leaveInfo && ' (Approved)'}
                      </span>
                    </td>

                    {/* Check In */}
                    <td className="py-4 px-6">
                      <p className={`font-medium ${employee.checkIn !== '-' ? 'text-white' : 'text-gray-500'}`}>
                        {employee.checkIn !== '-'
                          ? new Date(employee.checkIn).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit'
                            })
                          : '-'}
                      </p>
                    </td>

                    {/* Check Out */}
                    <td className="py-4 px-6">
                      {employee.checkOut === '-' && (employee.status === 'present' || employee.status === 'late') ? (
                        <button
                          onClick={() => handleCheckOut(employee.id)}
                          className="px-3 py-1 rounded text-sm hover:bg-blue-900/30 transition-colors"
                          style={{
                            color: '#4cc9f0',
                            border: '1px solid rgba(76, 201, 240, 0.2)'
                          }}
                        >
                          Check Out
                        </button>
                      ) : (
                        <p className="font-medium text-white">
                          {employee.checkOut !== '-'
                            ? new Date(employee.checkOut).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit'
                              })
                            : '-'}
                        </p>
                      )}
                    </td>

                    {/* Hours */}
                    <td className="py-4 px-6">
                      <p className={`font-medium ${
                        employee.checkIn !== '-' && employee.checkOut !== '-'
                          ? 'text-white'
                          : 'text-gray-500'
                      }`}>
                        {calculateHours(employee.checkIn, employee.checkOut)} hrs
                      </p>
                    </td>

                    {/* Actions - Only show for admin */}
                    {isAdmin && (
                      <td className="py-4 px-6">
                        <div className="flex flex-wrap gap-2">
                          {/* Only show Mark Present if not already present */}
                          {employee.status !== 'present' && (
                            <button
                              onClick={() => handleMarkAttendance(employee.id, 'present')}
                              className="px-3 py-1 rounded text-sm hover:bg-green-900/30 transition-colors"
                              style={{
                                color: '#00ff9d',
                                border: '1px solid rgba(0, 255, 157, 0.2)'
                              }}
                            >
                              Present
                            </button>
                          )}
                          
                          {/* Only show Mark Late if not already late */}
                          {employee.status !== 'late' && (
                            <button
                              onClick={() => handleMarkAttendance(employee.id, 'late')}
                              className="px-3 py-1 rounded text-sm hover:bg-yellow-900/30 transition-colors"
                              style={{
                                color: '#ffd166',
                                border: '1px solid rgba(255, 209, 102, 0.2)'
                              }}
                            >
                              Late
                            </button>
                          )}
                          
                          {/* Only show Mark Absent if not already absent */}
                          {employee.status !== 'absent' && employee.status !== 'on_leave' && (
                            <button
                              onClick={() => handleMarkAttendance(employee.id, 'absent')}
                              className="px-3 py-1 rounded text-sm hover:bg-red-900/30 transition-colors"
                              style={{
                                color: '#ff2a6d',
                                border: '1px solid rgba(255, 42, 109, 0.2)'
                              }}
                            >
                              Absent
                            </button>
                          )}
                          
                          {/* Only show Mark On Leave if not already on leave AND has approved leave */}
                          {employee.status !== 'on_leave' && employee.leaveInfo ? (
                            <button
                              onClick={() => handleMarkAttendance(employee.id, 'on_leave')}
                              className="px-3 py-1 rounded text-sm hover:bg-purple-900/30 transition-colors"
                              style={{
                                color: '#9d4edd',
                                border: '1px solid rgba(157, 78, 221, 0.2)'
                              }}
                            >
                              On Leave
                            </button>
                          ) : null}
                          
                          {/* Only show Mark Not Marked if already marked */}
                          {employee.status !== 'not_marked' && (
                            <button
                              onClick={() => handleMarkAttendance(employee.id, 'not_marked')}
                              className="px-3 py-1 rounded text-sm hover:bg-gray-900/30 transition-colors"
                              style={{
                                color: '#cccccc',
                                border: '1px solid rgba(204, 204, 204, 0.2)'
                              }}
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            {/* No Results */}
            {filteredData.length === 0 && (
              <div className="py-12 text-center">
                <div className="text-4xl mb-4">📋</div>
                <p className="text-xl text-white mb-2">
                  {isAdmin ? 'No attendance records found' : 'No attendance record found for today'}
                </p>
                <p className="text-gray-400">
                  {isAdmin ? 'Try adjusting your filters or search term' : 'Your attendance has not been marked yet'}
                </p>
              </div>
            )}
          </div>

          {/* Table Footer - Only show pagination for admin */}
          {isAdmin && filteredData.length > 0 && (
            <div
              className="px-6 py-4 flex items-center justify-between"
              style={{
                background: 'rgba(21, 21, 43, 0.9)',
                borderTop: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <p className="text-sm" style={{ color: '#6c6c9c' }}>
                Showing <span className="text-white font-medium">{filteredData.length}</span> of{' '}
                <span className="text-white font-medium">{attendanceData.length}</span> records
              </p>
              <div className="flex items-center gap-2">
                <button
                  className="px-3 py-1 rounded hover:bg-gray-800/50 transition-colors text-sm"
                  style={{ color: '#b0b0ff' }}
                >
                  ← Previous
                </button>
                <span
                  className="px-3 py-1 rounded text-sm"
                  style={{
                    background: 'rgba(0, 243, 255, 0.1)',
                    color: '#00f3ff'
                  }}
                >
                  1
                </span>
                <button
                  className="px-3 py-1 rounded hover:bg-gray-800/50 transition-colors text-sm"
                  style={{ color: '#b0b0ff' }}
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer
          className="pt-6 border-t text-center"
          style={{ borderColor: 'rgba(0, 243, 255, 0.1)' }}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="text-left">
              <p className="text-sm" style={{ color: '#6c6c9c' }}>
                Bareera Intl. - Codecraft Studios Pakistan (CSP) 2025
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                <p className="text-sm" style={{ color: '#6c6c9c' }}>
                  System: <span className="text-green-400">Live</span>
                </p>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default Attendance;