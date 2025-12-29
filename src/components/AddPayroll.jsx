import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { databases, Query, account, ID } from '../lib/appwrite';
import Sidebar from './Sidebar';

const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const USERS_COL = import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID;
const PAYROLL_COL = import.meta.env.VITE_APPWRITE_PAYROLL_COLLECTION_ID;
const ACTIVITIES_COL = import.meta.env.VITE_APPWRITE_ACTIVITIES_COLLECTION_ID;

const AddPayroll = () => {
  const navigate = useNavigate();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [userRole, setUserRole] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [formData, setFormData] = useState({
    userId: '',
    monthYear: '',
    baseSalary: '',
    additions: '',
    deductions: '',
    netSalary: '',
    paid: false,
    attendance: '',
    attendanceRate: '100%'
  });

  const [errors, setErrors] = useState({});
  const [successMessage, setSuccessMessage] = useState('');

  // Get current month and year for defaults
  const currentDate = new Date();
  const currentMonth = currentDate.toLocaleString('default', { month: 'long' });
  const currentYear = currentDate.getFullYear().toString();

  const toggleSidebar = () => setIsSidebarOpen(p => !p);
  const closeSidebar = () => setIsSidebarOpen(false);

  const handleNavigation = (path) => {
    navigate(path);
    closeSidebar();
  };

  // Year options from 2025 to 2030
  const yearOptions = [];
  for (let year = 2025; year <= 2030; year++) {
    yearOptions.push(year.toString());
  }

  // Load employees and user data
  useEffect(() => {
    const loadData = async () => {
      try {
        const authUser = await account.get();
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

        // Load all employees for admin
        if (role === 'admin') {
          const employeesRes = await databases.listDocuments(DB_ID, USERS_COL);
          setEmployees(employeesRes.documents);
        }

        // Set default month/year
        setFormData(prev => ({
          ...prev,
          monthYear: `${currentMonth} ${currentYear}`
        }));

      } catch (err) {
        console.error('Failed to load data', err);
        alert('Failed to load data. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [currentMonth, currentYear]); // Added dependencies

  // Calculate net salary when baseSalary, additions, or deductions change
  useEffect(() => {
    const base = parseFloat(formData.baseSalary) || 0;
    const additions = parseFloat(formData.additions) || 0;
    const deductions = parseFloat(formData.deductions) || 0;
    
    // Assuming baseSalary is annual, calculate monthly net
    const monthlyBase = base / 12;
    const net = monthlyBase + additions - deductions;
    
    setFormData(prev => ({
      ...prev,
      netSalary: net > 0 ? net.toFixed(2) : '0.00'
    }));
  }, [formData.baseSalary, formData.additions, formData.deductions]);

  // Calculate attendance rate
  useEffect(() => {
    if (formData.attendance) {
      const attendanceDays = parseInt(formData.attendance);
      if (attendanceDays >= 0 && attendanceDays <= 31) {
        const rate = Math.round((attendanceDays / 22) * 100); // Assuming 22 working days/month
        setFormData(prev => ({
          ...prev,
          attendanceRate: `${rate}%`
        }));
      }
    }
  }, [formData.attendance]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    
    // Removed unused isPaidChanged variable
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
    
    // Clear error for this field
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
    
    // Clear success message when form changes
    if (successMessage) {
      setSuccessMessage('');
    }
  };

  const validateForm = () => {
    const newErrors = {};
    
    if (!formData.userId) newErrors.userId = 'Please select an employee';
    if (!formData.monthYear) newErrors.monthYear = 'Please select month/year';
    if (!formData.baseSalary || parseFloat(formData.baseSalary) <= 0) 
      newErrors.baseSalary = 'Base salary must be greater than 0';
    if (formData.additions && parseFloat(formData.additions) < 0)
      newErrors.additions = 'Additions cannot be negative';
    if (formData.deductions && parseFloat(formData.deductions) < 0)
      newErrors.deductions = 'Deductions cannot be negative';
    if (formData.attendance && (parseInt(formData.attendance) < 0 || parseInt(formData.attendance) > 31))
      newErrors.attendance = 'Attendance must be between 0 and 31 days';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const logActivity = async (action, details = null) => {
    try {
      await databases.createDocument(
        DB_ID,
        ACTIVITIES_COL,
        ID.unique(),
        {
          userId: currentUser?.$id || 'unknown',
          userName: currentUser?.fullName || 'Unknown',
          action: action,
          timestamp: new Date().toISOString(),
          details: details ? JSON.stringify(details) : null
        }
      );
    } catch (logErr) {
      console.warn('Failed to log activity:', logErr);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) {
      alert('Please fix the errors in the form.');
      return;
    }

    setSubmitting(true);
    try {
      // Check if payroll record already exists for this user and month
      const existingRes = await databases.listDocuments(
        DB_ID,
        PAYROLL_COL,
        [
          Query.equal('userId', formData.userId),
          Query.equal('monthYear', formData.monthYear)
        ]
      );

      const selectedEmployee = employees.find(emp => emp.$id === formData.userId);
      const employeeName = selectedEmployee?.fullName || 'Unknown';
      
      let isOverwrite = false;
      if (existingRes.total > 0) {
        const confirmOverwrite = window.confirm(
          `A payroll record already exists for ${employeeName} for ${formData.monthYear}. Do you want to overwrite it?`
        );
        
        if (!confirmOverwrite) {
          setSubmitting(false);
          return;
        }
        
        // Delete existing record
        await databases.deleteDocument(DB_ID, PAYROLL_COL, existingRes.documents[0].$id);
        isOverwrite = true;
        
        // Log overwrite activity
        await logActivity(
          `Updated payroll record for ${employeeName} (${formData.monthYear})`,
          { action: 'overwrite', previousRecordId: existingRes.documents[0].$id }
        );
      }

      // Create new payroll record
      const payrollData = {
        userId: formData.userId,
        monthYear: formData.monthYear,
        baseSalary: parseFloat(formData.baseSalary),
        additions: parseFloat(formData.additions) || 0,
        deductions: parseFloat(formData.deductions) || 0,
        netSalary: parseFloat(formData.netSalary),
        paid: formData.paid,
        attendance: parseInt(formData.attendance) || 0,
        attendanceRate: formData.attendanceRate
      };

      await databases.createDocument(
        DB_ID,
        PAYROLL_COL,
        ID.unique(),
        payrollData
      );

      // Log the main payroll addition activity
      await logActivity(
        `Added payroll record for ${employeeName} (${formData.monthYear}) - Net: $${payrollData.netSalary}`,
        payrollData
      );

      // Log separate activity if marked as paid
      if (formData.paid) {
        await logActivity(
          `Marked payroll as paid for ${employeeName} (${formData.monthYear})`,
          { action: 'marked_paid', amount: payrollData.netSalary }
        );
      }

      // Set success message instead of redirecting immediately
      setSuccessMessage(`✅ Payroll record ${isOverwrite ? 'updated' : 'added'} successfully for ${employeeName}! Visit the Payroll page to see all records.`);
      
      // Reset form for next entry
      setFormData({
        userId: '',
        monthYear: `${currentMonth} ${currentYear}`,
        baseSalary: '',
        additions: '',
        deductions: '',
        netSalary: '',
        paid: false,
        attendance: '',
        attendanceRate: '100%'
      });
      
      // Clear success message after 5 seconds
      setTimeout(() => {
        setSuccessMessage('');
      }, 5000);
      
    } catch (err) {
      console.error('Failed to add payroll record', err);
      alert(`❌ Failed to add payroll record: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = () => {
    navigate('/payroll');
  };

  const monthOptions = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  // Filter employees for dropdown (only active employees)
  const filteredEmployees = employees.filter(emp => 
    emp.status?.toLowerCase() !== 'inactive' && emp.status?.toLowerCase() !== 'terminated'
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white text-xl">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-400 mx-auto mb-4"></div>
          Loading...
        </div>
      </div>
    );
  }

  if (userRole !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center text-white">
        <div className="text-center p-8 rounded-2xl" style={{ background: '#1e1e3a' }}>
          <div className="text-4xl mb-4">⛔</div>
          <h2 className="text-2xl font-bold mb-2">Access Denied</h2>
          <p className="text-gray-400 mb-4">Only administrators can add payroll records.</p>
          <button
            onClick={() => navigate('/payroll')}
            className="px-6 py-2 rounded-lg font-medium transition-all hover:translate-y-[-px]"
            style={{
              background: 'rgba(0, 243, 255, 0.1)',
              color: '#00f3ff',
              border: '1px solid rgba(0, 243, 255, 0.2)'
            }}
          >
            Back to Payroll
          </button>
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
        <Sidebar onNavigate={handleNavigation} onClose={closeSidebar} />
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
          <div className="flex items-center gap-4 mb-6">
            {/* Sidebar toggle */}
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
              <p className="text-gray-400 mt-1 text-sm md:text-base">Add Payroll Record</p>
            </div>
          </div>
        </div>

        {/* Success Message */}
        {successMessage && (
          <div className="mb-6 p-4 rounded-xl animate-fade-in"
            style={{
              background: 'rgba(0, 255, 157, 0.1)',
              border: '1px solid rgba(0, 255, 157, 0.2)'
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-2xl">✅</span>
                <div>
                  <p className="text-green-400 font-medium">{successMessage}</p>
                  <div className="flex items-center gap-4 mt-2">
                    <button
                      onClick={() => navigate('/payroll')}
                      className="px-4 py-1.5 text-sm rounded-lg font-medium transition-all hover:translate-y-[-px]"
                      style={{
                        background: 'rgba(0, 243, 255, 0.1)',
                        color: '#00f3ff',
                        border: '1px solid rgba(0, 243, 255, 0.2)'
                      }}
                    >
                      Go to Payroll List
                    </button>
                    <button
                      onClick={() => setSuccessMessage('')}
                      className="px-4 py-1.5 text-sm rounded-lg font-medium transition-all hover:translate-y-[-px]"
                      style={{
                        background: 'rgba(255, 255, 255, 0.1)',
                        color: '#ffffff',
                        border: '1px solid rgba(255, 255, 255, 0.2)'
                      }}
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Form */}
        <div className="max-w-4xl mx-auto">
          <div className="rounded-2xl p-4 md:p-8 mb-8"
            style={{
              background: '#1e1e3a',
              border: '1px solid rgba(0, 243, 255, 0.1)'
            }}
          >
            <h2 className="text-xl md:text-2xl font-bold text-white mb-6 flex items-center gap-3">
              <span className="p-2 rounded-lg" style={{ background: 'rgba(0, 243, 255, 0.1)' }}>
                📝
              </span>
              Add New Payroll Entry
            </h2>

            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                {/* Employee Selection */}
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Employee *
                  </label>
                  <select
                    name="userId"
                    value={formData.userId}
                    onChange={handleChange}
                    className={`w-full px-4 py-3 rounded-lg text-white transition-all ${
                      errors.userId ? 'border-red-500' : 'border-gray-700'
                    }`}
                    style={{
                      background: '#0a0a1a',
                      border: '1px solid rgba(0, 243, 255, 0.2)'
                    }}
                    required
                  >
                    <option value="">Select Employee</option>
                    <option disabled>--- Active Employees ---</option>
                    {filteredEmployees.map(employee => (
                      <option key={employee.$id} value={employee.$id}>
                        {employee.fullName} - {employee.department || 'No Department'}
                      </option>
                    ))}
                    <option disabled>--- Inactive Employees ---</option>
                    {employees
                      .filter(emp => emp.status?.toLowerCase() === 'inactive' || emp.status?.toLowerCase() === 'terminated')
                      .map(employee => (
                        <option key={employee.$id} value={employee.$id} disabled>
                          {employee.fullName} - {employee.department || 'No Department'} ({employee.status})
                        </option>
                      ))
                    }
                  </select>
                  {errors.userId && (
                    <p className="text-red-400 text-sm mt-1">{errors.userId}</p>
                  )}
                  <p className="text-xs text-gray-500 mt-1">
                    Showing {filteredEmployees.length} active employees
                  </p>
                </div>

                {/* Month/Year */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-400 mb-2">
                      Month *
                    </label>
                    <select
                      name="month"
                      value={formData.monthYear.split(' ')[0] || currentMonth}
                      onChange={(e) => {
                        const month = e.target.value;
                        const year = formData.monthYear.split(' ')[1] || currentYear;
                        setFormData(prev => ({
                          ...prev,
                          monthYear: `${month} ${year}`
                        }));
                      }}
                      className="w-full px-4 py-3 rounded-lg text-white transition-all"
                      style={{
                        background: '#0a0a1a',
                        border: '1px solid rgba(0, 243, 255, 0.2)'
                      }}
                    >
                      {monthOptions.map(month => (
                        <option key={month} value={month}>{month}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-400 mb-2">
                      Year *
                    </label>
                    <select
                      name="year"
                      value={formData.monthYear.split(' ')[1] || currentYear}
                      onChange={(e) => {
                        const year = e.target.value;
                        const month = formData.monthYear.split(' ')[0] || currentMonth;
                        setFormData(prev => ({
                          ...prev,
                          monthYear: `${month} ${year}`
                        }));
                      }}
                      className="w-full px-4 py-3 rounded-lg text-white transition-all"
                      style={{
                        background: '#0a0a1a',
                        border: '1px solid rgba(0, 243, 255, 0.2)'
                      }}
                    >
                      {yearOptions.map(year => (
                        <option key={year} value={year}>{year}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Base Salary */}
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Annual Base Salary ($) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400">
                      $
                    </span>
                    <input
                      type="number"
                      name="baseSalary"
                      value={formData.baseSalary}
                      onChange={handleChange}
                      min="0"
                      step="0.01"
                      className={`w-full pl-10 pr-4 py-3 rounded-lg text-white transition-all ${
                        errors.baseSalary ? 'border-red-500' : 'border-gray-700'
                      }`}
                      style={{
                        background: '#0a0a1a',
                        border: '1px solid rgba(0, 243, 255, 0.2)'
                      }}
                      placeholder="50000"
                      required
                    />
                  </div>
                  {errors.baseSalary && (
                    <p className="text-red-400 text-sm mt-1">{errors.baseSalary}</p>
                  )}
                  <p className="text-xs text-gray-500 mt-1">Annual gross salary</p>
                </div>

                {/* Attendance */}
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Attendance Days
                  </label>
                  <input
                    type="number"
                    name="attendance"
                    value={formData.attendance}
                    onChange={handleChange}
                    min="0"
                    max="31"
                    className={`w-full px-4 py-3 rounded-lg text-white transition-all ${
                      errors.attendance ? 'border-red-500' : 'border-gray-700'
                    }`}
                    style={{
                      background: '#0a0a1a',
                      border: '1px solid rgba(0, 243, 255, 0.2)'
                    }}
                    placeholder="22"
                  />
                  {errors.attendance && (
                    <p className="text-red-400 text-sm mt-1">{errors.attendance}</p>
                  )}
                  <p className="text-xs text-gray-500 mt-1">
                    Rate: <span className="text-cyan-300">{formData.attendanceRate}</span>
                  </p>
                </div>

                {/* Additions */}
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Monthly Additions ($)
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 transform -translate-y-1/2 text-green-400">
                      +
                    </span>
                    <input
                      type="number"
                      name="additions"
                      value={formData.additions}
                      onChange={handleChange}
                      min="0"
                      step="0.01"
                      className={`w-full pl-10 pr-4 py-3 rounded-lg text-white transition-all ${
                        errors.additions ? 'border-red-500' : 'border-gray-700'
                      }`}
                      style={{
                        background: '#0a0a1a',
                        border: '1px solid rgba(0, 243, 255, 0.2)'
                      }}
                      placeholder="500"
                    />
                  </div>
                  {errors.additions && (
                    <p className="text-red-400 text-sm mt-1">{errors.additions}</p>
                  )}
                  <p className="text-xs text-gray-500 mt-1">Bonuses, overtime, etc.</p>
                </div>

                {/* Deductions */}
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Monthly Deductions ($)
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 transform -translate-y-1/2 text-red-400">
                      -
                    </span>
                    <input
                      type="number"
                      name="deductions"
                      value={formData.deductions}
                      onChange={handleChange}
                      min="0"
                      step="0.01"
                      className={`w-full pl-10 pr-4 py-3 rounded-lg text-white transition-all ${
                        errors.deductions ? 'border-red-500' : 'border-gray-700'
                      }`}
                      style={{
                        background: '#0a0a1a',
                        border: '1px solid rgba(0, 243, 255, 0.2)'
                      }}
                      placeholder="200"
                    />
                  </div>
                  {errors.deductions && (
                    <p className="text-red-400 text-sm mt-1">{errors.deductions}</p>
                  )}
                  <p className="text-xs text-gray-500 mt-1">Taxes, insurance, etc.</p>
                </div>

                {/* Net Salary (Read-only) */}
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Calculated Monthly Net Salary
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 transform -translate-y-1/2 text-white">
                      $
                    </span>
                    <input
                      type="text"
                      value={formData.netSalary ? `$${formData.netSalary}` : '$0.00'}
                      readOnly
                      className="w-full pl-10 pr-4 py-3 rounded-lg text-white font-bold text-xl"
                      style={{
                        background: 'rgba(0, 255, 157, 0.1)',
                        border: '1px solid rgba(0, 255, 157, 0.2)',
                        color: '#00ff9d'
                      }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Calculated as: (Annual Base Salary ÷ 12) + Additions - Deductions
                  </p>
                </div>

                {/* Payment Status */}
                <div className="md:col-span-2">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      name="paid"
                      checked={formData.paid}
                      onChange={handleChange}
                      className="w-5 h-5 rounded"
                      style={{
                        background: '#0a0a1a',
                        border: '1px solid rgba(0, 243, 255, 0.5)'
                      }}
                    />
                    <span className="text-white font-medium">Mark as Paid</span>
                    <span className="px-2 py-1 text-xs rounded bg-green-900/30 text-green-400">

                    </span>
                  </label>
                  <p className="text-xs text-gray-500 mt-1 ml-8">
                    If checked, this payroll will be marked as paid immediately
                  </p>
                </div>
              </div>

              {/* Form Actions */}
              <div className="flex flex-col md:flex-row justify-end gap-4 pt-6 border-t"
                style={{ borderColor: 'rgba(0, 243, 255, 0.1)' }}
              >
                <button
                  type="button"
                  onClick={handleCancel}
                  className="px-6 py-3 rounded-lg font-medium transition-all hover:translate-y-[-px]"
                  style={{
                    background: 'rgba(255, 68, 68, 0.1)',
                    color: '#ff4444',
                    border: '1px solid rgba(255, 68, 68, 0.2)'
                  }}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 rounded-lg font-medium transition-all hover:translate-y-[-px] flex items-center justify-center gap-2"
                  style={{
                    background: 'rgba(0, 255, 157, 0.1)',
                    color: '#00ff9d',
                    border: '1px solid rgba(0, 255, 157, 0.2)'
                  }}
                >
                  {submitting ? (
                    <>
                      <span className="animate-spin h-4 w-4 border-2 border-green-400 border-t-transparent rounded-full"></span>
                      Adding Payroll...
                    </>
                  ) : (
                    'Add Payroll Record'
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Quick Help */}
          <div className="rounded-2xl p-6"
            style={{
              background: '#1e1e3a',
              border: '1px solid rgba(0, 243, 255, 0.1)'
            }}
          >
            <h3 className="text-lg font-bold text-white mb-4">💡 Quick Help</h3>
            <ul className="space-y-2 text-sm text-gray-400">
              <li className="flex items-start gap-2">
                <span className="text-cyan-400 mt-1">•</span>
                <span><strong>Base Salary</strong>: Enter the annual gross salary</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-cyan-400 mt-1">•</span>
                <span><strong>Additions</strong>: Monthly bonuses, overtime, allowances, etc.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-cyan-400 mt-1">•</span>
                <span><strong>Deductions</strong>: Taxes, insurance, loan repayments, etc.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-cyan-400 mt-1">•</span>
                <span><strong>Net Salary</strong>: Automatically calculated monthly take-home pay</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-cyan-400 mt-1">•</span>
                <span><strong>Mark as Paid</strong>: Check this if payment has already been processed.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-cyan-400 mt-1">•</span>
                <span><strong>After Submission</strong>: Form will reset for next entry. Use the "Go to Payroll List" button to view all records.</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <footer className="mt-8 pt-6 border-t text-center"
          style={{ borderColor: 'rgba(0, 243, 255, 0.1)' }}
        >
          <p className="text-sm" style={{ color: '#6c6c9c' }}>
            Bareera Intl. - Codecraft Studios Pakistan (CSP) {new Date().getFullYear()}
          </p>

          <div className="flex items-center justify-center gap-4 mt-2">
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

export default AddPayroll;