// src/components/ApplyLeave.jsx
import React, { useState, useEffect} from 'react';
import { useNavigate } from 'react-router-dom';
import Esidebar from './Esidebar';
import { databases, ID } from '../lib/appwrite';
import { useCurrentUser } from '../hooks/useCurrentUser';

// ENV
const DATABASE_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const LEAVE_COL = import.meta.env.VITE_APPWRITE_LEAVEREQUESTS_COLLECTION_ID;
const ACTIVITIES_COL = import.meta.env.VITE_APPWRITE_ACTIVITIES_COLLECTION_ID;

/* ================= FORM FIELD ================= */
const FormField = ({
  label,
  name,
  type = 'text',
  placeholder,
  required = false,
  value,
  onChange,
  error,
}) => (
  <div>
    <label className="block text-sm font-medium mb-2" style={{ color: '#b0b0ff' }}>
      {label} {required && <span className="text-red-400">*</span>}
    </label>

    <input
      type={type}
      name={name}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      required={required}
      className={`w-full px-4 py-3 rounded-lg ${error ? 'border-red-500' : ''}`}
      style={{
        background: 'rgba(30, 30, 58, 0.5)',
        border: error ? '1px solid #ff2a6d' : '1px solid rgba(0, 243, 255, 0.1)',
        color: 'white',
      }}
    />

    {error && (
      <p className="text-sm mt-1" style={{ color: '#ff2a6d' }}>
        {error}
      </p>
    )}
  </div>
);


const ApplyLeave = () => {
  const navigate = useNavigate();
  const { profile } = useCurrentUser();


  /* ================= SIDEBAR ================= */
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const toggleSidebar = () => setIsSidebarOpen((p) => !p);
  const closeSidebar = () => setIsSidebarOpen(false);
  const handleNavigation = (path) => {
    navigate(path);
    closeSidebar();
  };

  /* ================= FORM STATE ================= */
  const [formData, setFormData] = useState({
    leaveType: 'Annual Leave',
    startDate: '',
    endDate: '',
    reason: '',
    emergencyContact: '',
    addressDuringLeave: '',
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
  if (profile) {
    setLoading(false);
  }
}, [profile]);



  /* ================= EMPLOYEE DATA ================= */
  const employee = {
    name: profile?.fullName || '',
    employeeId: profile?.$id || '',
    department: profile?.department || '',
    remainingLeaves: {
      annual: 15,
      sick: 10,
      casual: 5,
      emergency: 3,
    },
  };

  const leaveTypes = [
    { value: 'Annual Leave', icon: '🏖️', description: 'Paid vacation leave', days: employee.remainingLeaves.annual },
    { value: 'Sick Leave', icon: '🤒', description: 'Medical or health-related', days: employee.remainingLeaves.sick },
    { value: 'Casual Leave', icon: '📅', description: 'Short personal leave', days: employee.remainingLeaves.casual },
    { value: 'Emergency Leave', icon: '🚨', description: 'Urgent personal matters', days: employee.remainingLeaves.emergency },
    { value: 'Maternity Leave', icon: '👶', description: 'For new parents', days: 90 },
    { value: 'Paternity Leave', icon: '👨‍👦', description: 'For new fathers', days: 10 },
    { value: 'Study Leave', icon: '📚', description: 'Educational purposes', days: 10 },
    { value: 'Unpaid Leave', icon: '💰', description: 'Leave without pay', days: 30 },
  ];

  /* ================= HELPERS ================= */
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((p) => ({ ...p, [name]: value }));
    if (errors[name]) setErrors((p) => ({ ...p, [name]: '' }));
  };

  const calculateDays = () => {
    if (!formData.startDate || !formData.endDate) return 0;
    const start = new Date(formData.startDate);
    const end = new Date(formData.endDate);
    return Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.startDate) newErrors.startDate = 'Start date is required';
    if (!formData.endDate) newErrors.endDate = 'End date is required';
    if (!formData.reason.trim() || formData.reason.length < 10)
      newErrors.reason = 'Please provide a detailed reason (min 10 characters)';
    return newErrors;
  };

  /* ================= SUBMIT ================= */
  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);

    try {
      // CREATE LEAVE REQUEST
      await databases.createDocument(
        DATABASE_ID,
        LEAVE_COL,
        ID.unique(),
        {
          userId: profile.$id,
          startDate: new Date(formData.startDate).toISOString(),
          endDate: new Date(formData.endDate).toISOString(),
          leaveType: formData.leaveType,
          reason: formData.reason,
          status: 'Pending',
          appliedAt: new Date().toISOString(),
        }
      );

      // LOG ACTIVITY
      await databases.createDocument(
        DATABASE_ID,
        ACTIVITIES_COL,
        ID.unique(),
        {
          userId: profile.$id,
          userName: profile.fullName,
          action: 'Leave Applied',
          status: 'Pending',
          details: `${formData.leaveType} (${calculateDays()} days)`,
          timestamp: new Date().toISOString(),
        }
      );

      setFormData({
        leaveType: 'Annual Leave',
        startDate: '',
        endDate: '',
        reason: '',
        emergencyContact: '',
        addressDuringLeave: '',
      });

      setSubmitSuccess(true);
      setTimeout(() => setSubmitSuccess(false), 5000);
    } catch (err) {
      console.error(err);
      alert('Failed to submit leave request');
    } finally {
      setIsSubmitting(false);
    }
  };
  
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-white">Loading...</div>;
  }

  return (
    <div
      className="min-h-screen relative"
      style={{
        background: '#0a0a1a',
        backgroundImage: `
          radial-gradient(circle at 10% 20%, rgba(157, 78, 221, 0.1) 0%, transparent 20%),
          radial-gradient(circle at 90% 80%, rgba(0, 243, 255, 0.1) 0%, transparent 20%)
        `,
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
                  background: 'rgba(10, 10, 26, 0.9)',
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
                <p className="text-gray-400 mt-1">Apply for Leave</p>
              </div>
            </div>
          </div>

          {/* Success Message */}
          {submitSuccess && (
            <div
              className="mb-6 p-4 rounded-lg"
              style={{
                background: 'rgba(0, 255, 157, 0.1)',
                border: '1px solid rgba(0, 255, 157, 0.3)',
              }}
            >
              <div className="flex items-center gap-3">
                <span className="text-xl">✅</span>
                <div>
                  <p className="font-medium text-white">Leave application submitted!</p>
                  <p className="text-sm" style={{ color: '#00ff9d' }}>
                    Your request has been sent for approval. You can track the status below.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Employee Info */}
          <div
            className="rounded-2xl p-6 mb-8"
            style={{
              background: '#1e1e3a',
              border: '1px solid rgba(0, 243, 255, 0.1)',
            }}
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-linear-to-r from-cyan-500 to-purple-600 flex items-center justify-center text-white text-2xl font-bold">
                  {employee.name.charAt(0)}
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">{employee.name}</h2>
                  <p className="text-gray-400">
                    {employee.employeeId} • {employee.department}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {Object.entries(employee.remainingLeaves).map(([type, days]) => (
                  <div key={type} className="text-center">
                    <p className="text-2xl font-bold text-white">{days}</p>
                    <p className="text-sm capitalize" style={{ color: '#6c6c9c' }}>
                      {type} Days
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Leave Application Form */}
          <div className="lg:col-span-2">
            <div
              className="rounded-2xl p-6 mb-8"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)',
              }}
            >
              <div className="flex items-center gap-3 mb-6">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl"
                  style={{
                    background: 'rgba(0, 243, 255, 0.1)',
                    color: '#00f3ff',
                  }}
                >
                  📝
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">New Leave Application</h2>
                  <p className="text-sm" style={{ color: '#6c6c9c' }}>
                    Fill in the details below
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Leave Type Selection */}
                <div>
                  <label
                    className="block text-sm font-medium mb-3"
                    style={{ color: '#b0b0ff' }}
                  >
                    Leave Type <span className="text-red-400">*</span>
                  </label>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {leaveTypes.map((type) => (
                      <button
                        key={type.value}
                        type="button"
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, leaveType: type.value }));
                          if (errors.leaveType)
                            setErrors((prev) => ({ ...prev, leaveType: '' }));
                        }}
                        className={`p-4 rounded-xl text-center transition-all ${
                          formData.leaveType === type.value
                            ? 'ring-2 ring-cyan-500'
                            : 'hover:bg-gray-800/50'
                        }`}
                        style={{
                          background:
                            formData.leaveType === type.value
                              ? 'rgba(0, 243, 255, 0.1)'
                              : 'rgba(21, 21, 43, 0.5)',
                          border: '1px solid rgba(0, 243, 255, 0.1)',
                        }}
                      >
                        <div className="text-2xl mb-2">{type.icon}</div>
                        <p className="font-medium text-white mb-1">{type.value}</p>
                        <p className="text-xs" style={{ color: '#6c6c9c' }}>
                          {type.days} days • {type.description}
                        </p>
                      </button>
                    ))}
                  </div>
                  {errors.leaveType && (
                    <p className="text-sm mt-2" style={{ color: '#ff2a6d' }}>
                      {errors.leaveType}
                    </p>
                  )}
                </div>

                {/* Dates Selection */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <FormField
                    label="Start Date"
                    name="startDate"
                    type="date"
                    required
                    value={formData.startDate}
                    onChange={handleChange}
                    error={errors.startDate}
                  />

                  <FormField
                    label="End Date"
                    name="endDate"
                    type="date"
                    required
                    value={formData.endDate}
                    onChange={handleChange}
                    error={errors.endDate}
                  />

                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: '#b0b0ff' }}
                    >
                      Total Days
                    </label>
                    <div
                      className="px-4 py-3 rounded-lg text-center"
                      style={{
                        background: 'rgba(30, 30, 58, 0.5)',
                        border: '1px solid rgba(0, 243, 255, 0.1)',
                        color: 'white',
                      }}
                    >
                      <p className="text-2xl font-bold text-cyan-400">{calculateDays()}</p>
                      <p className="text-sm" style={{ color: '#6c6c9c' }}>
                        working days
                      </p>
                    </div>
                    {errors.days && (
                      <p className="text-sm mt-1" style={{ color: '#ff2a6d' }}>
                        {errors.days}
                      </p>
                    )}
                  </div>
                </div>

                {/* Reason */}
                <div>
                  <label
                    className="block text-sm font-medium mb-2"
                    style={{ color: '#b0b0ff' }}
                  >
                    Reason for Leave <span className="text-red-400">*</span>
                  </label>
                  <textarea
                    name="reason"
                    value={formData.reason}
                    onChange={handleChange}
                    placeholder="Please provide a detailed reason for your leave..."
                    rows="4"
                    className={`w-full px-4 py-3 rounded-lg resize-none ${
                      errors.reason ? 'border-red-500' : ''
                    }`}
                    style={{
                      background: 'rgba(30, 30, 58, 0.5)',
                      border: errors.reason
                        ? '1px solid #ff2a6d'
                        : '1px solid rgba(0, 243, 255, 0.1)',
                      color: 'white',
                    }}
                  />
                  <div className="flex justify-between mt-2">
                    <p className="text-sm" style={{ color: '#6c6c9c' }}>
                      Minimum 10 characters required
                    </p>
                    <p
                      className={`text-sm ${
                        formData.reason.length < 10 ? 'text-red-400' : 'text-green-400'
                      }`}
                    >
                      {formData.reason.length}/10
                    </p>
                  </div>
                  {errors.reason && (
                    <p className="text-sm mt-1" style={{ color: '#ff2a6d' }}>
                      {errors.reason}
                    </p>
                  )}
                </div>

                {/* Optional Fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    label="Emergency Contact (Optional)"
                    name="emergencyContact"
                    placeholder="Phone number for emergencies"
                    value={formData.emergencyContact}
                    onChange={handleChange}
                    error={errors.emergencyContact}
                  />

                  <FormField
                    label="Address During Leave (Optional)"
                    name="addressDuringLeave"
                    placeholder="Where can you be reached?"
                    value={formData.addressDuringLeave}
                    onChange={handleChange}
                    error={errors.addressDuringLeave}
                  />
                </div>

                {/* Form Actions */}
                <div className="flex gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setFormData({
                        leaveType: 'Annual Leave',
                        startDate: '',
                        endDate: '',
                        reason: '',
                        emergencyContact: '',
                        addressDuringLeave: '',
                      });
                      setErrors({});
                    }}
                    className="px-6 py-3 rounded-lg border font-medium hover:bg-gray-800/50 transition-colors"
                    style={{
                      borderColor: 'rgba(0, 243, 255, 0.1)',
                      color: '#b0b0ff',
                      background: 'rgba(30, 30, 58, 0.3)',
                    }}
                  >
                    Clear Form
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 px-6 py-3 rounded-lg font-medium hover:opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{
                      background: 'linear-gradient(to right, #00f3ff, #9d4edd)',
                      color: 'white',
                    }}
                  >
                    {isSubmitting ? (
                      <div className="flex items-center justify-center">
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        <span className="ml-2">Submitting...</span>
                      </div>
                    ) : (
                      'Submit Leave Application'
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Sidebar - Quick Info & Next Steps */}
          <div className="space-y-6">
            {/* Quick Info */}
            <div
              className="rounded-2xl p-6"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)',
              }}
            >
              <h3 className="text-lg font-bold text-white mb-4">💡 Quick Tips</h3>
              <ul className="space-y-3">
                {[
                  'Submit requests at least 1 day in advance',
                  'Provide detailed reasons for better approval',
                  'Check your remaining leave balance',
                  'Emergency contact is recommended',
                  'Keep your manager informed',
                ].map((tip, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span className="text-cyan-400 mt-1">•</span>
                    <p className="text-sm" style={{ color: '#b0b0ff' }}>
                      {tip}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer
          className="mt-8 pt-6 border-t text-center"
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
                Application Status:{' '}
                <span className="text-green-400">Ready to submit</span>
              </p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default ApplyLeave;
