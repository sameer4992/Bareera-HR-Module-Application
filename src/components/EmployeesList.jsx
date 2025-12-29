// src/components/EmployeesList.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import * as XLSX from 'xlsx';
import { databases, ID } from "../lib/appwrite"; 
import { useCurrentUser } from "../hooks/useCurrentUser";

const EmployeesList = () => {
  // Sidebar state
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const toggleSidebar = () => setIsSidebarOpen(prev => !prev);
  const closeSidebar = () => setIsSidebarOpen(false);

  const handleNavigation = (path) => {
    navigate(path);
    closeSidebar();
  };

  // REAL DATA STATES
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [selectedYear, setSelectedYear] = useState('all');

  const { profile } = useCurrentUser(); // eslint-disable-line

  const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
  const USERS_COL = import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID;

  // Fetch employees from Appwrite
  useEffect(() => {
    const fetchEmployees = async () => {
      try {
        const res = await databases.listDocuments(DB_ID, USERS_COL);

        const mapped = res.documents
          // Filter out admin users (only show employees)
          .filter(doc => doc.role?.toLowerCase() !== 'admin')
          .map((doc) => {
            const joinDate = doc.dateJoined ? new Date(doc.dateJoined) : null;
            const month = joinDate ? joinDate.getMonth() + 1 : null; // 1-12
            const year = joinDate ? joinDate.getFullYear() : null;
            
            return {
              id: doc.$id,
              name: doc.fullName,
              email: doc.email,
              department: doc.department || "N/A",
              position: doc.position || "N/A",
              status: doc.status || "Active", // Default to "Active" if not specified
              joinDate: joinDate ? joinDate.toISOString().split("T")[0] : "N/A",
              joinMonth: month,
              joinYear: year,
              phoneNumber: doc.phoneNumber || "N/A",
              role: doc.role || "employee", // Store role for filtering
            };
          });

        setEmployees(mapped);
      } catch (err) {
        console.error("Failed to load employees:", err);
      }
      setLoading(false);
    };

    fetchEmployees();
  }, [DB_ID, USERS_COL]);

  // Extract unique departments
  const departments = useMemo(() => {
    return [...new Set(employees
      .map(employee => employee.department)
      .filter(dept => dept && dept !== "N/A")
    )];
  }, [employees]);

  // All 12 months
  const months = useMemo(() => {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    
    return monthNames.map((name, index) => ({
      value: index + 1, // 1-12
      label: name
    }));
  }, []);

  // Years from 2025 to 2030
  const years = useMemo(() => {
    const startYear = 2025;
    const endYear = 2030;
    const yearList = [];
    
    for (let year = endYear; year >= startYear; year--) {
      yearList.push(year);
    }
    
    return yearList;
  }, []);

  // Apply filters using useMemo
  const filteredEmployees = useMemo(() => {
    let filtered = [...employees];
    
    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(employee => 
        employee.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        employee.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        employee.phoneNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        employee.position?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }
    
    // Department filter
    if (selectedDepartment !== 'all') {
      filtered = filtered.filter(employee => 
        employee.department === selectedDepartment
      );
    }
    
    // Status filter - handle case-insensitive comparison
    if (selectedStatus !== 'all') {
      filtered = filtered.filter(employee => 
        employee.status.toLowerCase() === selectedStatus.toLowerCase()
      );
    }
    
    // Month filter
    if (selectedMonth !== 'all') {
      filtered = filtered.filter(employee => 
        employee.joinMonth === parseInt(selectedMonth)
      );
    }
    
    // Year filter
    if (selectedYear !== 'all') {
      filtered = filtered.filter(employee => 
        employee.joinYear === parseInt(selectedYear)
      );
    }
    
    return filtered;
  }, [searchTerm, selectedDepartment, selectedStatus, selectedMonth, selectedYear, employees]);

  // Sorting state
  const [sortField, setSortField] = useState("name");
  const [sortOrder, setSortOrder] = useState("asc");

  // Sort filtered employees using useMemo
  const sortedEmployees = useMemo(() => {
    return [...filteredEmployees].sort((a, b) => {
      let aValue = a[sortField];
      let bValue = b[sortField];

      if (sortField === "joinDate") {
        aValue = new Date(aValue);
        bValue = new Date(bValue);
      }

      if (aValue < bValue) return sortOrder === "asc" ? -1 : 1;
      if (aValue > bValue) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });
  }, [filteredEmployees, sortField, sortOrder]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  // Calculate stats - Only Active, Inactive, and Suspended counts
  const stats = useMemo(() => {
    const totalEmployees = employees.length;
    
    // Count active employees (only status = "Active")
    const activeCount = employees.filter(e => 
      e.status.toLowerCase() === 'active'
    ).length;
    
    // Count inactive employees
    const inactiveCount = employees.filter(e => 
      e.status.toLowerCase() === 'inactive'
    ).length;
    
    // Count suspended employees
    const suspendedCount = employees.filter(e => 
      e.status.toLowerCase() === 'suspended'
    ).length;
    
    // Count unique departments
    const departmentCount = new Set(employees
      .map(e => e.department)
      .filter(dept => dept && dept !== "N/A")
    ).size;
    
    return { totalEmployees, activeCount, inactiveCount, suspendedCount, departmentCount };
  }, [employees]);

  // Export to Excel
  const handleExportToExcel = () => {
    const dataForExcel = filteredEmployees.map((emp) => ({
      "Employee ID": emp.id,
      "Employee Name": emp.name,
      Email: emp.email,
      Department: emp.department,
      Position: emp.position,
      Status: emp.status,
      "Join Date": emp.joinDate,
      "Phone": emp.phoneNumber,
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataForExcel);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Employees");
    XLSX.writeFile(workbook, "employees_list.xlsx");
  };

  // DELETE EMPLOYEE (DB ONLY - assignment safe)
  const handleDeleteEmployee = async (employee) => {
    const confirmDelete = window.confirm(
      `Are you sure you want to delete ${employee.name}?`
    );

    if (!confirmDelete) return;

    try {
      // 1️⃣ Delete user document (PRIMARY ACTION)
      await databases.deleteDocument(
        import.meta.env.VITE_APPWRITE_DATABASE_ID,
        import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID,
        employee.id
      );

      // 2️⃣ Update UI immediately
      setEmployees((prev) => prev.filter((e) => e.id !== employee.id));

      // 3️⃣ Try activity log (NON-BLOCKING)
      try {
        await databases.createDocument(
          import.meta.env.VITE_APPWRITE_DATABASE_ID,
          import.meta.env.VITE_APPWRITE_ACTIVITIES_COLLECTION_ID,
          ID.unique(),
          {
            userId: employee.id,
            userName: employee.name,
            action: "Employee Deleted",
            status: "Success",
            details: `Employee ${employee.name} was deleted`,
            timestamp: new Date().toISOString(),
          }
        );
      } catch (logError) {
        console.warn("Activity log failed (safe to ignore):", logError);
      }

    } catch (error) {
      console.error("Delete failed:", error);
      alert("Failed to delete employee");
    }
  };

  // Loading UI
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white text-xl">
        Loading employees...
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
          border-radius: 3px;
        }
        .scrollbar-custom::-webkit-scrollbar-thumb {
          background: rgba(0, 243, 255, 0.3);
          border-radius: 3px;
        }
        .scrollbar-custom::-webkit-scrollbar-thumb:hover {
          background: rgba(0, 243, 255, 0.5);
        }
      `}</style>

      {/* Sidebar Drawer */}
      <div
        className={`fixed top-0 left-0 h-full z-50 transform transition-transform duration-300 ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <Sidebar onNavigate={handleNavigation} onClose={closeSidebar} />
      </div>

      {/* Dark overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40"
          style={{ background: "rgba(0, 0, 0, 0.5)" }}
          onClick={closeSidebar}
        />
      )}

      {/* Main Content */}
      <div className="relative z-30 p-6">
        {/* Header with Export Button on right */}
        <div className="mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-4">
              <button
                onClick={toggleSidebar}
                className="p-2 rounded-xl border transition-all hover:-translate-y-0.5 hover:shadow-lg"
                style={{
                  borderColor: "rgba(0, 243, 255, 0.25)",
                  background: "rgba(10, 10, 26, 0.9)",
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
                <p className="text-gray-400 mt-1">Employee List</p>
              </div>
            </div>

            {/* Export Button moved to far right of header */}
            <div className="flex gap-3">
              <button
                onClick={handleExportToExcel}
                className="px-4 py-2 rounded-lg font-medium hover:bg-gray-800/50 transition-colors flex items-center gap-2"
                style={{
                  color: "#b0b0ff",
                  border: "1px solid rgba(0, 243, 255, 0.1)",
                  background: "rgba(30, 30, 58, 0.3)",
                }}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                </svg>
                Export To Excel
              </button>
            </div>
          </div>

          {/* Stats Cards - 4 cards: Total, Active, Inactive, Departments */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            {[
              { title: "Total Employees", value: stats.totalEmployees },
              { title: "Active", value: stats.activeCount },
              { title: "Inactive", value: stats.inactiveCount },
              { title: "Departments", value: stats.departmentCount },
            ].map((stat, index) => (
              <div
                key={index}
                className="rounded-xl p-4"
                style={{
                  background: "#1e1e3a",
                  border: "1px solid rgba(0, 243, 255, 0.1)",
                }}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-400 text-sm">{stat.title}</p>
                    <p className="text-2xl font-bold text-white mt-1">
                      {stat.value}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Search and Filter Section - Now 4 columns with Month and Year filters */}
          <div
            className="rounded-xl p-6 mb-6"
            style={{
              background: "#1e1e3a",
              border: "1px solid rgba(0, 243, 255, 0.1)",
            }}
          >
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              {/* Search */}
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: "#b0b0ff" }}>
                  Search Employees
                </label>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by name, email, phone, or position..."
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

              {/* Status Filter - Only Active, Inactive, Suspended */}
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

              {/* Month Filter - All 12 months */}
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: "#b0b0ff" }}>
                  Join Month
                </label>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all"
                  style={{
                    background: "rgba(30, 30, 58, 0.5)",
                    border: "1px solid rgba(0, 243, 255, 0.1)",
                    color: "white",
                  }}
                >
                  <option value="all">All Months</option>
                  {months.map((month) => (
                    <option key={month.value} value={month.value}>
                      {month.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Year Filter Row - Years 2025 to 2030 */}
            <div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-6">
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: "#b0b0ff" }}>
                  Join Year
                </label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all"
                  style={{
                    background: "rgba(30, 30, 58, 0.5)",
                    border: "1px solid rgba(0, 243, 255, 0.1)",
                    color: "white",
                  }}
                >
                  <option value="all">All Years</option>
                  {years.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>
              
              {/* Empty columns to maintain layout */}
              <div></div>
              <div></div>
              <div></div>
            </div>
          </div>
        </div>

        {/* Employees Table with Scrollbar */}
        <div
          className="rounded-xl overflow-hidden scrollbar-custom"
          style={{
            background: "#1e1e3a",
            border: "1px solid rgba(0, 243, 255, 0.1)",
            maxHeight: 'calc(200vh - 450px)', // Adjusted for extra filter row
            overflowY: 'auto',
          }}
        >
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr
                  style={{
                    background: "rgba(21, 21, 43, 0.9)",
                    borderBottom: "1px solid rgba(0, 243, 255, 0.1)",
                    position: 'sticky',
                    top: 0,
                    zIndex: 10,
                  }}
                >
                  {[
                    { field: "name", label: "Employee Name" },
                    { field: "email", label: "Email" },
                    { field: "department", label: "Department" },
                    { field: "position", label: "Position" },
                    { field: "status", label: "Status" },
                    { field: "joinDate", label: "Join Date" },
                    { field: "actions", label: "Actions" },
                  ].map((column) => (
                    <th key={column.field} className="py-4 px-6 text-left">
                      <button
                        onClick={() => handleSort(column.field)}
                        className="flex items-center gap-1 text-sm font-semibold text-gray-400 hover:text-white transition-colors"
                      >
                        {column.label}
                        {sortField === column.field && (
                          <span>{sortOrder === "asc" ? "↑" : "↓"}</span>
                        )}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {sortedEmployees.map((employee) => (
                  <tr
                    key={employee.id}
                    className="hover:bg-gray-800/30 transition-colors"
                    style={{
                      borderBottom: "1px solid rgba(0, 243, 255, 0.05)",
                    }}
                  >
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-linear-to-r from-cyan-500 to-purple-600 flex items-center justify-center text-white font-bold">
                          {employee.name.charAt(0)}
                        </div>
                        <div>
                          <p className="font-medium text-white">
                            {employee.name}
                          </p>
                          <p className="text-sm" style={{ color: "#6c6c9c" }}>
                            ID: {employee.id}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-6">
                      <p className="text-white">{employee.email}</p>
                    </td>

                    <td className="py-4 px-6">
                      <span
                        className="px-3 py-1 rounded-full text-sm"
                        style={{
                          background: "rgba(0, 243, 255, 0.1)",
                          color: "#00f3ff",
                        }}
                      >
                        {employee.department}
                      </span>
                    </td>

                    <td className="py-4 px-6">
                      <p className="text-white">{employee.position}</p>
                    </td>

                    <td className="py-4 px-6">
                      {/* Status badges for Active, Inactive, Suspended only */}
                      <span
                        className={`px-3 py-1 rounded-full text-sm font-medium capitalize ${
                          employee.status.toLowerCase() === 'active'
                            ? "bg-green-900/30 text-green-400 border border-green-500/30"
                            : employee.status.toLowerCase() === 'inactive'
                            ? "bg-gray-900/30 text-gray-400 border border-gray-500/30"
                            : "bg-red-900/30 text-red-400 border border-red-500/30"
                        }`}
                      >
                        {employee.status}
                      </span>
                    </td>

                    <td className="py-4 px-6">
                      <p className="text-white">{employee.joinDate}</p>
                    </td>
                    <td className="py-4 px-6">
                      <button
                        onClick={() => handleDeleteEmployee(employee)}
                        className="px-3 py-1 rounded-lg text-sm font-medium transition-colors"
                        style={{
                          background: "rgba(255, 42, 109, 0.15)",
                          color: "#ff2a6d",
                          border: "1px solid rgba(255, 42, 109, 0.3)",
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* No Results */}
          {sortedEmployees.length === 0 && (
            <div className="py-12 text-center">
              <div className="text-4xl mb-4">🔍</div>
              <p className="text-xl text-white mb-2">No employees found</p>
              <p className="text-gray-400">Try adjusting your search or filters</p>
            </div>
          )}

          {/* Table Footer - Always visible at bottom */}
          <div
            className="px-6 py-4 flex items-center justify-between sticky bottom-0"
            style={{
              background: "rgba(21, 21, 43, 0.9)",
              borderTop: "1px solid rgba(0, 243, 255, 0.1)",
            }}
          >
            <p className="text-sm" style={{ color: "#6c6c9c" }}>
              Showing{" "}
              <span className="text-white font-medium">
                {sortedEmployees.length}
              </span>{" "}
              employees (filtered from {employees.length} total)
            </p>
            <div className="text-sm text-gray-400">
              {searchTerm && `Search: "${searchTerm}"`}
              {selectedDepartment !== 'all' && ` • Department: ${selectedDepartment}`}
              {selectedStatus !== 'all' && ` • Status: ${selectedStatus}`}
              {selectedMonth !== 'all' && ` • Month: ${months.find(m => m.value === parseInt(selectedMonth))?.label || selectedMonth}`}
              {selectedYear !== 'all' && ` • Year: ${selectedYear}`}
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer
          className="mt-8 pt-6 border-t text-center"
          style={{ borderColor: "rgba(0, 243, 255, 0.1)" }}
        >
          <p className="text-sm" style={{ color: "#6c6c9c" }}>
            Bareera Intl. - Codecraft Studios Pakistan (CSP) 2025
          </p>

          <div className="flex items-center gap-4 justify-center mt-2"> 
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <p className="text-sm" style={{ color: '#6c6c9c' }}>
                System: <span className="text-green-400">Live</span>
              </p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default EmployeesList;