// src/components/AccountManagement.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  databases, 
  Query, 
  ID
} from '../lib/appwrite';
import { useCurrentUser } from '../hooks/useCurrentUser';
import Sidebar from './Sidebar';

const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const USERS_COL = import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID;
const ACTIVITIES_COL = import.meta.env.VITE_APPWRITE_ACTIVITIES_COLLECTION_ID;

const AccountManagement = () => {
  const navigate = useNavigate();
  const { profile } = useCurrentUser();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedRole, setSelectedRole] = useState('all');
  
  // State for employees
  const [employees, setEmployees] = useState([]);
  const [filteredEmployees, setFilteredEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  
  // State for modals
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  
  // State for selected employee
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [newRole, setNewRole] = useState('');
  
  // State for feedback
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Fetch all employees with proper status handling
  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const employeesResponse = await databases.listDocuments(DB_ID, USERS_COL);
      
      // Map documents with proper status handling
      const mappedEmployees = employeesResponse.documents.map(doc => ({
        ...doc,
        // Ensure status is properly mapped
        status: doc.status || 'Active' // Default to 'Active' if not specified
      }));
      
      setEmployees(mappedEmployees);
      setFilteredEmployees(mappedEmployees);
      
      // Extract unique departments
      const depts = [...new Set(mappedEmployees
        .map(employee => employee.department)
        .filter(dept => dept && dept.trim() !== '')
      )];
      setDepartments(depts);
      
    } catch (error) {
      console.error('Error fetching employees:', error);
      setErrorMessage('Failed to load employees');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  // Filter employees based on search and filters
  useEffect(() => {
    let filtered = employees;
    
    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(employee => 
        employee.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        employee.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        employee.phoneNumber?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }
    
    // Department filter
    if (selectedDepartment !== 'all') {
      filtered = filtered.filter(employee => employee.department === selectedDepartment);
    }
    
    // Status filter - Handle case-insensitive comparison
    if (selectedStatus !== 'all') {
      filtered = filtered.filter(employee => 
        (employee.status || '').toLowerCase() === selectedStatus.toLowerCase()
      );
    }
    
    // Role filter - Handle case-insensitive comparison
    if (selectedRole !== 'all') {
      filtered = filtered.filter(employee => 
        (employee.role || '').toLowerCase() === selectedRole.toLowerCase()
      );
    }
    
    setFilteredEmployees(filtered);
  }, [searchTerm, selectedDepartment, selectedStatus, selectedRole, employees]);

  // Log activity
  const logActivity = async (action, details = {}) => {
    try {
      await databases.createDocument(
        DB_ID,
        ACTIVITIES_COL,
        ID.unique(),
        {
          userId: profile?.$id || 'admin',
          userName: profile?.fullName || 'Admin',
          action: action,
          timestamp: new Date().toISOString(),
          details: JSON.stringify(details)
        }
      );
    } catch (logErr) {
      console.warn('Failed to log activity:', logErr);
    }
  };

  // Handle password reset - DEMO ONLY
  const handlePasswordReset = async () => {
    if (!selectedEmployee) return;
    
    // Demo message - feature coming soon
    setSuccessMessage('Password reset feature coming soon - This is a demo');
    setShowPasswordModal(false);
    
    // Clear form
    setNewPassword('');
    setConfirmPassword('');
    setSelectedEmployee(null);
  };

  // Handle status change
  const handleStatusChange = async () => {
    if (!selectedEmployee || !newStatus) return;
    
    setIsProcessing(true);
    try {
      await databases.updateDocument(
        DB_ID,
        USERS_COL,
        selectedEmployee.$id,
        { status: newStatus }
      );
      
      // Update local state
      setEmployees(prev => prev.map(employee => 
        employee.$id === selectedEmployee.$id 
          ? { ...employee, status: newStatus }
          : employee
      ));
      
      // Log activity
      await logActivity('Changed employee status', {
        targetEmployeeId: selectedEmployee.$id,
        targetEmployeeName: selectedEmployee.fullName,
        oldStatus: selectedEmployee.status,
        newStatus: newStatus
      });
      
      setSuccessMessage(`Status updated to ${newStatus} for ${selectedEmployee.fullName}`);
      setShowStatusModal(false);
      setSelectedEmployee(null);
      setNewStatus('');
      
    } catch (error) {
      console.error('Error updating status:', error);
      setErrorMessage(error.message || 'Failed to update status');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle role change
  const handleRoleChange = async () => {
    if (!selectedEmployee || !newRole) return;
    
    setIsProcessing(true);
    try {
      await databases.updateDocument(
        DB_ID,
        USERS_COL,
        selectedEmployee.$id,
        { role: newRole }
      );
      
      // Update local state
      setEmployees(prev => prev.map(employee => 
        employee.$id === selectedEmployee.$id 
          ? { ...employee, role: newRole }
          : employee
      ));
      
      // Log activity
      await logActivity('Changed employee role', {
        targetEmployeeId: selectedEmployee.$id,
        targetEmployeeName: selectedEmployee.fullName,
        oldRole: selectedEmployee.role,
        newRole: newRole
      });
      
      setSuccessMessage(`Role updated to ${newRole} for ${selectedEmployee.fullName}`);
      setShowRoleModal(false);
      setSelectedEmployee(null);
      setNewRole('');
      
    } catch (error) {
      console.error('Error updating role:', error);
      setErrorMessage(error.message || 'Failed to update role');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle delete employee (soft delete - just change status)
  const handleDeleteEmployee = async () => {
    if (!selectedEmployee) return;
    
    setIsProcessing(true);
    try {
      // Instead of deleting, mark as inactive (soft delete)
      await databases.updateDocument(
        DB_ID,
        USERS_COL,
        selectedEmployee.$id,
        { status: 'Inactive' } // Capitalized to match your schema
      );
      
      // Update local state
      setEmployees(prev => prev.map(employee => 
        employee.$id === selectedEmployee.$id 
          ? { ...employee, status: 'Inactive' }
          : employee
      ));
      
      // Log activity
      await logActivity('Deactivated employee account', {
        targetEmployeeId: selectedEmployee.$id,
        targetEmployeeName: selectedEmployee.fullName,
        targetEmployeeEmail: selectedEmployee.email
      });
      
      setSuccessMessage(`Account deactivated for ${selectedEmployee.fullName}`);
      setShowDeleteModal(false);
      setSelectedEmployee(null);
      
    } catch (error) {
      console.error('Error deactivating employee:', error);
      setErrorMessage(error.message || 'Failed to deactivate employee');
    } finally {
      setIsProcessing(false);
    }
  };

  // Export employees to Excel
  const exportToExcel = () => {
    const headers = ['Name', 'Email', 'Role', 'Department', 'Status', 'Phone', 'Join Date'];
    const csvData = filteredEmployees.map(employee => [
      `"${employee.fullName}"`,
      `"${employee.email}"`,
      `"${employee.role}"`,
      `"${employee.department || 'N/A'}"`,
      `"${employee.status || 'Active'}"`,
      `"${employee.phoneNumber || 'N/A'}"`,
      `"${new Date(employee.dateJoined).toLocaleDateString()}"`
    ]);
    
    const csvContent = [
      headers.join(','),
      ...csvData.map(row => row.join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `employees_export_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  // Open modals
  const openPasswordModal = (employee) => {
    setSelectedEmployee(employee);
    setShowPasswordModal(true);
  };

  const openStatusModal = (employee) => {
    setSelectedEmployee(employee);
    setNewStatus(employee.status || 'Active');
    setShowStatusModal(true);
  };

  const openRoleModal = (employee) => {
    setSelectedEmployee(employee);
    setNewRole(employee.role);
    setShowRoleModal(true);
  };

  const openDeleteModal = (employee) => {
    setSelectedEmployee(employee);
    setShowDeleteModal(true);
  };

  // Calculate stats correctly
  const calculateStats = () => {
    const totalEmployees = employees.length;
    
    // Count active employees - case-insensitive check
    const activeCount = employees.filter(e => 
      (e.status || '').toLowerCase() === 'active'
    ).length;
    
    // Count admins - case-insensitive check
    const adminCount = employees.filter(e => 
      (e.role || '').toLowerCase() === 'admin'
    ).length;
    
    // Count employees (non-admins) - case-insensitive check
    const employeeCount = employees.filter(e => 
      (e.role || '').toLowerCase() !== 'admin' && 
      (e.role || '').toLowerCase() !== 'manager'
    ).length;
    
    // Count managers - case-insensitive check
    const managerCount = employees.filter(e => 
      (e.role || '').toLowerCase() === 'manager'
    ).length;
    
    return {
      totalEmployees,
      activeCount,
      adminCount,
      employeeCount,
      managerCount
    };
  };

  const stats = calculateStats();

  // Clear messages after timeout
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(''), 3000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  useEffect(() => {
    if (errorMessage) {
      const timer = setTimeout(() => setErrorMessage(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [errorMessage]);

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white text-xl">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-400 mx-auto mb-4"></div>
          Loading account management...
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen relative"
      style={{
        background: "#0a0a1a",
        backgroundImage: `
          radial-gradient(circle at 10% 20%, rgba(157, 78, 221, 0.1) 0%, transparent 20%),
          radial-gradient(circle at 90% 80%, rgba(0, 243, 255, 0.1) 0%, transparent 20%)
        `,
      }}
    >
      {/* Custom scrollbar styling */}
      <style jsx>{`
        .scrollbar-custom::-webkit-scrollbar {
          width: 6px;
        }
        .scrollbar-custom::-webkit-scrollbar-track {
          background: rgba(30, 30, 58, 0.5);
        }
        .scrollbar-custom::-webkit-scrollbar-thumb {
          background: rgba(0, 243, 255, 0.3);
          border-radius: 3px;
        }
        .scrollbar-custom::-webkit-scrollbar-thumb:hover {
          background: rgba(0, 243, 255, 0.5);
        }
        @keyframes modalFadeIn {
          from {
            opacity: 0;
            transform: translateY(-20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .modal-fade-in {
          animation: modalFadeIn 0.3s ease-out;
        }
        .table-row-hover:hover {
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(0, 243, 255, 0.1);
          transition: all 0.2s ease;
        }
      `}</style>

      {/* Sidebar Drawer */}
      <div
        className={`fixed top-0 left-0 h-full z-50 transform transition-transform duration-300 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <Sidebar 
          onNavigate={(path) => {
            navigate(path);
            setIsSidebarOpen(false);
          }} 
          onClose={() => setIsSidebarOpen(false)} 
        />
      </div>

      {/* Dark overlay when sidebar is open */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40"
          style={{ background: 'rgba(0, 0, 0, 0.5)' }}
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <div className="relative z-30 p-6">
        {/* Header */}
        <div className="mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-4">
              {/* Sidebar toggle */}
              <button
                onClick={() => setIsSidebarOpen(true)}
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
                  Account Management - Admin Panel
                </p>
              </div>
            </div>

            {/* Export Button Only - Refresh removed */}
            <div className="flex gap-3">
              <button
                onClick={exportToExcel}
                className="px-4 py-2 rounded-lg border font-medium hover:bg-gray-800/50 transition-colors"
                style={{
                  borderColor: "rgba(0, 243, 255, 0.1)",
                  color: "#b0b0ff",
                  background: "rgba(30, 30, 58, 0.3)",
                }}
              >
                Export To Excel
              </button>
            </div>
          </div>

          {/* Success and Error Messages */}
          {successMessage && (
            <div
              className="mb-6 p-4 rounded-lg"
              style={{
                background: "rgba(0, 255, 157, 0.1)",
                border: "1px solid rgba(0, 255, 157, 0.3)",
              }}
            >
              <div className="flex items-center gap-3">
                <span className="text-xl">✅</span>
                <div>
                  <p className="font-medium text-white">{successMessage}</p>
                </div>
              </div>
            </div>
          )}

          {errorMessage && (
            <div
              className="mb-6 p-4 rounded-lg"
              style={{
                background: "rgba(255, 42, 109, 0.1)",
                border: "1px solid rgba(255, 42, 109, 0.3)",
              }}
            >
              <div className="flex items-center gap-3">
                <span className="text-xl">❌</span>
                <div>
                  <p className="font-medium text-white">{errorMessage}</p>
                </div>
              </div>
            </div>
          )}

          {/* Stats Summary - FIXED COUNTS */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            {[
              { label: 'Accounts', value: stats.totalEmployees, color: '#00f3ff', gradient: 'from-cyan-500 to-blue-500' },
              { label: 'Active', value: stats.activeCount, color: '#00ff9d', gradient: 'from-green-500 to-emerald-500' },
              { label: 'Admins', value: stats.adminCount, color: '#9d4edd', gradient: 'from-purple-500 to-pink-500' },
              { label: 'Employees', value: stats.employeeCount, color: '#ffaa00', gradient: 'from-yellow-500 to-orange-500' },
            ].map((stat, index) => (
              <div
                key={index}
                className="rounded-2xl p-6 hover:transform hover:-translate-y-1 transition-all duration-300"
                style={{
                  background: "#1e1e3a",
                  border: "1px solid rgba(0, 243, 255, 0.1)",
                  boxShadow: '0 4px 20px rgba(0, 0, 0, 0.2)',
                }}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm" style={{ color: "#6c6c9c" }}>{stat.label}</p>
                    <p className="text-2xl font-bold text-white mt-2">{stat.value}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      {stats.totalEmployees > 0 ? `${Math.round((stat.value / stats.totalEmployees) * 100)}% of total` : '0% of total'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Filters Section */}
          <div
            className="rounded-2xl p-6 mb-8"
            style={{
              background: "#1e1e3a",
              border: "1px solid rgba(0, 243, 255, 0.1)",
            }}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Search */}
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: "#b0b0ff" }}>
                  Search Employees
                </label>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by name, email, or phone..."
                  className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all"
                  style={{
                    background: "rgba(30, 30, 58, 0.5)",
                    border: "1px solid rgba(0, 243, 255, 0.1)",
                    color: "white",
                  }}
                />
              </div>

              {/* Department Filter */}
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: "#b0b0ff" }}>
                  Department
                </label>
                <select
                  value={selectedDepartment}
                  onChange={(e) => setSelectedDepartment(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all"
                  style={{
                    background: "rgba(30, 30, 58, 0.5)",
                    border: "1px solid rgba(0, 243, 255, 0.1)",
                    color: "white",
                  }}
                >
                  <option value="all">All Departments</option>
                  {departments.map((dept, index) => (
                    <option key={index} value={dept}>{dept}</option>
                  ))}
                </select>
              </div>

              {/* Status Filter - REMOVED "On Leave" option */}
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: "#b0b0ff" }}>
                  Status
                </label>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all"
                  style={{
                    background: "rgba(30, 30, 58, 0.5)",
                    border: "1px solid rgba(0, 243, 255, 0.1)",
                    color: "white",
                  }}
                >
                  <option value="all">All Status</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </div>

              {/* Role Filter */}
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: "#b0b0ff" }}>
                  Role
                </label>
                <select
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all"
                  style={{
                    background: "rgba(30, 30, 58, 0.5)",
                    border: "1px solid rgba(0, 243, 255, 0.1)",
                    color: "white",
                  }}
                >
                  <option value="all">All Roles</option>
                  <option value="admin">Admin</option>
                  <option value="employee">Employee</option>
                  <option value="manager">Manager</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Employees Table */}
        <div
          className="rounded-2xl overflow-hidden scrollbar-custom"
          style={{
            background: "#1e1e3a",
            border: "1px solid rgba(0, 243, 255, 0.1)",
            maxHeight: '70vh',
            overflowY: 'auto',
          }}
        >
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-white">
                Accounts ({filteredEmployees.length})
              </h2>
              <div className="text-sm text-gray-400">
                Showing {filteredEmployees.length} of {employees.length} accounts
              </div>
            </div>

            {filteredEmployees.length === 0 ? (
              <div className="text-center py-12">
                <div className="text-5xl mb-4">👤</div>
                <h3 className="text-xl font-bold text-white mb-2">No Accounts Found</h3>
                <p className="text-gray-400">Try adjusting your search or filters</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-full">
                  <thead>
                    <tr style={{ borderBottom: "1px solid rgba(0, 243, 255, 0.1)" }}>
                      <th className="py-3 px-4 text-left text-sm font-medium" style={{ color: "#b0b0ff" }}>Employee</th>
                      <th className="py-3 px-4 text-left text-sm font-medium" style={{ color: "#b0b0ff" }}>Role</th>
                      <th className="py-3 px-4 text-left text-sm font-medium" style={{ color: "#b0b0ff" }}>Department</th>
                      <th className="py-3 px-4 text-left text-sm font-medium" style={{ color: "#b0b0ff" }}>Status</th>
                      <th className="py-3 px-4 text-left text-sm font-medium" style={{ color: "#b0b0ff" }}>Join Date</th>
                      <th className="py-3 px-4 text-left text-sm font-medium" style={{ color: "#b0b0ff" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmployees.map((employee) => (
                      <tr 
                        key={employee.$id} 
                        style={{ borderBottom: "1px solid rgba(0, 243, 255, 0.05)" }}
                        className="table-row-hover hover:bg-gray-800/30 transition-all duration-200"
                      >
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-3">
                            <div 
                              className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold"
                              style={{
                                background: "linear-gradient(135deg, #00f3ff, #9d4edd)",
                              }}
                            >
                              {employee.fullName?.charAt(0) || 'E'}
                            </div>
                            <div>
                              <p className="font-medium text-white">{employee.fullName}</p>
                              <p className="text-sm text-gray-400">{employee.email}</p>
                              <p className="text-xs text-gray-500">{employee.phoneNumber || 'No phone'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-4">
                          <span className={`px-3 py-1 rounded-full text-xs font-medium capitalize ${
                            employee.role?.toLowerCase() === 'admin' 
                              ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' 
                              : employee.role?.toLowerCase() === 'manager'
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                              : 'bg-gray-500/20 text-gray-300 border border-gray-500/30'
                          }`}>
                            {employee.role || 'employee'}
                          </span>
                        </td>
                        <td className="py-4 px-4">
                          <p className="text-white">{employee.department || 'Not assigned'}</p>
                          <p className="text-sm text-gray-400">{employee.position || ''}</p>
                        </td>
                        <td className="py-4 px-4">
                          <span className={`px-3 py-1 rounded-full text-xs font-medium capitalize ${
                            employee.status?.toLowerCase() === 'active' 
                              ? 'bg-green-500/20 text-green-300 border border-green-500/30' 
                              : employee.status?.toLowerCase() === 'inactive'
                              ? 'bg-gray-500/20 text-gray-300 border border-gray-500/30'
                              : employee.status?.toLowerCase() === 'suspended'
                              ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                              : 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/30'
                          }`}>
                            {employee.status || 'Active'}
                          </span>
                        </td>
                        <td className="py-4 px-4">
                          <p className="text-white">
                            {employee.dateJoined ? new Date(employee.dateJoined).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric'
                            }) : 'N/A'}
                          </p>
                          {employee.dateJoined && (
                            <p className="text-xs text-gray-500">
                              {Math.floor((new Date() - new Date(employee.dateJoined)) / (365.25 * 24 * 60 * 60 * 1000))} years
                            </p>
                          )}
                        </td>
                        <td className="py-4 px-4">
                          <div className="flex gap-2 flex-wrap">
                            <button
                              onClick={() => openPasswordModal(employee)}
                              className="px-3 py-2 rounded-lg text-sm font-medium hover:scale-105 transition-all duration-200"
                              style={{
                                background: "rgba(0, 243, 255, 0.1)",
                                color: "#00f3ff",
                                border: "1px solid rgba(0, 243, 255, 0.2)",
                                minWidth: '100px',
                              }}
                            >
                              Reset Password
                            </button>
                            <button
                              onClick={() => openStatusModal(employee)}
                              className="px-3 py-2 rounded-lg text-sm font-medium hover:scale-105 transition-all duration-200"
                              style={{
                                background: "rgba(157, 78, 221, 0.1)",
                                color: "#9d4edd",
                                border: "1px solid rgba(157, 78, 221, 0.2)",
                                minWidth: '100px',
                              }}
                            >
                              Change Status
                            </button>
                            <button
                              onClick={() => openRoleModal(employee)}
                              className="px-3 py-2 rounded-lg text-sm font-medium hover:scale-105 transition-all duration-200"
                              style={{
                                background: "rgba(255, 170, 0, 0.1)",
                                color: "#ffaa00",
                                border: "1px solid rgba(255, 170, 0, 0.2)",
                                minWidth: '100px',
                              }}
                            >
                              Change Role
                            </button>
                            <button
                              onClick={() => openDeleteModal(employee)}
                              className="px-3 py-2 rounded-lg text-sm font-medium hover:scale-105 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                              style={{
                                background: "rgba(255, 42, 109, 0.1)",
                                color: "#ff2a6d",
                                border: "1px solid rgba(255, 42, 109, 0.2)",
                                minWidth: '100px',
                              }}
                              title={employee.$id === profile?.$id ? "Cannot delete your own account" : "Deactivate Account"}
                              disabled={employee.$id === profile?.$id}
                            >
                              Deactivate
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <footer
          className="mt-8 pt-6 border-t text-center"
          style={{ borderColor: "rgba(0, 243, 255, 0.1)" }}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="text-left">
              <p className="text-sm" style={{ color: "#6c6c9c" }}>
                Bareera Intl. - Codecraft Studios Pakistan (CSP) {new Date().getFullYear()}
              </p>
              <p className="text-xs" style={{ color: "#6c6c9c" }}>
                Account Management System v1.0 • Last updated: {new Date().toLocaleDateString()}
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                <p className="text-sm" style={{ color: "#6c6c9c" }}>
                  System: <span className="text-green-400 font-medium">Live</span>
                </p>
              </div>
              <div className="text-sm" style={{ color: "#6c6c9c" }}>
                API: <span className="text-cyan-400 font-medium">Connected</span>
              </div>
            </div>
          </div>
        </footer>
      </div>

      {/* Password Reset Modal */}
      {showPasswordModal && selectedEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowPasswordModal(false)} />
          <div
            className="relative rounded-2xl p-6 w-full max-w-md modal-fade-in"
            style={{
              background: "#1e1e3a",
              border: "1px solid rgba(0, 243, 255, 0.3)",
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.4)',
            }}
          >
            <h3 className="text-xl font-bold text-white mb-4">Reset Password</h3>
            <p className="text-gray-400 mb-6">
              Reset password for <span className="text-cyan-300 font-medium">{selectedEmployee.fullName}</span>
            </p>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: "#b0b0ff" }}>
                  New Password
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all"
                  style={{
                    background: "rgba(30, 30, 58, 0.5)",
                    border: "1px solid rgba(0, 243, 255, 0.1)",
                    color: "white",
                  }}
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: "#b0b0ff" }}>
                  Confirm Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all"
                  style={{
                    background: "rgba(30, 30, 58, 0.5)",
                    border: "1px solid rgba(0, 243, 255, 0.1)",
                    color: "white",
                  }}
                />
              </div>
              
              {/* Demo Notice */}
              <div className="p-4 rounded-lg" style={{ 
                background: "rgba(255, 170, 0, 0.1)",
                border: "1px solid rgba(255, 170, 0, 0.3)",
              }}>
                <p className="text-sm font-medium text-white mb-2">Demo Notice</p>
                <p className="text-sm" style={{ color: "#ffaa00" }}>
                  This is a demo feature. In production, you would need server-side implementation for actual password reset.
                </p>
              </div>
            </div>
            
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowPasswordModal(false)}
                className="flex-1 px-4 py-3 rounded-lg border font-medium hover:bg-gray-800/50 transition-all duration-200"
                style={{
                  borderColor: "rgba(0, 243, 255, 0.1)",
                  color: "#b0b0ff",
                  background: "rgba(30, 30, 58, 0.3)",
                }}
              >
                Cancel
              </button>
              <button
                onClick={handlePasswordReset}
                className="flex-1 px-4 py-3 rounded-lg font-medium hover:opacity-90 transition-all duration-200"
                style={{
                  background: "linear-gradient(to right, #00f3ff, #9d4edd)",
                  color: "white",
                }}
              >
                Demo Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Status Change Modal - REMOVED "On Leave" option */}
      {showStatusModal && selectedEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowStatusModal(false)} />
          <div
            className="relative rounded-2xl p-6 w-full max-w-md modal-fade-in"
            style={{
              background: "#1e1e3a",
              border: "1px solid rgba(0, 243, 255, 0.3)",
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.4)',
            }}
          >
            <h3 className="text-xl font-bold text-white mb-4">Change Status</h3>
            <p className="text-gray-400 mb-6">
              Update status for <span className="text-cyan-300 font-medium">{selectedEmployee.fullName}</span>
            </p>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: "#b0b0ff" }}>
                  Select New Status
                </label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all"
                  style={{
                    background: "rgba(30, 30, 58, 0.5)",
                    border: "1px solid rgba(0, 243, 255, 0.1)",
                    color: "white",
                  }}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </div>
              
              <div className="p-4 rounded-lg" style={{ 
                background: "rgba(21, 21, 43, 0.5)",
                border: "1px solid rgba(0, 243, 255, 0.1)",
              }}>
                <p className="text-sm font-medium text-white mb-2">Status Descriptions:</p>
                <ul className="text-sm space-y-2" style={{ color: "#6c6c9c" }}>
                  <li className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-green-500"></span> 
                    <span className="text-green-300">Active</span> - Employee can access system
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-gray-500"></span> 
                    <span className="text-gray-300">Inactive</span> - Employee cannot log in
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-red-500"></span> 
                    <span className="text-red-300">Suspended</span> - Temporary restriction
                  </li>
                </ul>
              </div>
            </div>
            
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowStatusModal(false)}
                className="flex-1 px-4 py-3 rounded-lg border font-medium hover:bg-gray-800/50 transition-all duration-200"
                style={{
                  borderColor: "rgba(0, 243, 255, 0.1)",
                  color: "#b0b0ff",
                  background: "rgba(30, 30, 58, 0.3)",
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleStatusChange}
                disabled={isProcessing || newStatus === selectedEmployee.status}
                className="flex-1 px-4 py-3 rounded-lg font-medium hover:opacity-90 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:opacity-50"
                style={{
                  background: "linear-gradient(to right, #9d4edd, #00f3ff)",
                  color: "white",
                }}
              >
                {isProcessing ? (
                  <div className="flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Updating...
                  </div>
                ) : 'Update Status'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Role Change Modal */}
      {showRoleModal && selectedEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowRoleModal(false)} />
          <div
            className="relative rounded-2xl p-6 w-full max-w-md modal-fade-in"
            style={{
              background: "#1e1e3a",
              border: "1px solid rgba(0, 243, 255, 0.3)",
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.4)',
            }}
          >
            <h3 className="text-xl font-bold text-white mb-4">Change Role</h3>
            <p className="text-gray-400 mb-6">
              Update role for <span className="text-cyan-300 font-medium">{selectedEmployee.fullName}</span>
            </p>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: "#b0b0ff" }}>
                  Select New Role
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all"
                  style={{
                    background: "rgba(30, 30, 58, 0.5)",
                    border: "1px solid rgba(0, 243, 255, 0.1)",
                    color: "white",
                  }}
                >
                  <option value="employee">Employee</option>
                  <option value="manager">Manager</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              
              <div className="p-4 rounded-lg" style={{ 
                background: "rgba(21, 21, 43, 0.5)",
                border: "1px solid rgba(0, 243, 255, 0.1)",
              }}>
                <p className="text-sm font-medium text-white mb-2">Role Permissions:</p>
                <ul className="text-sm space-y-2" style={{ color: "#6c6c9c" }}>
                  <li className="flex items-center gap-2">
                    <span className="text-purple-400 font-medium">Admin</span> 
                    <span className="text-gray-400">- Full system access & management</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-blue-400 font-medium">Manager</span> 
                    <span className="text-gray-400">- Team management + employee features</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-gray-300 font-medium">Employee</span> 
                    <span className="text-gray-400">- Basic access only</span>
                  </li>
                </ul>
              </div>
            </div>
            
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowRoleModal(false)}
                className="flex-1 px-4 py-3 rounded-lg border font-medium hover:bg-gray-800/50 transition-all duration-200"
                style={{
                  borderColor: "rgba(0, 243, 255, 0.1)",
                  color: "#b0b0ff",
                  background: "rgba(30, 30, 58, 0.3)",
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleRoleChange}
                disabled={isProcessing || newRole === selectedEmployee.role}
                className="flex-1 px-4 py-3 rounded-lg font-medium hover:opacity-90 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:opacity-50"
                style={{
                  background: "linear-gradient(to right, #ffaa00, #9d4edd)",
                  color: "white",
                }}
              >
                {isProcessing ? (
                  <div className="flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Updating...
                  </div>
                ) : 'Update Role'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Employee Modal */}
      {showDeleteModal && selectedEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowDeleteModal(false)} />
          <div
            className="relative rounded-2xl p-6 w-full max-w-md modal-fade-in"
            style={{
              background: "#1e1e3a",
              border: "1px solid rgba(255, 42, 109, 0.3)",
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.4)',
            }}
          >
            <h3 className="text-xl font-bold text-white mb-4">Deactivate Account</h3>
            
            <div className="p-4 rounded-lg mb-6" style={{ 
              background: "rgba(255, 42, 109, 0.1)",
              border: "1px solid rgba(255, 42, 109, 0.2)",
            }}>
              <div className="flex items-start gap-3">
                <div>
                  <p className="font-medium text-white">Warning: This action will deactivate the account!</p>
                  <p className="text-sm text-gray-300 mt-2">
                    You are about to deactivate <span className="text-red-300 font-medium">{selectedEmployee.fullName}</span>'s account.
                    The employee will no longer be able to access the system.
                  </p>
                  <p className="text-xs text-gray-400 mt-2">
                    Note: This is a soft delete. The account can be reactivated later.
                  </p>
                </div>
              </div>
            </div>
            
            <div className="space-y-3 mb-6">
              <div className="flex items-center justify-between">
                <span className="text-gray-400">Employee:</span>
                <span className="text-white font-medium">{selectedEmployee.fullName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-400">Email:</span>
                <span className="text-white">{selectedEmployee.email}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-400">Current Role:</span>
                <span className="text-white capitalize">{selectedEmployee.role}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-400">Current Status:</span>
                <span className="text-white capitalize">{selectedEmployee.status || 'Active'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-400">Join Date:</span>
                <span className="text-white">
                  {selectedEmployee.dateJoined ? new Date(selectedEmployee.dateJoined).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  }) : 'N/A'}
                </span>
              </div>
            </div>
            
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 px-4 py-3 rounded-lg border font-medium hover:bg-gray-800/50 transition-all duration-200"
                style={{
                  borderColor: "rgba(0, 243, 255, 0.1)",
                  color: "#b0b0ff",
                  background: "rgba(30, 30, 58, 0.3)",
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteEmployee}
                disabled={isProcessing || selectedEmployee.$id === profile?.$id}
                className="flex-1 px-4 py-3 rounded-lg font-medium hover:opacity-90 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:opacity-50"
                style={{
                  background: "linear-gradient(to right, #ff2a6d, #cc2257)",
                  color: "white",
                }}
              >
                {selectedEmployee.$id === profile?.$id 
                  ? 'Cannot Deactivate Self' 
                  : isProcessing 
                    ? 'Deactivating...' 
                    : 'Deactivate Account'
                }
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AccountManagement;