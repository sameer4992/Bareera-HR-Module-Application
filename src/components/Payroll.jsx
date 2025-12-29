import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import Esidebar from './Esidebar';
import * as XLSX from 'xlsx';
import { databases, Query, account, ID } from '../lib/appwrite';

const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const USERS_COL = import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID;
const PAYROLL_COL = import.meta.env.VITE_APPWRITE_PAYROLL_COLLECTION_ID;
const ACTIVITIES_COL = import.meta.env.VITE_APPWRITE_ACTIVITIES_COLLECTION_ID;

const Payroll = () => {
  const navigate = useNavigate();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [userRole, setUserRole] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [payrollData, setPayrollData] = useState([]);
  const [selectedMonth, setSelectedMonth] = useState('All');
  const [selectedYear, setSelectedYear] = useState('All');
  const [loading, setLoading] = useState(true);
  const [processingPayment, setProcessingPayment] = useState(null);
  const [deletingRecord, setDeletingRecord] = useState(null);
  const [departments, setDepartments] = useState([]);
  
  // New filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All Departments');
  const [selectedStatus, setSelectedStatus] = useState('All Status');

  const toggleSidebar = () => setIsSidebarOpen(p => !p);
  const closeSidebar = () => setIsSidebarOpen(false);

  const handleNavigation = (path) => {
    navigate(path);
    closeSidebar();
  };

  // Month options - all 12 months
  const monthOptions = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  // Year options - 2025 to 2030
  const yearOptions = [];
  for (let year = 2025; year <= 2030; year++) {
    yearOptions.push(year.toString());
  }

  /* ================= LOAD USER + PAYROLL ================= */
  useEffect(() => {
    const load = async () => {
      try {
        // 1️⃣ Auth user
        const authUser = await account.get();

        // 2️⃣ User profile from users collection
        const userRes = await databases.listDocuments(
          DB_ID,
          USERS_COL,
          [Query.equal('email', authUser.email)]
        );

        if (userRes.total === 0) throw new Error('Profile not found');

        const userProfile = userRes.documents[0];
        const role = userProfile.role.toLowerCase();
        setUserRole(role);
        setCurrentUser(userProfile);

        // 3️⃣ Fetch payroll - for admin get all, for employee get only their records
        let payrollRes;
        if (role === 'admin') {
          payrollRes = await databases.listDocuments(DB_ID, PAYROLL_COL);
        } else {
          payrollRes = await databases.listDocuments(
            DB_ID,
            PAYROLL_COL,
            [Query.equal('userId', userProfile.$id)]
          );
        }

        // 4️⃣ Get all users for admin view - filter out admin users
        let usersMap = {};
        if (role === 'admin') {
          const usersRes = await databases.listDocuments(DB_ID, USERS_COL);
          // Filter out admin users - only include employees
          const employeeUsers = usersRes.documents.filter(user => 
            user.role.toLowerCase() !== 'admin'
          );
          employeeUsers.forEach(u => {
            usersMap[u.$id] = u;
          });
        }

        // 5️⃣ Process payroll data - only include employee payrolls
        const processedData = payrollRes.documents
          .map(doc => {
            const userData = usersMap[doc.userId];
            // Skip if userData doesn't exist (admin user)
            if (role === 'admin' && !userData) return null;
            
            // Parse monthYear if it exists
            let month = '', year = '';
            if (doc.monthYear) {
              const parts = doc.monthYear.split(' ');
              if (parts.length >= 2) {
                month = parts[0];
                year = parts[1];
              }
            }

            const finalUserData = role === 'admin' ? userData : userProfile;

            return {
              id: doc.$id,
              userId: doc.userId,
              employeeName: role === 'admin' 
                ? (finalUserData?.fullName || 'Unknown')
                : `${userProfile.fullName} (You)`,
              employeeEmail: finalUserData?.email || '',
              employeePhone: finalUserData?.phoneNumber || '',
              employeeId: finalUserData?.$id || userProfile.$id,
              department: finalUserData?.department || '—',
              baseSalary: doc.baseSalary || 0,
              additions: doc.additions || 0,
              deductions: doc.deductions || 0,
              netSalary: doc.netSalary || 0,
              status: doc.paid ? 'paid' : 'pending',
              paymentDate: doc.paymentDate || (doc.paid ? doc.$updatedAt : ''),
              monthYear: doc.monthYear || '',
              month: month,
              year: year,
              attendance: doc.attendance || 0,
              attendanceRate: doc.attendanceRate || '0%'
            };
          })
          .filter(item => item !== null); // Remove null items (admin payrolls)

        setPayrollData(processedData);
        
        // Extract unique departments from data
        const uniqueDepts = [...new Set(processedData.map(item => item.department).filter(Boolean))];
        setDepartments(uniqueDepts);

      } catch (err) {
        console.error('Payroll load failed', err);
        alert('Failed to load payroll data. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  /* ================= HELPERS ================= */
  const formatCurrency = (amount) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);

  const getStatusColor = (status) => {
    switch (status) {
      case 'paid': return 'bg-green-900/30 text-green-400';
      case 'pending': return 'bg-yellow-900/30 text-yellow-400';
      default: return 'bg-gray-900/30 text-gray-400';
    }
  };

  /* ================= FIELD CHECK ================= */
const checkPaymentDateField = async () => {
  try {
    // Get a sample document to see its structure
    const sample = await databases.listDocuments(DB_ID, PAYROLL_COL, [], 1);
    if (sample.total > 0) {
      const doc = sample.documents[0];
      console.log('Document structure:', Object.keys(doc));
      console.log('Has paymentDate?', 'paymentDate' in doc);
      return 'paymentDate' in doc;
    }
    return false;
  } catch (err) {
    console.error('Cannot check document structure:', err);
    return false;
  }
};

  const getStatusText = (s) =>
    s.charAt(0).toUpperCase() + s.slice(1);

  const formatDate = (dateString) =>
    dateString ? new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }) : 'Not paid';

  /* ================= FILTER ================= */
  const filteredData = payrollData.filter(p => {
    // Month and Year filters
    const monthMatch = selectedMonth === 'All' || p.month === selectedMonth;
    const yearMatch = selectedYear === 'All' || p.year === selectedYear;
    
    // Department filter
    const departmentMatch = selectedDepartment === 'All Departments' || 
                           p.department === selectedDepartment;
    
    // Status filter (using payroll status field)
    const statusMatch = selectedStatus === 'All Status' || 
                       p.status === selectedStatus.toLowerCase();
    
    // Search filter
    const searchMatch = searchQuery === '' || 
      p.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.employeeEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.employeePhone && p.employeePhone.includes(searchQuery));
    
    return monthMatch && yearMatch && departmentMatch && statusMatch && searchMatch;
  });

  // Get unique statuses from payroll data
  const statusOptions = ['All Status', 'Paid', 'Pending'];

/* ================= MAKE PAYMENT ================= */
const handleMakePayment = async (docId, employeeName) => {
  if (!window.confirm(`Mark payroll as paid for ${employeeName}?`)) return;
  
  setProcessingPayment(docId);
  try {
    // First check if paymentDate field exists
    const hasPaymentDateField = await checkPaymentDateField();
    
    // Prepare update data
    const updateData = { 
      paid: true 
    };
    
    // Only add paymentDate if field exists in schema
    if (hasPaymentDateField) {
      updateData.paymentDate = new Date().toISOString();
    }
    
    // Update the document
    await databases.updateDocument(
      DB_ID,
      PAYROLL_COL,
      docId,
      updateData
    );

    // Log activity
    try {
      await databases.createDocument(
        DB_ID,
        ACTIVITIES_COL,
        ID.unique(),
        {
          userId: currentUser?.$id || 'unknown',
          userName: currentUser?.fullName || 'Unknown',
          action: `Marked payroll as paid for ${employeeName}`,
          timestamp: new Date().toISOString(),
          details: JSON.stringify({ 
            payrollId: docId,
            employeeName: employeeName,
            status: 'paid'
          })
        }
      );
    } catch (logErr) {
      console.warn('Failed to log activity:', logErr);
    }

    // Update UI state
    setPayrollData(prev =>
      prev.map(p =>
        p.id === docId
          ? {
              ...p,
              status: 'paid',
              paymentDate: hasPaymentDateField ? new Date().toISOString() : p.paymentDate
            }
          : p
      )
    );
    
    alert(`✅ Payment marked as paid for ${employeeName}`);
    
  } catch (err) {
    console.error('Payment update failed', err);
    
    // Specific error messages
    if (err.message.includes('permission') || err.message.includes('authorized')) {
      alert('❌ Permission denied. Only administrators can update payroll.');
    } else if (err.message.includes('datetime') || err.message.includes('format')) {
      alert('❌ Data format error. The paymentDate field may not exist or has wrong type in database.');
    } else {
      alert(`❌ Payment could not be updated: ${err.message}`);
    }
  } finally {
    setProcessingPayment(null);
  }
};

  /* ================= DELETE RECORD ================= */
  const handleDeleteRecord = async (docId, employeeName) => {
    if (!window.confirm(`Are you sure you want to delete payroll record for ${employeeName}? This action cannot be undone.`)) return;
    
    setDeletingRecord(docId);
    try {
      await databases.deleteDocument(DB_ID, PAYROLL_COL, docId);

      // Log activity
      try {
        await databases.createDocument(
          DB_ID,
          ACTIVITIES_COL,
          ID.unique(),
          {
            userId: currentUser?.$id || 'unknown',
            userName: currentUser?.fullName || 'Unknown',
            action: `Deleted payroll record for ${employeeName}`,
            timestamp: new Date().toISOString(),
            details: JSON.stringify({ 
              payrollId: docId,
              employeeName: employeeName
            })
          }
        );
      } catch (logErr) {
        console.warn('Failed to log activity:', logErr);
      }

      setPayrollData(prev => prev.filter(p => p.id !== docId));
      
      alert(`✅ Payroll record deleted for ${employeeName}`);
    } catch (err) {
      console.error('Delete failed', err);
      alert('❌ Failed to delete record. Please check permissions and try again.');
    } finally {
      setDeletingRecord(null);
    }
  };

  /* ================= STATS ================= */
  const stats = {
    totalEmployees: filteredData.length,
    totalPayroll: filteredData.reduce((sum, p) => sum + p.netSalary, 0),
    paidEmployees: filteredData.filter(p => p.status === 'paid').length,
    pendingEmployees: filteredData.filter(p => p.status !== 'paid').length,
    totalAdditions: filteredData.reduce((sum, p) => sum + p.additions, 0),
    totalDeductions: filteredData.reduce((sum, p) => sum + p.deductions, 0)
  };

  /* ================= EXPORT ================= */
  const handleExportPayroll = () => {
    if (filteredData.length === 0) {
      alert('No data to export');
      return;
    }

    const data = filteredData.map(p => ({
      'Employee Name': p.employeeName,
      'Employee ID': p.employeeId,
      'Department': p.department,
      'Month': p.monthYear,
      'Base Salary': p.baseSalary,
      'Additions': p.additions,
      'Deductions': p.deductions,
      'Net Salary': p.netSalary,
      'Status': getStatusText(p.status),
      'Payment Date': p.paymentDate ? formatDate(p.paymentDate) : 'Not Paid',
      'Attendance': p.attendanceRate
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Payroll');
    
    // Auto-size columns
    const maxWidth = data.reduce((w, r) => Math.max(w, r['Employee Name'].length), 10);
    ws['!cols'] = [{ wch: maxWidth }, { wch: 15 }, { wch: 15 }, { wch: 12 }, 
                   { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, 
                   { wch: 10 }, { wch: 15 }, { wch: 10 }];
    
    const fileName = `payroll_${selectedMonth === 'All' ? 'AllMonths' : selectedMonth}_${selectedYear === 'All' ? 'AllYears' : selectedYear}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  const getNextPayrollDate = () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth();
    const day = today.getDate();

    const payrollMonth = day > 15 ? month + 1 : month;
    const payrollYear = payrollMonth > 11 ? year + 1 : year;
    const adjustedMonth = payrollMonth % 12;

    return new Date(payrollYear, adjustedMonth, 15).toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  };

  // Clear filters function
  const clearFilters = () => {
    setSelectedMonth('All');
    setSelectedYear('All');
    setSelectedDepartment('All Departments');
    setSelectedStatus('All Status');
    setSearchQuery('');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white text-xl">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-400 mx-auto mb-4"></div>
          Loading payroll data...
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
      {/* Sidebar Drawer */}
      <div
        className={`fixed top-0 left-0 h-full z-50 transform transition-transform duration-300 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
         {userRole === 'admin' ? (
          <Sidebar onNavigate={handleNavigation} onClose={closeSidebar} />
        ) : (
          <Esidebar onNavigate={handleNavigation} onClose={closeSidebar} />
        )}
      </div>

      {/* Dark overlay when sidebar is open */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40"
          style={{ background: 'rgba(0, 0, 0, 0.5)' }}
          onClick={closeSidebar}
        />
      )}

      {/* Main Content */}
      <div className="relative z-30 p-4 md:p-6">
        {/* Header */}
        <div className="mb-6 md:mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-4">
              {/* Sidebar toggle (hamburger) */}
              <button
                onClick={toggleSidebar}
                className="p-2 rounded-xl border transition-all hover:-translate-y-0.5 hover:shadow-lg"
                style={{
                  borderColor: 'rgba(0, 243, 255, 0.25)',
                  background: 'rgba(10, 10, 26, 0.9)'
                }}
                aria-label="Toggle sidebar"
              >
                <div className="space-y-1">
                  <span className="block w-5 h-0.5 bg-cyan-400 rounded-full"></span>
                  <span className="block w-4 h-0.5 bg-cyan-400 rounded-full"></span>
                  <span className="block w-6 h-0.5 bg-cyan-400 rounded-full"></span>
                </div>
              </button>

              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-white">Bareera Intl.</h1>
                <p className="text-gray-400 mt-1 text-sm md:text-base">Payroll Management</p>
              </div>
            </div>
            
            {/* Export to Excel button moved to far right - ADMIN ONLY */}
            {userRole === 'admin' && (
              <div className="flex items-center gap-3">
                {(selectedMonth !== 'All' || selectedYear !== 'All' || selectedDepartment !== 'All Departments' || selectedStatus !== 'All Status' || searchQuery) && (
                  <button
                    onClick={clearFilters}
                    className="px-3 py-1.5 rounded-lg text-sm font-medium transition-all hover:translate-y-[-px] flex items-center gap-2"
                    style={{
                      background: 'rgba(255, 68, 68, 0.1)',
                      color: '#ff4444',
                      border: '1px solid rgba(255, 68, 68, 0.2)'
                    }}
                  >
                    ❌ Clear Filters
                  </button>
                )}
                <button
                  onClick={handleExportPayroll}
                  disabled={filteredData.length === 0}
                  className={`px-4 py-2.5 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
                    filteredData.length === 0 
                      ? 'opacity-50 cursor-not-allowed' 
                      : 'hover:opacity-90 hover:translate-y-[-px]'
                  }`}
                  style={{
                    background: 'rgba(0, 255, 157, 0.1)',
                    color: '#00ff9d',
                    border: '1px solid rgba(0, 255, 157, 0.2)'
                  }}
                >
                  📊 Export to Excel
                </button>
              </div>
            )}
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-6 md:mb-8">
            {[
              { label: "Total Payroll", value: formatCurrency(stats.totalPayroll)},
              { label: "Total Employees", value: stats.totalEmployees},
              { label: "Paid", value: stats.paidEmployees},
              { label: "Pending", value: stats.pendingEmployees}
            ].map((stat, index) => (
              <div
                key={index}
                className="rounded-xl p-4 md:p-5 transition-all hover:-translate-y-1 hover:shadow-xl"
                style={{
                  background: '#1e1e3a',
                  border: '1px solid rgba(0, 243, 255, 0.1)'
                }}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs md:text-sm text-gray-400 mb-1">{stat.label}</p>
                    <p className="text-lg md:text-2xl font-bold text-white">{stat.value}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Filters Row - ADMIN ONLY */}
        {userRole === 'admin' && (
          <div className="mb-6 p-4 rounded-2xl"
            style={{
              background: '#1e1e3a',
              border: '1px solid rgba(0, 243, 255, 0.1)'
            }}
          >
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
              {/* Search Employees - ADMIN ONLY */}
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">
                  Search Employees
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by name, email, or phone.."
                    className="w-full pl-10 pr-4 py-2.5 rounded-lg text-white text-sm transition-all"
                    style={{
                      background: '#0a0a1a',
                      border: '1px solid rgba(0, 243, 255, 0.2)'
                    }}
                  />
                  <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400">
                    🔍
                  </span>
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {/* Department Filter - ADMIN ONLY */}
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">
                  Department
                </label>
                <select
                  value={selectedDepartment}
                  onChange={(e) => setSelectedDepartment(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg text-white text-sm transition-all"
                  style={{
                    background: '#0a0a1a',
                    border: '1px solid rgba(0, 243, 255, 0.2)'
                  }}
                >
                  <option value="All Departments">All Departments</option>
                  {departments.map(dept => (
                    <option key={dept} value={dept}>{dept}</option>
                  ))}
                </select>
              </div>

              {/* Status Filter - ADMIN ONLY */}
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">
                  Status
                </label>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg text-white text-sm transition-all"
                  style={{
                    background: '#0a0a1a',
                    border: '1px solid rgba(0, 243, 255, 0.2)'
                  }}
                >
                  {statusOptions.map(status => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </div>

              {/* Empty column to maintain layout */}
              <div></div>
            </div>

            {/* Active filters display - ADMIN ONLY */}
            {(selectedMonth !== 'All' || selectedYear !== 'All' || selectedDepartment !== 'All Departments' || selectedStatus !== 'All Status' || searchQuery) && (
              <div className="flex flex-wrap items-center gap-2 text-sm text-gray-400 pt-2 border-t"
                style={{ borderColor: 'rgba(0, 243, 255, 0.1)' }}
              >
                <span className="text-gray-300">Active filters:</span>
                {selectedMonth !== 'All' && (
                  <span className="px-2 py-1 rounded-full bg-blue-900/30 text-blue-400 text-xs">
                    Month: {selectedMonth}
                  </span>
                )}
                {selectedYear !== 'All' && (
                  <span className="px-2 py-1 rounded-full bg-purple-900/30 text-purple-400 text-xs">
                    Year: {selectedYear}
                  </span>
                )}
                {selectedDepartment !== 'All Departments' && (
                  <span className="px-2 py-1 rounded-full bg-cyan-900/30 text-cyan-400 text-xs">
                    Dept: {selectedDepartment}
                  </span>
                )}
                {selectedStatus !== 'All Status' && (
                  <span className="px-2 py-1 rounded-full bg-green-900/30 text-green-400 text-xs">
                    Status: {selectedStatus}
                  </span>
                )}
                {searchQuery && (
                  <span className="px-2 py-1 rounded-full bg-yellow-900/30 text-yellow-400 text-xs">
                    Search: "{searchQuery}"
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Controls Row */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
          <div className="text-sm text-gray-400">
            Viewing: {userRole === 'admin' ? 'All Employees' : 'Your Payroll'} | 
            Records: {filteredData.length} | 
            Next Payroll: <span className="text-cyan-300">{getNextPayrollDate()}</span>
          </div>
          
          {userRole === 'admin' && (
            <div className="flex items-center gap-3 text-sm text-gray-400">
              <span>Filtered by:</span>
              {selectedMonth !== 'All' && <span className="text-cyan-300">{selectedMonth}</span>}
              {selectedYear !== 'All' && <span className="text-purple-300">{selectedYear}</span>}
              {selectedDepartment !== 'All Departments' && <span className="text-blue-300">{selectedDepartment}</span>}
              {selectedStatus !== 'All Status' && <span className="text-green-300">{selectedStatus}</span>}
              {searchQuery && <span className="text-yellow-300">"{searchQuery}"</span>}
            </div>
          )}
        </div>

        {/* Payroll Table */}
        <div className="rounded-2xl overflow-hidden mb-6 md:mb-8"
          style={{
            background: '#1e1e3a',
            border: '1px solid rgba(0, 243, 255, 0.1)'
          }}
        >
          {/* Table Header */}
          <div className="px-4 md:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            style={{
              background: 'rgba(21, 21, 43, 0.9)',
              borderBottom: '1px solid rgba(0, 243, 255, 0.1)'
            }}
          >
            <div>
              <h3 className="text-base md:text-lg font-bold text-white">
                Payroll Details
              </h3>
              <p className="text-xs md:text-sm text-gray-400">
                Showing {filteredData.length} employee{filteredData.length !== 1 ? 's' : ''}
                {selectedMonth !== 'All' && ` for ${selectedMonth}`}
                {selectedYear !== 'All' && ` ${selectedYear}`}
              </p>
            </div>

            {/* Month & Year Filters - Moved here for both admin and employees */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 md:gap-4 text-sm text-gray-400">
              <div className="flex items-center gap-2">
                <span className="text-gray-300">Month:</span>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-3 py-1.5 rounded-lg text-sm outline-none bg-gray-900 text-white border border-cyan-500/30"
                >
                  <option value="All" className="bg-gray-900">All Months</option>
                  {monthOptions.map((month) => (
                    <option key={month} value={month} className="bg-gray-900">
                      {month}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-gray-300">Year:</span>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="px-3 py-1.5 rounded-lg text-sm outline-none bg-gray-900 text-white border border-cyan-500/30"
                >
                  <option value="All" className="bg-gray-900">All Years</option>
                  {yearOptions.map((year) => (
                    <option key={year} value={year} className="bg-gray-900">
                      {year}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto overflow-y-auto max-h-[500px]">
            <table className="w-full">
              <thead>
                <tr
                  style={{
                    borderBottom: '1px solid rgba(0, 243, 255, 0.1)',
                    background: 'rgba(21, 21, 43, 0.95)',
                    position: 'sticky',
                    top: 0,
                    zIndex: 10
                  }}
                >
                  {[
                    'Employee',
                    'Department',
                    'Month',
                    'Base Salary',
                    'Attendance',
                    'Additions',
                    'Deductions',
                    'Net Salary',
                    'Status',
                    'Actions'
                  ].map((header) => (
                    <th key={header} className="py-3 px-4 md:py-4 md:px-6 text-left">
                      <span className="text-xs md:text-sm font-semibold text-gray-400">{header}</span>
                    </th>
                  ))}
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
                    <td className="py-3 px-4 md:py-4 md:px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-linear-to-r from-cyan-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm md:text-base">
                          {employee.employeeName.charAt(0)}
                        </div>
                        <div>
                          <p className="font-medium text-white text-sm md:text-base">{employee.employeeName}</p>
                          <p className="text-xs" style={{ color: '#6c6c9c' }}>
                            {employee.employeeId.length > 8 ? `${employee.employeeId.substring(0, 8)}...` : employee.employeeId}
                          </p>
                        </div>
                      </div>
                    </td>
                    
                    {/* Department */}
                    <td className="py-3 px-4 md:py-4 md:px-6">
                      <span className="px-2 py-1 rounded-full text-xs md:text-sm"
                        style={{
                          background: 'rgba(0, 243, 255, 0.1)',
                          color: '#00f3ff'
                        }}
                      >
                        {employee.department}
                      </span>
                    </td>
                    
                    {/* Month */}
                    <td className="py-3 px-4 md:py-4 md:px-6">
                      <p className="text-white font-medium text-sm md:text-base">{employee.monthYear || 'N/A'}</p>
                      <p className="text-xs" style={{ color: '#6c6c9c' }}>Payroll Period</p>
                    </td>
                    
                    {/* Base Salary */}
                    <td className="py-3 px-4 md:py-4 md:px-6">
                      <p className="text-white font-medium text-sm md:text-base">{formatCurrency(employee.baseSalary)}</p>
                      <p className="text-xs" style={{ color: '#6c6c9c' }}>Annual</p>
                    </td>
                    
                    {/* Attendance */}
                    <td className="py-3 px-4 md:py-4 md:px-6">
                      <div>
                        <span className="text-white text-sm md:text-base">{employee.attendanceRate}</span>
                        <p className="text-xs" style={{ color: '#6c6c9c' }}>{employee.attendance} days</p>
                      </div>
                    </td>
                    
                    {/* Additions */}
                    <td className="py-3 px-4 md:py-4 md:px-6">
                      <div>
                        <span className="text-green-400 font-medium text-sm md:text-base">+{formatCurrency(employee.additions)}</span>
                        <p className="text-xs" style={{ color: '#6c6c9c' }}>Bonuses & OT</p>
                      </div>
                    </td>
                    
                    {/* Deductions */}
                    <td className="py-3 px-4 md:py-4 md:px-6">
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs md:text-sm">
                          <span className="text-gray-400">Total Deductions</span>
                          <span className="text-red-400">-{formatCurrency(employee.deductions)}</span>
                        </div>
                      </div>
                    </td>
                    
                    {/* Net Salary */}
                    <td className="py-3 px-4 md:py-4 md:px-6">
                      <div className="text-center">
                        <p className="text-lg md:text-2xl font-bold text-white">{formatCurrency(employee.netSalary)}</p>
                        <p className="text-xs" style={{ color: '#6c6c9c' }}>Monthly</p>
                      </div>
                    </td>
                    
                    {/* Status */}
                    <td className="py-3 px-4 md:py-4 md:px-6">
                      <div className="space-y-1">
                        <span className={`px-2 py-1 rounded-full text-xs md:text-sm font-medium ${getStatusColor(employee.status)}`}>
                          {getStatusText(employee.status)}
                        </span>
                        <p className="text-xs" style={{ color: '#6c6c9c' }}>
                          {employee.paymentDate ? `Paid on ${formatDate(employee.paymentDate)}` : 'Awaiting payment'}
                        </p>
                      </div>
                    </td>
                    
                    {/* Actions */}
                    <td className="py-3 px-4 md:py-4 md:px-6">
                      <div className="flex flex-col gap-2">
                        {employee.status !== 'paid' && userRole === 'admin' && (
                          <button
                            onClick={() => handleMakePayment(employee.id, employee.employeeName)}
                            disabled={processingPayment === employee.id}
                            className={`px-3 py-1.5 rounded text-xs md:text-sm transition-colors flex items-center justify-center gap-2 ${
                              processingPayment === employee.id 
                                ? 'opacity-50 cursor-not-allowed' 
                                : 'hover:bg-green-900/30'
                            }`}
                            style={{
                              color: '#00ff9d',
                              border: '1px solid rgba(0, 255, 157, 0.2)'
                            }}
                          >
                            {processingPayment === employee.id ? (
                              <>
                                <span className="animate-spin h-3 w-3 border-2 border-green-400 border-t-transparent rounded-full"></span>
                                Processing...
                              </>
                            ) : (
                              '💳 Make Payment'
                            )}
                          </button>
                        )}
                        
                        {userRole === 'admin' && (
                          <button
                            onClick={() => handleDeleteRecord(employee.id, employee.employeeName)}
                            disabled={deletingRecord === employee.id}
                            className={`px-3 py-1.5 rounded text-xs md:text-sm transition-colors flex items-center justify-center gap-2 ${
                              deletingRecord === employee.id 
                                ? 'opacity-50 cursor-not-allowed' 
                                : 'hover:bg-red-900/30'
                            }`}
                            style={{
                              color: '#ff4444',
                              border: '1px solid rgba(255, 68, 68, 0.2)'
                            }}
                          >
                            {deletingRecord === employee.id ? (
                              <>
                                <span className="animate-spin h-3 w-3 border-2 border-red-400 border-t-transparent rounded-full"></span>
                                Deleting...
                              </>
                            ) : (
                              '🗑️ Delete Record'
                            )}
                          </button>
                        )}
                        
                        {employee.status === 'paid' && userRole !== 'admin' && (
                          <span className="text-xs text-gray-400 text-center">Payment completed</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* No Results */}
            {filteredData.length === 0 && (
              <div className="py-12 text-center">
                <div className="text-4xl mb-4">📊</div>
                <p className="text-xl text-white mb-2">No payroll records found</p>
                <p className="text-gray-400">
                  Try adjusting your filters or search criteria
                </p>
                {(selectedMonth !== 'All' || selectedYear !== 'All' || selectedDepartment !== 'All Departments' || selectedStatus !== 'All Status' || searchQuery) && (
                  <button
                    onClick={clearFilters}
                    className="mt-4 px-4 py-2 rounded-lg text-sm font-medium transition-all hover:translate-y-[-px]"
                    style={{
                      background: 'rgba(0, 243, 255, 0.1)',
                      color: '#00f3ff',
                      border: '1px solid rgba(0, 243, 255, 0.2)'
                    }}
                  >
                    ❌ Clear All Filters
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Table Footer */}
          <div className="px-4 md:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            style={{
              background: 'rgba(21, 21, 43, 0.9)',
              borderTop: '1px solid rgba(0, 243, 255, 0.1)'
            }}
          >
            <div>
              <p className="text-xs md:text-sm" style={{ color: '#6c6c9c' }}>
                Total for selected filters:{" "}
                <span className="text-white font-medium">
                  {formatCurrency(stats.totalPayroll)}
                </span>
              </p>
              <p className="text-xs" style={{ color: '#6c6c9c' }}>
                Showing {filteredData.length} of {payrollData.length} records
              </p>
            </div>
            <div className="text-sm text-gray-400 flex flex-col items-end">
              <p>Additions: <span className="text-green-400">{formatCurrency(stats.totalAdditions)}</span></p>
              <p>Deductions: <span className="text-red-400">{formatCurrency(stats.totalDeductions)}</span></p>
            </div>
          </div>
        </div>

        {/* Summary and Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8">
          {/* Department Breakdown */}
          <div className="lg:col-span-2 rounded-2xl p-4 md:p-6"
            style={{
              background: '#1e1e3a',
              border: '1px solid rgba(0, 243, 255, 0.1)'
            }}
          >
            <h3 className="text-base md:text-lg font-bold text-white mb-4 md:mb-6">Department Payroll Breakdown</h3>
            <div className="space-y-4">
              {departments.length > 0 ? (
                departments
                  .filter(dept => selectedDepartment === 'All Departments' || dept === selectedDepartment)
                  .map((dept) => {
                    const deptEmployees = filteredData.filter(emp => emp.department === dept);
                    const total = deptEmployees.reduce((sum, emp) => sum + emp.netSalary, 0);
                    const overall = filteredData.reduce((sum, emp) => sum + emp.netSalary, 0) || 1;
                    const percentage = Math.round((total / overall) * 100);
                    
                    return (
                      <div key={dept} className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <div className="flex items-center gap-3">
                            <span className="w-7 h-7 md:w-8 md:h-8 rounded-lg flex items-center justify-center text-sm"
                              style={{
                                background: 'rgba(0, 243, 255, 0.1)',
                                color: '#00f3ff'
                              }}
                            >
                              {dept.charAt(0)}
                            </span>
                            <span className="text-white font-medium">{dept}</span>
                          </div>
                          <div className="text-right">
                            <span className="text-white font-medium">{formatCurrency(total)}</span>
                            <span className="text-gray-400 ml-2">({deptEmployees.length})</span>
                          </div>
                        </div>
                        <div className="h-2 rounded-full overflow-hidden"
                          style={{ background: 'rgba(255, 255, 255, 0.1)' }}
                        >
                          <div
                            className="h-full rounded-full transition-all duration-1000"
                            style={{
                              background: 'linear-gradient(to right, #00f3ff, #9d4edd)',
                              width: `${percentage}%`
                            }}
                          ></div>
                        </div>
                      </div>
                    );
                  })
              ) : (
                <p className="text-gray-400 text-center py-4">No department data available</p>
              )}
            </div>
          </div>

          {/* Quick Stats */}
          <div className="rounded-2xl p-4 md:p-6"
            style={{
              background: '#1e1e3a',
              border: '1px solid rgba(0, 243, 255, 0.1)'
            }}
          >
            <h3 className="text-base md:text-lg font-bold text-white mb-4 md:mb-6">📈 Quick Stats</h3>
            <div className="space-y-6">
              <div>
                <p className="text-sm text-gray-400 mb-2">
                  Average Salary
                </p>
                <p className="text-xl md:text-2xl font-bold text-white">
                  {filteredData.length > 0
                    ? formatCurrency(stats.totalPayroll / filteredData.length)
                    : formatCurrency(0)}
                </p>
              </div>
              
              <div className="space-y-4">
                {[
                  { 
                    label: "Highest Salary", 
                    value: filteredData.length > 0 
                      ? formatCurrency(Math.max(...filteredData.map(emp => emp.netSalary))) 
                      : formatCurrency(0) 
                  },
                  { 
                    label: "Lowest Salary", 
                    value: filteredData.length > 0 
                      ? formatCurrency(Math.min(...filteredData.map(emp => emp.netSalary))) 
                      : formatCurrency(0) 
                  },
                  { 
                    label: "Total Additions", 
                    value: formatCurrency(stats.totalAdditions)
                  },
                  { 
                    label: "Total Deductions", 
                    value: formatCurrency(stats.totalDeductions)
                  },
                  { 
                    label: "Paid Ratio", 
                    value: filteredData.length > 0
                      ? `${Math.round((stats.paidEmployees / filteredData.length) * 100)}%`
                      : '0%'
                  }
                ].map((stat, index) => (
                  <div key={index} className="flex justify-between text-sm">
                    <span className="text-gray-400">{stat.label}</span>
                    <span className="text-white font-medium">{stat.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="mt-6 md:mt-8 pt-4 md:pt-6 border-t text-center"
          style={{ borderColor: 'rgba(0, 243, 255, 0.1)' }}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="text-left">
              <p className="text-xs md:text-sm" style={{ color: '#6c6c9c' }}>
                Bareera Intl. - Codecraft Studios Pakistan (CSP) {new Date().getFullYear()}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Role: <span className="text-cyan-300">{userRole}</span> | 
                Records: <span className="text-cyan-300">{payrollData.length}</span>
              </p>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                <p className="text-xs md:text-sm" style={{ color: '#6c6c9c' }}>
                  System: <span className="text-green-400">Live</span>
                </p>
              </div>
              <div className="text-xs text-gray-500">
                Data as of {new Date().toLocaleDateString()}
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default Payroll;