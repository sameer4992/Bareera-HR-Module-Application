// src/components/LeaveRequests.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import Esidebar from './Esidebar';
import * as XLSX from 'xlsx';
import { databases, Query, account } from '../lib/appwrite';

const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const USERS_COL = import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID;
const LEAVEREQUESTS_COL = import.meta.env.VITE_APPWRITE_LEAVEREQUESTS_COLLECTION_ID;

const LeaveRequests = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const [userRole, setUserRole] = useState(null);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [departments, setDepartments] = useState([]);
  
  // Get today's actual date
  const today = new Date();
  const todayDateString = today.toLocaleDateString('en-CA');
  
  const [filters, setFilters] = useState({
    search: '',
    department: 'all',
    status: 'all',
    leaveType: 'all',
    selectedDate: todayDateString, // Default to today
    selectedMonth: today.getMonth() + 1,
    selectedYear: today.getFullYear(),
    viewMode: 'date' // Default to date view
  });

  const toggleSidebar = () => setIsSidebarOpen(p => !p);
  const closeSidebar = () => setIsSidebarOpen(false);

  const handleNavigation = (path) => {
    navigate(path);
    closeSidebar();
  };

  /* ================= HELPERS ================= */

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });

  const calculateDaysRemaining = (startDate, endDate) => {
    const today = new Date();
    const start = new Date(startDate);
    const end = new Date(endDate);

    // Normalize times
    today.setHours(0, 0, 0, 0);
    start.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);

    if (today < start) {
      const diffDays = Math.ceil((start - today) / (1000 * 60 * 60 * 24));
      return `${diffDays} days`;
    }

    if (today >= start && today <= end) {
      return 'Ongoing';
    }

    return 'Completed';
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending': return 'bg-yellow-900/30 text-yellow-400';
      case 'approved': return 'bg-green-900/30 text-green-400';
      case 'rejected': return 'bg-red-900/30 text-red-400';
      default: return 'bg-gray-900/30 text-gray-400';
    }
  };

  const getStatusText = (status) =>
    status.charAt(0).toUpperCase() + status.slice(1);

  const handleViewDetails = (id) => {
    const request = leaveRequests.find(r => r.id === id);
    if (!request) return;

    alert(`Leave Request Details

Employee: ${request.employeeName}
Department: ${request.department}
Leave Type: ${request.leaveType}
Duration: ${request.duration}
Status: ${getStatusText(request.status)}
Reason: ${request.reason}
Submitted: ${formatDate(request.submittedDate)}
`);
  };

  /* ================= LOAD USER + DATA ================= */

  useEffect(() => {
    const load = async () => {
      try {
        // 1️⃣ Auth user
        const authUser = await account.get();

        // 2️⃣ Profile from users collection
        const userRes = await databases.listDocuments(
          DB_ID,
          USERS_COL,
          [Query.equal('email', authUser.email)]
        );

        if (userRes.total === 0) throw new Error('Profile not found');

        const userProfile = userRes.documents[0];
        setUserRole(userProfile.role.toLowerCase());

        // 3️⃣ Fetch departments for admin filter
        if (userProfile.role.toLowerCase() === 'admin') {
          const deptRes = await databases.listDocuments(
            DB_ID,
            'departments',
            []
          );
          setDepartments(deptRes.documents.map(dept => dept.name));
        }

        // 4️⃣ Fetch leave requests
        const leaveRes = await databases.listDocuments(
          DB_ID,
          LEAVEREQUESTS_COL,
          userProfile.role.toLowerCase() === 'admin'
            ? []
            : [Query.equal('userId', userProfile.$id)]
        );

        // 5️⃣ If admin → join with users
        if (userProfile.role.toLowerCase() === 'admin') {
          const usersRes = await databases.listDocuments(DB_ID, USERS_COL);
          const usersMap = {};
          usersRes.documents.forEach(u => {
            usersMap[u.$id] = u;
          });

          const mapped = leaveRes.documents.map(doc => {
            const u = usersMap[doc.userId];
            return {
              id: doc.$id,
              employeeName: u?.fullName || 'Unknown',
              employeeId: u?.$id || '-',
              department: u?.department || '-',
              leaveType: doc.leaveType,
              startDate: doc.startDate,
              endDate: doc.endDate,
              duration: `${Math.ceil(
                (new Date(doc.endDate) - new Date(doc.startDate)) /
                (1000 * 60 * 60 * 24)
              ) + 1} day(s)`,
              reason: doc.reason,
              status: doc.status.toLowerCase(),
              submittedDate: doc.appliedAt, // This is the submission date
              // Store date components for filtering
              submittedYear: new Date(doc.appliedAt).getFullYear(),
              submittedMonth: new Date(doc.appliedAt).getMonth() + 1,
              submittedDay: new Date(doc.appliedAt).getDate()
            };
          });

          setLeaveRequests(mapped);
        } else {
          // Employee view
          const mapped = leaveRes.documents.map(doc => ({
            id: doc.$id,
            employeeName: 'You',
            employeeId: authUser.$id,
            department: userProfile.department || '-',
            leaveType: doc.leaveType,
            startDate: doc.startDate,
            endDate: doc.endDate,
            duration: `${Math.ceil(
              (new Date(doc.endDate) - new Date(doc.startDate)) /
              (1000 * 60 * 60 * 24)
            ) + 1} day(s)`,
            reason: doc.reason,
            status: doc.status.toLowerCase(),
            submittedDate: doc.appliedAt, // This is the submission date
            // Store date components for filtering
            submittedYear: new Date(doc.appliedAt).getFullYear(),
            submittedMonth: new Date(doc.appliedAt).getMonth() + 1,
            submittedDay: new Date(doc.appliedAt).getDate()
          }));

          setLeaveRequests(mapped);
        }

      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  /* ================= FILTER LOGIC ================= */

  // Filter data using useMemo
  const filteredRequests = useMemo(() => {
    if (leaveRequests.length === 0) {
      return [];
    }

    let data = leaveRequests;

    // Apply search filter (admin only)
    if (userRole === 'admin' && filters.search) {
      const searchLower = filters.search.toLowerCase();
      data = data.filter(req =>
        req.employeeName.toLowerCase().includes(searchLower) ||
        req.department.toLowerCase().includes(searchLower) ||
        req.leaveType.toLowerCase().includes(searchLower) ||
        req.reason.toLowerCase().includes(searchLower)
      );
    }

    // Apply department filter (admin only)
    if (userRole === 'admin' && filters.department !== 'all') {
      data = data.filter(req =>
        req.department.toLowerCase() === filters.department.toLowerCase()
      );
    }

    // Apply status filter
    if (filters.status !== 'all') {
      data = data.filter(req => req.status === filters.status);
    }

    // Apply leave type filter
    if (filters.leaveType !== 'all') {
      data = data.filter(req => req.leaveType.toLowerCase() === filters.leaveType.toLowerCase());
    }

    // Apply date filter - Now filters by submission/applied date
    if (filters.selectedDate) {
      const selectedDate = new Date(filters.selectedDate);
      selectedDate.setHours(0, 0, 0, 0);
      
      data = data.filter(req => {
        const submittedDate = new Date(req.submittedDate);
        submittedDate.setHours(0, 0, 0, 0);
        return submittedDate.getTime() === selectedDate.getTime();
      });
    }

    // Apply month filter - Now filters by submission month
    if (filters.viewMode === 'month' || !filters.selectedDate) {
      const selectedMonth = filters.selectedMonth;
      const selectedYear = filters.selectedYear;
      
      data = data.filter(req => {
        return req.submittedMonth === selectedMonth &&
               req.submittedYear === selectedYear;
      });
    }

    return data;
  }, [leaveRequests, filters, userRole]);

  // Stats cards depend on filtered data
  const stats = {
    total: filteredRequests.length,
    pending: filteredRequests.filter(r => r.status === 'pending').length,
    approved: filteredRequests.filter(r => r.status === 'approved').length,
    rejected: filteredRequests.filter(r => r.status === 'rejected').length
  };

  /* ================= HANDLE FILTER CHANGES ================= */
  const handleFilterChange = (filterType, value) => {
    setFilters(prev => ({
      ...prev,
      [filterType]: value
    }));
  };

  const handleDateFilterChange = (type, value) => {
    setFilters(prev => {
      const newFilters = { ...prev };
      
      if (type === 'date') {
        if (value === '') {
          // When date is cleared, switch to month view
          newFilters.selectedDate = '';
          newFilters.viewMode = 'month';
        } else {
          // When date is selected, switch to date view
          newFilters.selectedDate = value;
          newFilters.viewMode = 'date';
          // Update month and year based on selected date
          const date = new Date(value);
          newFilters.selectedMonth = date.getMonth() + 1;
          newFilters.selectedYear = date.getFullYear();
        }
      } else if (type === 'month') {
        newFilters.selectedMonth = parseInt(value);
        newFilters.viewMode = 'month';
        // Clear specific date when switching to month view
        newFilters.selectedDate = '';
      } else if (type === 'year') {
        newFilters.selectedYear = parseInt(value);
        newFilters.viewMode = 'month';
        // Clear specific date when switching to month view
        newFilters.selectedDate = '';
      }
      
      return newFilters;
    });
  };

  const handleClearDateFilter = () => {
    setFilters(prev => ({
      ...prev,
      selectedDate: '',
      viewMode: 'month'
    }));
  };

  /* ================= EXPORT ================= */

  const handleExportReport = () => {
    if (userRole !== 'admin') return;
    
    const data = filteredRequests.map(req => ({
      'Employee Name': req.employeeName,
      'Employee ID': req.employeeId,
      Department: req.department,
      'Leave Type': req.leaveType,
      'Start Date': formatDate(req.startDate),
      'End Date': formatDate(req.endDate),
      Duration: req.duration,
      Reason: req.reason,
      Status: getStatusText(req.status),
      'Submitted Date': formatDate(req.submittedDate),
      'Days Left': calculateDaysRemaining(req.startDate, req.endDate)
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Leave Requests');
    
    const fileName = filters.viewMode === 'date' && filters.selectedDate
      ? `leave_requests_${filters.selectedDate}.xlsx`
      : `leave_requests_${filters.selectedMonth}_${filters.selectedYear}.xlsx`;
    
    XLSX.writeFile(wb, fileName);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white text-xl">
        Loading leave requests...
      </div>
    );
  }

  const isAdmin = userRole === 'admin';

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
        className={`fixed top-0 left-0 h-full z-50 transform transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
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
                <p className="text-gray-400 mt-1">Leave Requests</p>
              </div>
            </div>
            
            {/* Export button moved to far right of header - Admin only */}
            {isAdmin && (
              <div className="flex items-center">
                <button
                  onClick={handleExportReport}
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

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            {[
              { label: "Total Requests", value: stats.total },
              { label: "Pending", value: stats.pending },
              { label: "Approved", value: stats.approved },
              { label: "Rejected", value: stats.rejected }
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

          {/* Search & Filter Section - Admin only */}
          {isAdmin && (
            <div className="mb-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {/* Search Employees */}
                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-400">
                    Search Leave Requests
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Search by name, department, leave type..."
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
                      <option value="pending">Pending</option>
                      <option value="approved">Approved</option>
                      <option value="rejected">Rejected</option>
                    </select>
                    <div className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Leave Type Filter */}
                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-400">
                    Leave Type
                  </label>
                  <div className="relative">
                    <select
                      value={filters.leaveType}
                      onChange={(e) => handleFilterChange('leaveType', e.target.value)}
                      className="w-full px-4 py-2.5 rounded-lg text-sm text-white appearance-none transition-all focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                      style={{
                        background: '#1e1e3a',
                        border: '1px solid rgba(0, 243, 255, 0.2)'
                      }}
                    >
                      <option value="all">All Types</option>
                      <option value="Annual Leave">Annual Leave</option>
                      <option value="Sick Leave">Sick Leave</option>
                      <option value="Emergency Leave">Emergency Leave</option>
                      <option value="Maternity Leave">Maternity Leave</option>
                      <option value="Paternity Leave">Paternity Leave</option>
                      <option value="Personal Leave">Personal Leave</option>
                      <option value="Vacation">Vacation</option>
                    </select>
                    <div className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Leave Requests Table */}
        <div className="rounded-2xl overflow-hidden mb-8"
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
                Leave Requests {filters.selectedDate 
                  ? `(Submitted on ${formatDate(filters.selectedDate)})` 
                  : `(Submitted in ${new Date(filters.selectedYear, filters.selectedMonth - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })})`}
              </h3>
              <p className="text-sm text-gray-400">
                {isAdmin 
                  ? `Showing ${filteredRequests.length} of ${leaveRequests.length} requests` 
                  : 'Your leave requests'}
              </p>
            </div>
            
            {/* Date/Month/Year Filters - Available for both admin and employee */}
            <div className="flex flex-wrap gap-3">
              {/* Date Filter - Clearable */}
              <div>
                <label className="block text-sm font-medium mb-1 text-gray-400">Submission Date</label>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={filters.selectedDate}
                    onChange={(e) => handleDateFilterChange('date', e.target.value)}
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

              {/* Month Filter */}
              <div>
                <label className="block text-sm font-medium mb-1 text-gray-400">Month</label>
                <select
                  value={filters.selectedMonth}
                  onChange={(e) => handleDateFilterChange('month', e.target.value)}
                  className="px-3 py-2 rounded-lg text-sm text-white appearance-none transition-all focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                  style={{
                    background: '#1e1e3a',
                    border: '1px solid rgba(0, 243, 255, 0.2)'
                  }}
                >
                  
                  <option value="1">January</option>
                  <option value="2">February</option>
                  <option value="3">March</option>
                  <option value="4">April</option>
                  <option value="5">May</option>
                  <option value="6">June</option>
                  <option value="7">July</option>
                  <option value="8">August</option>
                  <option value="9">September</option>
                  <option value="10">October</option>
                  <option value="11">November</option>
                  <option value="12">December</option>
                </select>
              </div>

              {/* Year Filter */}
              <div>
                <label className="block text-sm font-medium mb-1 text-gray-400">Year</label>
                <select
                  value={filters.selectedYear}
                  onChange={(e) => handleDateFilterChange('year', e.target.value)}
                  className="px-3 py-2 rounded-lg text-sm text-white appearance-none transition-all focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                  style={{
                    background: '#1e1e3a',
                    border: '1px solid rgba(0, 243, 255, 0.2)'
                  }}
                >
                  {Array.from({ length: 10 }, (_, i) => {
                    const year = new Date().getFullYear() - 5 + i;
                    return (
                      <option key={year} value={year}>{year}</option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <div className="max-h-[500px] overflow-y-auto">
              <table className="w-full">
                <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                  <tr style={{ 
                    background: '#1e1e3a',
                    borderBottom: '1px solid rgba(0, 243, 255, 0.1)' 
                  }}>
                    {['Employee', 'Leave Type', 'Duration', 'Dates', 'Reason', 'Status', 'Days Left', 'Submitted'].map((header) => (
                      <th key={header} className="py-4 px-6 text-left">
                        <span className="text-sm font-semibold text-gray-400">{header}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredRequests.map((request) => (
                    <tr
                      key={request.id}
                      className="hover:bg-gray-800/30 transition-colors cursor-pointer"
                      onClick={() => handleViewDetails(request.id)}
                      style={{ borderBottom: '1px solid rgba(0, 243, 255, 0.05)' }}
                    >
                      {/* Employee */}
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-linear-to-r from-cyan-500 to-purple-600 flex items-center justify-center text-white font-bold">
                            {request.employeeName.charAt(0)}
                          </div>
                          <div>
                            <p className="font-medium text-white">{request.employeeName}</p>
                            <p className="text-xs" style={{ color: '#6c6c9c' }}>
                              {request.employeeId} • {request.department}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Leave Type */}
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-2">
                          <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${request.leaveType.includes('Annual') ? 'bg-blue-900/30 text-blue-400' :
                            request.leaveType.includes('Sick') ? 'bg-red-900/30 text-red-400' :
                              request.leaveType.includes('Emergency') ? 'bg-orange-900/30 text-orange-400' :
                                request.leaveType.includes('Maternity') ? 'bg-purple-900/30 text-purple-400' :
                                  'bg-gray-900/30 text-gray-400'
                            }`}>
                            {request.leaveType.includes('Annual') ? '🏖️' :
                              request.leaveType.includes('Sick') ? '🤒' :
                                request.leaveType.includes('Emergency') ? '🚨' :
                                  request.leaveType.includes('Maternity') ? '👶' : '📅'}
                          </span>
                          <p className="text-white">{request.leaveType}</p>
                        </div>
                      </td>

                      {/* Duration */}
                      <td className="py-4 px-6">
                        <p className="text-white font-medium">{request.duration}</p>
                      </td>

                      {/* Dates */}
                      <td className="py-4 px-6">
                        <div>
                          <p className="text-white">{formatDate(request.startDate)}</p>
                          <p className="text-xs" style={{ color: '#6c6c9c' }}>to</p>
                          <p className="text-white">{formatDate(request.endDate)}</p>
                        </div>
                      </td>

                      {/* Reason */}
                      <td className="py-4 px-6">
                        <p className="text-white line-clamp-2">{request.reason}</p>
                      </td>

                      {/* Status */}
                      <td className="py-4 px-6">
                        <span
                          className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(request.status)}`}
                        >
                          {getStatusText(request.status)}
                        </span>
                      </td>

                      {/* Days Left */}
                      <td className="py-4 px-6">
                        <p
                          className={`font-medium ${
                            calculateDaysRemaining(request.startDate, request.endDate) === 'Completed'
                              ? 'text-blue-400'
                              : calculateDaysRemaining(request.startDate, request.endDate) === 'Ongoing'
                                ? 'text-yellow-400'
                                : parseInt(calculateDaysRemaining(request.startDate, request.endDate)) < 3
                                  ? 'text-red-400'
                                  : parseInt(calculateDaysRemaining(request.startDate, request.endDate)) < 7
                                    ? 'text-yellow-400'
                                    : 'text-green-400'
                          }`}
                        >
                          {calculateDaysRemaining(request.startDate, request.endDate)}
                        </p>
                      </td>

                      {/* Submitted Date */}
                      <td className="py-4 px-6">
                        <p className="text-white">{formatDate(request.submittedDate)}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* No Results */}
              {filteredRequests.length === 0 && (
                <div className="py-12 text-center">
                  <div className="text-4xl mb-4">📋</div>
                  <p className="text-xl text-white mb-2">No leave requests found</p>
                  <p className="text-gray-400">Try adjusting your filters or search term</p>
                </div>
              )}
            </div>
          </div>

          {/* Table Footer */}
          {isAdmin && filteredRequests.length > 0 && (
            <div className="px-6 py-4 flex items-center justify-between"
              style={{
                background: 'rgba(21, 21, 43, 0.9)',
                borderTop: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <p className="text-sm" style={{ color: '#6c6c9c' }}>
                Showing <span className="text-white font-medium">{filteredRequests.length}</span> of <span className="text-white font-medium">{leaveRequests.length}</span> requests
              </p>
              <div className="flex items-center gap-2">
                <button className="px-3 py-1 rounded hover:bg-gray-800/50 transition-colors text-sm"
                  style={{ color: '#b0b0ff' }}
                >
                  ← Previous
                </button>
                <span className="px-3 py-1 rounded text-sm"
                  style={{
                    background: 'rgba(0, 243, 255, 0.1)',
                    color: '#00f3ff'
                  }}
                >
                  1
                </span>
                <button className="px-3 py-1 rounded hover:bg-gray-800/50 transition-colors text-sm"
                  style={{ color: '#b0b0ff' }}
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="pt-6 border-t text-center"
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

export default LeaveRequests;