import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Esidebar from './Esidebar';
import Sidebar from './Sidebar';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { databases, Query, account, ID } from '../lib/appwrite';

const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const USERS_COL = import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID;
const ACTIVITIES_COL = import.meta.env.VITE_APPWRITE_ACTIVITIES_COLLECTION_ID;

// Password validation utility function
const validatePassword = (password) => {
  const requirements = [];
  
  if (password.length < 8) {
    requirements.push("Minimum 8 characters");
  }
  
  if (!/[A-Z]/.test(password)) {
    requirements.push("Include uppercase letters");
  }
  
  if (!/[a-z]/.test(password)) {
    requirements.push("Include lowercase letters");
  }
  
  if (!/\d/.test(password)) {
    requirements.push("Include at least one number");
  }
  
  return {
    isValid: requirements.length === 0,
    requirements
  };
};

const ProfileSettings = () => {
  const navigate = useNavigate();
  const { profile } = useCurrentUser();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  
  // User data
  const [userData, setUserData] = useState({
    userId: '',
    fullName: '',
    firstName: '',
    lastName: '',
    email: '',
    phoneNumber: '',
    department: '',
    position: '',
    dateJoined: '',
    dateOfBirth: '',
    address: '',
    city: '',
    country: '',
    bio: '',
    role: '',
    status: '',
    profilePicture: ''
  });

  // Password change form
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: ""
  });

  // Settings state
  const [settings, setSettings] = useState({
    emailNotifications: true,
    pushNotifications: true,
    twoFactorAuth: false,
    privacyMode: false
  });

  // Form errors
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordRequirements, setPasswordRequirements] = useState([]);

  const toggleSidebar = () => setIsSidebarOpen(prev => !prev);
  const closeSidebar = () => setIsSidebarOpen(false);

  const handleNavigation = (path) => {
    navigate(path);
    closeSidebar();
  };

  /* ================= LOAD USER DATA ================= */
  // In the component, replace the useEffect with this:
useEffect(() => {
  if (profile) {
    // Use the profile data from useCurrentUser hook
    const nameParts = (profile.fullName || '').split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    const formatDateForInput = (dateString) => {
      if (!dateString) return '';
      const date = new Date(dateString);
      return date.toISOString().split('T')[0];
    };

    setUserData({
      userId: profile.$id,
      fullName: profile.fullName || '',
      firstName: firstName,
      lastName: lastName,
      email: profile.email || '',
      phoneNumber: profile.phoneNumber || '',
      department: profile.department || 'Not assigned',
      position: profile.position || 'Employee',
      dateJoined: formatDateForInput(profile.dateJoined) || new Date().toISOString().split('T')[0],
      dateOfBirth: formatDateForInput(profile.dateOfBirth) || '',
      address: profile.address || '',
      city: profile.city || '',
      country: profile.country || '',
      bio: profile.bio || 'No bio provided.',
      role: profile.role || 'employee',
      status: profile.status || 'active',
      profilePicture: profile.profilePicture || ''
    });
    
    setLoading(false);
  }
}, [profile]);

  /* ================= HANDLERS ================= */
  const handleUserDataChange = (e) => {
    const { name, value } = e.target;
    setUserData((prev) => ({
      ...prev,
      [name]: value,
    }));

    if (errors[name]) {
      setErrors((prev) => ({
        ...prev,
        [name]: "",
      }));
    }
  };

  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    
    if (name === 'newPassword') {
      // Validate password requirements in real-time
      const validation = validatePassword(value);
      setPasswordRequirements(validation.requirements);
    }
    
    setPasswordForm((prev) => ({
      ...prev,
      [name]: value,
    }));

    if (errors[name]) {
      setErrors((prev) => ({
        ...prev,
        [name]: "",
      }));
    }
  };

  const handleSettingToggle = (setting) => {
    setSettings((prev) => ({
      ...prev,
      [setting]: !prev[setting],
    }));
  };

  /* ================= VALIDATION ================= */
  const validateProfileForm = () => {
    const newErrors = {};

    if (!userData.firstName.trim()) newErrors.firstName = "First name is required";
    if (!userData.lastName.trim()) newErrors.lastName = "Last name is required";

    if (!userData.email.trim()) {
      newErrors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userData.email)) {
      newErrors.email = "Email is invalid";
    }

    // Validate phone number if provided
    const digitsOnly = (userData.phoneNumber || "").replace(/\D/g, "");
    if (userData.phoneNumber && digitsOnly.length < 10) {
      newErrors.phoneNumber = "Phone number is invalid";
    }

    // Validate date of birth if provided (not in future)
    if (userData.dateOfBirth) {
      const dob = new Date(userData.dateOfBirth);
      const today = new Date();
      if (dob > today) {
        newErrors.dateOfBirth = "Date of birth cannot be in the future";
      }
    }

    return newErrors;
  };

  const validatePasswordForm = () => {
    const newErrors = {};
    
    // Clear previous password requirements
    setPasswordRequirements([]);

    if (!passwordForm.currentPassword.trim()) {
      newErrors.currentPassword = "Current password is required";
    }

    if (!passwordForm.newPassword.trim()) {
      newErrors.newPassword = "New password is required";
    } else {
      // Use the new simplified validation
      const validation = validatePassword(passwordForm.newPassword);
      if (!validation.isValid) {
        setPasswordRequirements(validation.requirements);
        newErrors.newPassword = "Password does not meet requirements";
      }
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      newErrors.confirmPassword = "Passwords do not match";
    }

    return newErrors;
  };

  /* ================= SAVE PROFILE ================= */
  const handleSaveProfile = async () => {
    const validationErrors = validateProfileForm();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSaving(true);

    try {
      // Combine first and last name
      const fullName = `${userData.firstName} ${userData.lastName}`.trim();
      
      // Prepare update data matching your schema
      const updateData = {
        fullName: fullName,
        email: userData.email,
        phoneNumber: userData.phoneNumber || '',
        department: userData.department || '',
        position: userData.position || '',
        address: userData.address || '',
        city: userData.city || '',
        country: userData.country || '',
        bio: userData.bio || '',
        dateOfBirth: userData.dateOfBirth || null,
      };

      console.log('Updating user with data:', updateData);

      // Update user document in Appwrite
      await databases.updateDocument(
        DB_ID,
        USERS_COL,
        userData.userId,
        updateData
      );

      // Update user data state
      setUserData(prev => ({
        ...prev,
        fullName: fullName,
        ...updateData
      }));

      // Log activity
      try {
        await databases.createDocument(
          DB_ID,
          ACTIVITIES_COL,
          ID.unique(),
          {
            userId: userData.userId,
            userName: fullName,
            action: 'Updated profile settings',
            timestamp: new Date().toISOString(),
            details: JSON.stringify({
              updatedFields: Object.keys(updateData)
            })
          }
        );
      } catch (logErr) {
        console.warn('Failed to log activity:', logErr);
      }

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
      
      console.log("✅ Profile updated successfully");

    } catch (error) {
      console.error("❌ Error updating profile:", error);
      alert(`Failed to update profile: ${error.message}`);
    } finally {
      setIsSaving(false);
    }
  };

/* ================= CHANGE PASSWORD ================= */
const handleChangePassword = async () => {
  const validationErrors = validatePasswordForm();
  if (Object.keys(validationErrors).length > 0) {
    setErrors(validationErrors);
    return;
  }

  setIsSaving(true);

  try {
    await account.deleteSession('current');
    // 🔐 FORCE RE-AUTHENTICATION AS THIS USER
    await account.createEmailPasswordSession(
      userData.email,
      passwordForm.currentPassword
    );

    // ✅ NOW SAFE: password changes ONLY for this user
    await account.updatePassword(
      passwordForm.newPassword,
      passwordForm.currentPassword
    );

      // Log activity
      try {
        await databases.createDocument(
          DB_ID,
          ACTIVITIES_COL,
          ID.unique(),
          {
            userId: userData.userId,
            userName: userData.fullName,
            action: 'Changed password',
            timestamp: new Date().toISOString(),
            details: JSON.stringify({
              changedAt: new Date().toISOString()
            })
          }
        );
      } catch (logErr) {
        console.warn('Failed to log activity:', logErr);
      }

      // Reset form
      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
      
      // Clear password requirements
      setPasswordRequirements([]);

      setPasswordSuccess(true);
      setTimeout(() => setPasswordSuccess(false), 3000);
      
      console.log("✅ Password changed successfully");

    } catch (error) {
      console.error("❌ Error changing password:", error);
      
      if (error.message.includes('Invalid credentials')) {
         alert("Password update failed. Please check your current password.");
      } else if (error.message.includes('password')) {
        alert('Password update failed. Please ensure new password meets requirements.');
      } else {
        alert(`Failed to change password: ${error.message}`);
      }
    } finally {
      setIsSaving(false);
    }
  };

  /* ================= RESET FORM ================= */
  const resetToOriginal = async () => {
    try {
      // Reload original data from database
      const userRes = await databases.listDocuments(
        DB_ID,
        USERS_COL,
        [Query.equal('email', userData.email)]
      );

      if (userRes.total > 0) {
        const userProfile = userRes.documents[0];
        const nameParts = (userProfile.fullName || '').split(' ');
        const firstName = nameParts[0] || '';
        const lastName = nameParts.slice(1).join(' ') || '';

        const formatDateForInput = (dateString) => {
          if (!dateString) return '';
          const date = new Date(dateString);
          return date.toISOString().split('T')[0];
        };

        setUserData({
          userId: userProfile.$id,
          fullName: userProfile.fullName || '',
          firstName: firstName,
          lastName: lastName,
          email: userProfile.email || '',
          phoneNumber: userProfile.phoneNumber || '',
          department: userProfile.department || 'Not assigned',
          position: userProfile.position || 'Employee',
          dateJoined: formatDateForInput(userProfile.dateJoined) || new Date().toISOString().split('T')[0],
          dateOfBirth: formatDateForInput(userProfile.dateOfBirth) || '',
          address: userProfile.address || '',
          city: userProfile.city || '',
          country: userProfile.country || '',
          bio: userProfile.bio || 'No bio provided.',
          role: userProfile.role || 'employee',
          status: userProfile.status || 'active',
          profilePicture: userProfile.profilePicture || ''
        });
      }

      setErrors({});
      alert('Form reset to original values.');
    } catch (err) {
      console.error('Failed to reset form:', err);
    }
  };

  if (loading || !profile) {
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
        background: "#0a0a1a",
        backgroundImage: `
          radial-gradient(circle at 10% 20%, rgba(157, 78, 221, 0.1) 0%, transparent 20%),
          radial-gradient(circle at 90% 80%, rgba(0, 243, 255, 0.1) 0%, transparent 20%)
        `,
      }}
    >
      {/* Sidebar Drawer - Conditionally render based on role */}
<div
  className={`fixed top-0 left-0 h-full z-50 transform transition-transform duration-300 ${
    isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
  }`}
>
  {/* Check profile.role first, then fallback to userData.role */}
 {(profile?.role?.toLowerCase() === 'admin' || userData.role?.toLowerCase() === 'admin') ? (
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
      <div className="relative z-30 p-6">
        {/* Header */}
        <div className="mb-8">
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
                  Profile Settings - Panel
                </p>
              </div>
            </div>
          </div>

          {/* Success Messages */}
          {saveSuccess && (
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
                  <p className="font-medium text-white">
                    Profile updated successfully!
                  </p>
                  <p className="text-sm" style={{ color: "#00ff9d" }}>
                    Your changes have been saved to the database.
                  </p>
                </div>
              </div>
            </div>
          )}

          {passwordSuccess && (
            <div
              className="mb-6 p-4 rounded-lg"
              style={{
                background: "rgba(0, 243, 255, 0.1)",
                border: "1px solid rgba(0, 243, 255, 0.3)",
              }}
            >
              <div className="flex items-center gap-3">
                <span className="text-xl">🔒</span>
                <div>
                  <p className="font-medium text-white">
                    Password changed successfully!
                  </p>
                  <p className="text-sm" style={{ color: "#00f3ff" }}>
                    Your password has been updated in the system.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Profile Header */}
          <div
            className="rounded-2xl p-6 mb-8"
            style={{
              background: "#1e1e3a",
              border: "1px solid rgba(0, 243, 255, 0.1)",
            }}
          >
            <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
              {/* Avatar Section */}
              <div className="text-center">
                <div className="w-32 h-32 rounded-full bg-linear-to-r from-cyan-500 to-purple-600 flex items-center justify-center text-white text-4xl font-bold mb-4 mx-auto">
                  {userData.firstName.charAt(0)}
                  {userData.lastName.charAt(0)}
                </div>
                <button
                  className="px-4 py-2 rounded-lg text-sm font-medium hover:opacity-90 transition-opacity"
                  style={{
                    background: "rgba(0, 243, 255, 0.1)",
                    color: "#00f3ff",
                    border: "1px solid rgba(0, 243, 255, 0.2)",
                  }}
                  onClick={() => alert('Profile photo upload feature coming soon!')}
                >
                  Change Photo
                </button>
              </div>

              {/* Quick Info */}
              <div className="flex-1">
                <div className="mb-6">
                  <h2 className="text-2xl font-bold text-white">
                    {userData.fullName}
                  </h2>
                  <p className="text-gray-400">
                    {userData.position} • {userData.department}
                  </p>
                  <p className="text-sm text-gray-500 mt-1">
                    Role: <span className="text-cyan-300 capitalize">{userData.role}</span>
                    {userData.dateOfBirth && (
                      <>
                        <span className="mx-2">•</span>
                        Age: <span className="text-cyan-300">
                          {Math.floor((new Date() - new Date(userData.dateOfBirth)) / (365.25 * 24 * 60 * 60 * 1000))} years
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <p className="text-sm text-gray-400">User ID</p>
                    <p className="text-white font-medium text-sm">
                      {userData.userId.slice(0, 8)}...
                    </p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm text-gray-400">Join Date</p>
                    <p className="text-white font-medium">
                      {new Date(userData.dateJoined).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm text-gray-400">Account Status</p>
                    <p className="text-green-400 font-medium capitalize">{userData.status || 'Active'}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Main Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Personal Information + Password */}
          <div className="lg:col-span-2">
            {/* Personal Information Form */}
            <div
              className="rounded-2xl p-6 mb-8"
              style={{
                background: "#1e1e3a",
                border: "1px solid rgba(0, 243, 255, 0.1)",
              }}
            >
              <div className="flex items-center gap-3 mb-6">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-xl"
                  style={{
                    background: "rgba(0, 243, 255, 0.1)",
                    color: "#00f3ff",
                  }}
                >
                  👤
                </div>
                <h3 className="text-xl font-bold text-white">
                  Personal Information
                </h3>
              </div>

              <div className="space-y-6">
                {/* First / Last Name */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "#b0b0ff" }}
                    >
                      First Name <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      name="firstName"
                      value={userData.firstName}
                      onChange={handleUserDataChange}
                      placeholder="Enter your first name"
                      className={`w-full px-4 py-3 rounded-lg ${
                        errors.firstName ? "border-red-500" : ""
                      }`}
                      style={{
                        background: "rgba(30, 30, 58, 0.5)",
                        border: errors.firstName
                          ? "1px solid #ff2a6d"
                          : "1px solid rgba(0, 243, 255, 0.1)",
                        color: "white",
                      }}
                    />
                    {errors.firstName && (
                      <p
                        className="text-sm mt-1"
                        style={{ color: "#ff2a6d" }}
                      >
                        {errors.firstName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "#b0b0ff" }}
                    >
                      Last Name <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      name="lastName"
                      value={userData.lastName}
                      onChange={handleUserDataChange}
                      placeholder="Enter your last name"
                      className={`w-full px-4 py-3 rounded-lg ${
                        errors.lastName ? "border-red-500" : ""
                      }`}
                      style={{
                        background: "rgba(30, 30, 58, 0.5)",
                        border: errors.lastName
                          ? "1px solid #ff2a6d"
                          : "1px solid rgba(0, 243, 255, 0.1)",
                        color: "white",
                      }}
                    />
                    {errors.lastName && (
                      <p
                        className="text-sm mt-1"
                        style={{ color: "#ff2a6d" }}
                      >
                        {errors.lastName}
                      </p>
                    )}
                  </div>
                </div>

                {/* Email / Phone */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "#b0b0ff" }}
                    >
                      Email Address <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="email"
                      name="email"
                      value={userData.email}
                      onChange={handleUserDataChange}
                      placeholder="your.email@company.com"
                      className={`w-full px-4 py-3 rounded-lg ${
                        errors.email ? "border-red-500" : ""
                      }`}
                      style={{
                        background: "rgba(30, 30, 58, 0.5)",
                        border: errors.email
                          ? "1px solid #ff2a6d"
                          : "1px solid rgba(0, 243, 255, 0.1)",
                        color: "white",
                      }}
                    />
                    {errors.email && (
                      <p
                        className="text-sm mt-1"
                        style={{ color: "#ff2a6d" }}
                      >
                        {errors.email}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "#b0b0ff" }}
                    >
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      name="phoneNumber"
                      value={userData.phoneNumber}
                      onChange={handleUserDataChange}
                      placeholder="+1 (123) 456-7890"
                      className={`w-full px-4 py-3 rounded-lg ${
                        errors.phoneNumber ? "border-red-500" : ""
                      }`}
                      style={{
                        background: "rgba(30, 30, 58, 0.5)",
                        border: errors.phoneNumber
                          ? "1px solid #ff2a6d"
                          : "1px solid rgba(0, 243, 255, 0.1)",
                        color: "white",
                      }}
                    />
                    {errors.phoneNumber && (
                      <p
                        className="text-sm mt-1"
                        style={{ color: "#ff2a6d" }}
                      >
                        {errors.phoneNumber}
                      </p>
                    )}
                  </div>
                </div>

                {/* Date of Birth */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "#b0b0ff" }}
                    >
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      name="dateOfBirth"
                      value={userData.dateOfBirth}
                      onChange={handleUserDataChange}
                      className={`w-full px-4 py-3 rounded-lg ${
                        errors.dateOfBirth ? "border-red-500" : ""
                      }`}
                      style={{
                        background: "rgba(30, 30, 58, 0.5)",
                        border: errors.dateOfBirth
                          ? "1px solid #ff2a6d"
                          : "1px solid rgba(0, 243, 255, 0.1)",
                        color: "white",
                      }}
                    />
                    {errors.dateOfBirth && (
                      <p
                        className="text-sm mt-1"
                        style={{ color: "#ff2a6d" }}
                      >
                        {errors.dateOfBirth}
                      </p>
                    )}
                  </div>
                </div>

                {/* Department / Position */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "#b0b0ff" }}
                    >
                      Department
                    </label>
                  <input
  type="text"
  name="department"
  value={userData.department}
  disabled={userData.role !== 'admin'}
  className="w-full px-4 py-3 rounded-lg opacity-70 cursor-not-allowed"
  style={{
    background: "rgba(30, 30, 58, 0.5)",
    border: "1px solid rgba(0, 243, 255, 0.1)",
    color: "white",
  }}
/>

                  </div>

                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "#b0b0ff" }}
                    >
                      Position
                    </label>
                    <input
  type="text"
  name="position"
  value={userData.position}
  disabled={userData.role !== 'admin'}
  className="w-full px-4 py-3 rounded-lg opacity-70 cursor-not-allowed"
  style={{
    background: "rgba(30, 30, 58, 0.5)",
    border: "1px solid rgba(0, 243, 255, 0.1)",
    color: "white",
  }}
/>

                  </div>
                </div>

                {/* Address Line */}
                <div>
                  <label
                    className="block text-sm font-medium mb-2"
                    style={{ color: "#b0b0ff" }}
                  >
                    Address
                  </label>
                  <input
                    type="text"
                    name="address"
                    value={userData.address}
                    onChange={handleUserDataChange}
                    placeholder="Enter your street address"
                    className="w-full px-4 py-3 rounded-lg"
                    style={{
                      background: "rgba(30, 30, 58, 0.5)",
                      border: "1px solid rgba(0, 243, 255, 0.1)",
                      color: "white",
                    }}
                  />
                </div>

                {/* City / Country */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "#b0b0ff" }}
                    >
                      City
                    </label>
                    <input
                      type="text"
                      name="city"
                      value={userData.city}
                      onChange={handleUserDataChange}
                      placeholder="Enter your city"
                      className="w-full px-4 py-3 rounded-lg"
                      style={{
                        background: "rgba(30, 30, 58, 0.5)",
                        border: "1px solid rgba(0, 243, 255, 0.1)",
                        color: "white",
                      }}
                    />
                  </div>

                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "#b0b0ff" }}
                    >
                      Country
                    </label>
                    <input
                      type="text"
                      name="country"
                      value={userData.country}
                      onChange={handleUserDataChange}
                      placeholder="Enter your country"
                      className="w-full px-4 py-3 rounded-lg"
                      style={{
                        background: "rgba(30, 30, 58, 0.5)",
                        border: "1px solid rgba(0, 243, 255, 0.1)",
                        color: "white",
                      }}
                    />
                  </div>
                </div>

                {/* Bio */}
                <div>
                  <label
                    className="block text-sm font-medium mb-2"
                    style={{ color: "#b0b0ff" }}
                  >
                    Bio / About Me
                  </label>
                  <textarea
                    name="bio"
                    value={userData.bio}
                    onChange={handleUserDataChange}
                    placeholder="Tell us about yourself..."
                    rows={4}
                    className="w-full px-4 py-3 rounded-lg resize-none"
                    style={{
                      background: "rgba(30, 30, 58, 0.5)",
                      border: "1px solid rgba(0, 243, 255, 0.1)",
                      color: "white",
                    }}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    {userData.bio.length}/1000 characters
                  </p>
                </div>

                {/* Buttons */}
                <div className="flex gap-4 pt-4">
                  <button
                    onClick={resetToOriginal}
                    className="px-6 py-3 rounded-lg border font-medium hover:bg-gray-800/50 transition-colors"
                    style={{
                      borderColor: "rgba(0, 243, 255, 0.1)",
                      color: "#b0b0ff",
                      background: "rgba(30, 30, 58, 0.3)",
                    }}
                  >
                    Reset Changes
                  </button>

                  <button
                    onClick={handleSaveProfile}
                    disabled={isSaving}
                    className="flex-1 px-6 py-3 rounded-lg font-medium hover:opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{
                      background:
                        "linear-gradient(to right, #00f3ff, #9d4edd)",
                      color: "white",
                    }}
                  >
                    {isSaving ? (
                      <div className="flex items-center justify-center">
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span className="ml-2">Saving...</span>
                      </div>
                    ) : (
                      <span>Save Personal Information</span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Change Password Form */}
            <div
              className="rounded-2xl p-6"
              style={{
                background: "#1e1e3a",
                border: "1px solid rgba(0, 243, 255, 0.1)",
              }}
            >
              <div className="flex items-center gap-3 mb-6">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-xl"
                  style={{
                    background: "rgba(157, 78, 221, 0.1)",
                    color: "#9d4edd",
                  }}
                >
                  🔒
                </div>
                <h3 className="text-xl font-bold text-white">
                  Change Password
                </h3>
              </div>

              <div className="space-y-6">
                {/* Current Password */}
                <div>
                  <label
                    className="block text-sm font-medium mb-2"
                    style={{ color: "#b0b0ff" }}
                  >
                    Current Password <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="password"
                    name="currentPassword"
                    value={passwordForm.currentPassword}
                    onChange={handlePasswordChange}
                    placeholder="Enter your current password"
                     autoComplete="new-password"
  readOnly
  onFocus={(e) => e.target.removeAttribute('readOnly')}
                    className={`w-full px-4 py-3 rounded-lg ${
                      errors.currentPassword ? "border-red-500" : ""
                    }`}
                    style={{
                      background: "rgba(30, 30, 58, 0.5)",
                      border: errors.currentPassword
                        ? "1px solid #ff2a6d"
                        : "1px solid rgba(0, 243, 255, 0.1)",
                      color: "white",
                    }}
                  />
                  {errors.currentPassword && (
                    <p
                      className="text-sm mt-1"
                      style={{ color: "#ff2a6d" }}
                    >
                      {errors.currentPassword}
                    </p>
                  )}
                </div>

                {/* New / Confirm Password */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "#b0b0ff" }}
                    >
                      New Password <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="password"
                      name="newPassword"
                      value={passwordForm.newPassword}
                      onChange={handlePasswordChange}
                      placeholder="Enter new password"
                      className={`w-full px-4 py-3 rounded-lg ${
                        errors.newPassword ? "border-red-500" : ""
                      }`}
                      style={{
                        background: "rgba(30, 30, 58, 0.5)",
                        border: errors.newPassword
                          ? "1px solid #ff2a6d"
                          : "1px solid rgba(0, 243, 255, 0.1)",
                        color: "white",
                      }}
                    />
                    {errors.newPassword && (
                      <p
                        className="text-sm mt-1"
                        style={{ color: "#ff2a6d" }}
                      >
                        {errors.newPassword}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "#b0b0ff" }}
                    >
                      Confirm New Password <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="password"
                      name="confirmPassword"
                      value={passwordForm.confirmPassword}
                      onChange={handlePasswordChange}
                      placeholder="Confirm new password"
                      className={`w-full px-4 py-3 rounded-lg ${
                        errors.confirmPassword ? "border-red-500" : ""
                      }`}
                      style={{
                        background: "rgba(30, 30, 58, 0.5)",
                        border: errors.confirmPassword
                          ? "1px solid #ff2a6d"
                          : "1px solid rgba(0, 243, 255, 0.1)",
                        color: "white",
                      }}
                    />
                    {errors.confirmPassword && (
                      <p
                        className="text-sm mt-1"
                        style={{ color: "#ff2a6d" }}
                      >
                        {errors.confirmPassword}
                      </p>
                    )}
                  </div>
                </div>

                {/* Password Requirements */}
                <div
                  className="p-4 rounded-lg"
                  style={{
                    background: "rgba(21, 21, 43, 0.5)",
                    border: "1px solid rgba(0, 243, 255, 0.1)",
                  }}
                >
                  <p className="text-sm font-medium text-white mb-2">
                    Password Requirements:
                  </p>
                  <ul
                    className="text-sm space-y-1"
                    style={{ color: "#6c6c9c" }}
                  >
                    <li className={passwordForm.newPassword && passwordForm.newPassword.length >= 8 ? "text-green-400" : ""}>
                      • Minimum 8 characters
                    </li>
                    <li className={passwordForm.newPassword && /[A-Z]/.test(passwordForm.newPassword) ? "text-green-400" : ""}>
                      • Include uppercase letters
                    </li>
                    <li className={passwordForm.newPassword && /[a-z]/.test(passwordForm.newPassword) ? "text-green-400" : ""}>
                      • Include lowercase letters
                    </li>
                    <li className={passwordForm.newPassword && /\d/.test(passwordForm.newPassword) ? "text-green-400" : ""}>
                      • Include at least one number
                    </li>
                  </ul>
                  
                  {/* Real-time validation errors */}
                  {passwordRequirements.length > 0 && (
                    <div className="mt-3 p-3 bg-red-900/20 border border-red-500/30 rounded-lg">
                      <p className="text-sm font-medium text-red-300 mb-1">Missing requirements:</p>
                      <ul className="text-sm text-red-400 space-y-1">
                        {passwordRequirements.map((req, index) => (
                          <li key={index}>• {req}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleChangePassword}
                  disabled={isSaving || passwordRequirements.length > 0}
                  className="w-full py-3 rounded-lg font-medium hover:opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{
                    background:
                      "linear-gradient(to right, #ff2a6d, #cc2257)",
                    color: "white",
                  }}
                >
                  {isSaving ? "Updating Password..." : "Update Password"}
                </button>
              </div>
            </div>
          </div>

          {/* Sidebar - Settings & Preferences */}
          <div className="space-y-6">
            {/* Account Settings */}
            <div
              className="rounded-2xl p-6"
              style={{
                background: "#1e1e3a",
                border: "1px solid rgba(0, 243, 255, 0.1)",
              }}
            >
              <h3 className="text-lg font-bold text-white mb-6">
                ⚙️ Account Settings
              </h3>

              <div className="space-y-4">
                {[
                  {
                    label: "Email Notifications",
                    description: "Receive email updates",
                    key: "emailNotifications",
                  },
                  {
                    label: "Push Notifications",
                    description: "Browser notifications",
                    key: "pushNotifications",
                  },
                ].map((setting) => (
                  <div
                    key={setting.key}
                    className="flex items-center justify-between"
                  >
                    <div>
                      <p className="font-medium text-white">
                        {setting.label}
                      </p>
                      <p
                        className="text-sm"
                        style={{ color: "#6c6c9c" }}
                      >
                        {setting.description}
                      </p>
                    </div>
                    <button
                      onClick={() => handleSettingToggle(setting.key)}
                      className={`w-12 h-6 rounded-full transition-all ${
                        settings[setting.key]
                          ? "bg-green-500"
                          : "bg-gray-700"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transform transition-transform ${
                          settings[setting.key]
                            ? "translate-x-7"
                            : "translate-x-1"
                        } mt-0.5`}
                      />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Security Status */}
            <div
              className="rounded-2xl p-6"
              style={{
                background: "#1e1e3a",
                border: "1px solid rgba(0, 243, 255, 0.1)",
              }}
            >
              <h3 className="text-lg font-bold text-white mb-6">
                🛡️ Security Status
              </h3>

              <div className="space-y-4">
                {[
                  {
                    label: "Password Strength",
                    value: passwordForm.newPassword ? 
                      (passwordRequirements.length === 0 ? "Strong" : "Weak") : 
                      "Not Set",
                    color: passwordForm.newPassword ? 
                      (passwordRequirements.length === 0 ? "#00ff9d" : "#ff2a6d") : 
                      "#6c6c9c",
                    icon: passwordForm.newPassword ? 
                      (passwordRequirements.length === 0 ? "✅" : "⚠️") : 
                      "🔒",
                  },
                  {
                    label: "Two-Factor Auth",
                    value: settings.twoFactorAuth ? "Enabled" : "Disabled",
                    color: settings.twoFactorAuth ? "#00ff9d" : "#ff2a6d",
                    icon: settings.twoFactorAuth ? "✅" : "❌",
                  },
                ].map((status, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center"
                        style={{
                          background: "rgba(0, 243, 255, 0.1)",
                          color: "#00f3ff",
                        }}
                      >
                        {status.icon}
                      </div>
                      <div>
                        <p className="font-medium text-white">
                          {status.label}
                        </p>
                        <p
                          className="text-sm"
                          style={{ color: status.color }}
                        >
                          {status.value}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* System Info */}
            <div
              className="rounded-2xl p-6"
              style={{
                background: "#1e1e3a",
                border: "1px solid rgba(0, 243, 255, 0.1)",
              }}
            >
              <h3 className="text-lg font-bold text-white mb-4">
                💻 System Information
              </h3>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span style={{ color: "#6c6c9c" }}>Account Created</span>
                  <span className="text-white">
                    {new Date(userData.dateJoined).toLocaleDateString(
                      "en-US",
                      {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      }
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span style={{ color: "#6c6c9c" }}>
                    Profile Last Updated
                  </span>
                  <span className="text-white">Just now</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span style={{ color: "#6c6c9c" }}>User ID</span>
                  <span className="text-white text-xs">{userData.userId.slice(0, 8)}...</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span style={{ color: "#6c6c9c" }}>Role</span>
                  <span className="text-white capitalize">{userData.role}</span>
                </div>
                {userData.dateOfBirth && (
                  <div className="flex justify-between text-sm">
                    <span style={{ color: "#6c6c9c" }}>Date of Birth</span>
                    <span className="text-white">
                      {new Date(userData.dateOfBirth).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                )}
              </div>
            </div>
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
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                <p className="text-sm" style={{ color: "#6c6c9c" }}>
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

export default ProfileSettings;