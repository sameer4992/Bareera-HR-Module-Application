import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { databases, ID, Query } from '../lib/appwrite';
import Sidebar from './Sidebar';

const FormField = ({
  label,
  name,
  type = 'text',
  value,
  onChange,
  placeholder,
  required = false,
  error,
  children
}) => (
  <div>
    <label className="block text-sm font-medium mb-2" style={{ color: '#b0b0ff' }}>
      {label} {required && <span className="text-red-400">*</span>}
    </label>

    {children ? (
      children
    ) : (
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
    )}

    {error && (
      <p className="text-sm mt-1" style={{ color: '#ff2a6d' }}>
        {error}
      </p>
    )}
  </div>
);

const AddEmployee = () => {
  const navigate = useNavigate();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const toggleSidebar = () => setIsSidebarOpen(p => !p);
  const closeSidebar = () => setIsSidebarOpen(false);

  const handleNavigation = (path) => {
    navigate(path);
    closeSidebar();
  };

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phoneNumber: '',
    department: '',
    role: 'employee',
    dateJoined: '',
    position: '',
    dateOfBirth: '',
    address: '',
    city: '',
    country: '',
    status: 'Active',
    notes: '',
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const departments = [ 'HR', 'Finance', 'Sales', 'IT', 'Logistics'];
  const roles = ['employee', 'manager'];
  const statuses = ['Active', 'Inactive', 'On Leave'];

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(p => ({ ...p, [name]: value }));
    if (errors[name]) setErrors(p => ({ ...p, [name]: '' }));
  };

  const validateForm = () => {
    const e = {};
    if (!formData.fullName.trim()) e.fullName = 'Full name is required';
    if (!formData.email.trim()) e.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) e.email = 'Invalid email';
    if (!formData.phoneNumber.trim()) e.phoneNumber = 'Phone number is required';
    if (!formData.department) e.department = 'Department is required';
    if (!formData.position) e.position = 'Position is required';
    if (!formData.dateJoined) e.dateJoined = 'Date joined is required';
    if (!formData.dateOfBirth) e.dateOfBirth = 'Date of birth is required';
    return e;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);

    try {
      // 1️⃣ Check duplicate employee (DB only)
      const existing = await databases.listDocuments(
        import.meta.env.VITE_APPWRITE_DATABASE_ID,
        import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID,
        [Query.equal('email', formData.email.trim())]
      );

      if (existing.total > 0) {
        alert('An employee with this email already exists.');
        setIsSubmitting(false);
        return;
      }

      // 2️⃣ Create USERS document ONLY - NO PAYROLL CREATION
      const userDoc = await databases.createDocument(
        import.meta.env.VITE_APPWRITE_DATABASE_ID,
        import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID,
        ID.unique(),
        {
          email: formData.email.trim(),
          fullName: formData.fullName.trim(),
          role: formData.role,
          dateJoined: new Date(formData.dateJoined).toISOString(),
          department: formData.department,
          phoneNumber: formData.phoneNumber,
          position: formData.position,
          status: formData.status,
          dateOfBirth: new Date(formData.dateOfBirth).toISOString(),
          address: formData.address,
          city: formData.city,
          country: formData.country,
          profilePicture: null,
          // Note: No salary field here - it doesn't exist in users collection
          // Salary is handled separately in the payroll collection
        }
      );

      // 3️⃣ Activity log - ONLY user creation, no payroll
      await databases.createDocument(
        import.meta.env.VITE_APPWRITE_DATABASE_ID,
        import.meta.env.VITE_APPWRITE_ACTIVITIES_COLLECTION_ID,
        ID.unique(),
        {
          userId: userDoc.$id,
          userName: formData.fullName,
          action: 'Employee Added',
          status: 'Success',
          details: `New employee ${formData.fullName} added to the system. Notes: ${formData.notes || 'None'}`,
          timestamp: new Date().toISOString(),
        }
      );

      setSubmitSuccess(true);
      setTimeout(() => setSubmitSuccess(false), 5000);

      // Reset form
      setFormData({
        fullName: '',
        email: '',
        phoneNumber: '',
        department: '',
        role: 'employee',
        dateJoined: '',
        position: '',
        dateOfBirth: '',
        address: '',
        city: '',
        country: '',
        status: 'Active',
        notes: '',
      });

    } catch (err) {
      console.error(err);
      alert(err.message || 'Failed to add employee');
    } finally {
      setIsSubmitting(false);
    }
  };

  const completionPercent = useMemo(() => {
    const total = Object.keys(formData).length;
    const filled = Object.values(formData).filter(v => v && v.toString().trim()).length;
    return Math.round((filled / total) * 100);
  }, [formData]);

  return (
    <div className="min-h-screen relative" style={{ background: '#0a0a1a' }}>
      <div className={`fixed top-0 left-0 h-full z-50 transform transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <Sidebar onNavigate={handleNavigation} onClose={closeSidebar} />
      </div>
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40"
          style={{ background: 'rgba(0, 0, 0, 0.5)' }}
          onClick={closeSidebar}
        />
      )}

      {/* MAIN CONTENT */}
      <div className="relative z-30 p-6">
        {/* HEADER */}
        <div className="mb-8">
          <div className="flex items-center gap-4 mb-6">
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
              <p className="text-gray-400 mt-1">Add New Employee</p>
            </div>
          </div>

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
                  <p className="font-medium text-white">Employee added successfully!</p>
                  <p className="text-sm" style={{ color: '#00ff9d' }}>
                    User added to system. To add salary details, please visit the Add Payroll page.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* FORM */}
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
                  👤
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">Employee Information</h2>
                  <p className="text-sm" style={{ color: '#6c6c9c' }}>
                    Enter employee details
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                {/* NAME + EMAIL */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    label="Full Name"
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleChange}
                    placeholder="Enter full name"
                    required
                    error={errors.fullName}
                  />

                  <FormField
                    label="Email Address"
                    name="email"
                    type="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="employee@company.com"
                    required
                    error={errors.email}
                  />
                </div>

                {/* PHONE */}
                <FormField
                  label="Phone Number"
                  name="phoneNumber"
                  value={formData.phoneNumber}
                  onChange={handleChange}
                  placeholder="+92 3xx xxx xxxx"
                  required
                  error={errors.phoneNumber}
                />

                {/* DEPARTMENT + POSITION */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField label="Department" name="department" required error={errors.department}>
                    <select
                      name="department"
                      value={formData.department}
                      onChange={handleChange}
                      className="w-full px-4 py-3 rounded-lg"
                      style={{
                        background: 'rgba(30, 30, 58, 0.5)',
                        border: errors.department
                          ? '1px solid #ff2a6d'
                          : '1px solid rgba(0, 243, 255, 0.1)',
                        color: 'white',
                      }}
                    >
                      <option value="">Select Department</option>
                      {departments.map((d) => (
                        <option key={d} value={d} className="bg-gray-900">
                          {d}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField
                    label="Position"
                    name="position"
                    value={formData.position}
                    onChange={handleChange}
                    placeholder="e.g., Software Engineer"
                    required
                    error={errors.position}
                  />
                </div>

                {/* DATES */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    label="Date Joined"
                    name="dateJoined"
                    type="date"
                    value={formData.dateJoined}
                    onChange={handleChange}
                    required
                    error={errors.dateJoined}
                  />

                  <FormField
                    label="Date of Birth"
                    name="dateOfBirth"
                    type="date"
                    value={formData.dateOfBirth}
                    onChange={handleChange}
                    required
                    error={errors.dateOfBirth}
                  />
                </div>

                {/* ADDRESS */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <FormField
                    label="Address"
                    name="address"
                    value={formData.address}
                    onChange={handleChange}
                    placeholder="Street address"
                  />

                  <FormField
                    label="City"
                    name="city"
                    value={formData.city}
                    onChange={handleChange}
                    placeholder="City"
                  />

                  <FormField
                    label="Country"
                    name="country"
                    value={formData.country}
                    onChange={handleChange}
                    placeholder="Country"
                  />
                </div>

                {/* ROLE + STATUS */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField label="Role" name="role" required error={errors.role}>
                    <select
                      name="role"
                      value={formData.role}
                      onChange={handleChange}
                      className="w-full px-4 py-3 rounded-lg"
                      style={{
                        background: 'rgba(30, 30, 58, 0.5)',
                        border:
                          '1px solid rgba(0, 243, 255, 0.1)',
                        color: 'white',
                      }}
                    >
                      {roles.map((r) => (
                        <option key={r} value={r} className="bg-gray-900">
                          {r}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField label="Employment Status" name="status">
                    <select
                      name="status"
                      value={formData.status}
                      onChange={handleChange}
                      className="w-full px-4 py-3 rounded-lg"
                      style={{
                        background: 'rgba(30, 30, 58, 0.5)',
                        border: '1px solid rgba(0, 243, 255, 0.1)',
                        color: 'white',
                      }}
                    >
                      {statuses.map((s) => (
                        <option key={s} value={s} className="bg-gray-900">
                          {s}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>

                {/* NOTES */}
                <FormField label="Additional Notes" name="notes">
                  <textarea
                    name="notes"
                    rows="3"
                    value={formData.notes}
                    onChange={handleChange}
                    placeholder="Any additional information..."
                    className="w-full px-4 py-3 rounded-lg resize-none"
                    style={{
                      background: 'rgba(30, 30, 58, 0.5)',
                      border: '1px solid rgba(0, 243, 255, 0.1)',
                      color: 'white',
                    }}
                  />
                </FormField>

                {/* BUTTONS */}
                <div className="flex gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setFormData({
                        fullName: '',
                        email: '',
                        phoneNumber: '',
                        department: '',
                        role: 'employee',
                        dateJoined: '',
                        position: '',
                        dateOfBirth: '',
                        address: '',
                        city: '',
                        country: '',
                        status: 'Active',
                        notes: '',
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
                        <span className="ml-2">Adding Employee...</span>
                      </div>
                    ) : (
                      'Add Employee to System'
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* -------- RIGHT SIDEBAR: TIPS + STATUS -------- */}
          <div className="space-y-6">
            {/* Quick Tips */}
            <div
              className="rounded-2xl p-6"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)',
              }}
            >
              <h3 className="text-lg font-bold text-white mb-4">📝 Quick Tips</h3>
              <ul className="space-y-3">
                {[
                  'Ensure all required fields (*) are filled.',
                  'Use a valid email format.',
                  'Phone numbers should include country code.',
                  'Correctly select department & role.',
                  'Check the date fields before submitting.',
                  'To add salary details, create payroll separately in the Add Payroll page.',
                ].map((tip, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-cyan-400 mt-1">•</span>
                    <p className="text-sm" style={{ color: '#b0b0ff' }}>
                      {tip}
                    </p>
                  </li>
                ))}
              </ul>
            </div>

            {/* Form Status */}
            <div
              className="rounded-2xl p-6"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)',
              }}
            >
              <h3 className="text-lg font-bold text-white mb-4">📊 Form Status</h3>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span style={{ color: '#b0b0ff' }}>Completion</span>
                    <span className="text-white font-medium">{completionPercent}%</span>
                  </div>

                  <div
                    className="h-2 rounded-full overflow-hidden"
                    style={{ background: 'rgba(255, 255, 255, 0.1)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-1000"
                      style={{
                        background: 'linear-gradient(to right, #00f3ff, #9d4edd)',
                        width: `${completionPercent}%`,
                      }}
                    ></div>
                  </div>
                </div>

                <div>
                  <p className="text-sm mb-2" style={{ color: '#b0b0ff' }}>
                    Core Fields
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {[
                      { key: 'fullName', label: 'Full Name' },
                      { key: 'email', label: 'Email' },
                      { key: 'phoneNumber', label: 'Phone' },
                      { key: 'department', label: 'Department' },
                      { key: 'position', label: 'Position' },
                      { key: 'dateJoined', label: 'Joined' },
                      { key: 'dateOfBirth', label: 'DOB' },
                    ].map((f) => (
                      <span
                        key={f.key}
                        className={`px-2 py-1 rounded text-xs ${
                          formData[f.key]
                            ? 'bg-green-900/30 text-green-400'
                            : 'bg-red-900/30 text-red-400'
                        }`}
                      >
                        {f.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* FOOTER */}
        <footer
          className="mt-8 pt-6 border-t text-center"
          style={{ borderColor: 'rgba(0, 243, 255, 0.1)' }}
        >
          <p className="text-sm" style={{ color: '#6c6c9c' }}>
            Bareera Intl. - Codecraft Studios Pakistan (CSP) 2025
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

export default AddEmployee;