// src/components/Login.jsx
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { account, databases, Query, ID } from '../lib/appwrite';

const Login = () => {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    email: '',
    password: '',
    role: '',
  });

  const [signupData, setSignupData] = useState({
    name: '',
    email: '',
    position: '',
    department: '',
    password: '',
    confirmPassword: '',
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isSignupLoading, setIsSignupLoading] = useState(false);
  const [error, setError] = useState('');
  const [signupError, setSignupError] = useState('');
  const [signupSuccess, setSignupSuccess] = useState('');
  const [showSignupModal, setShowSignupModal] = useState(false);

  const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
  const USERS_COL = import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID;
  const SIGNUP_REQUESTS_COL = import.meta.env.VITE_APPWRITE_SIGNUP_REQUESTS_COLLECTION_ID || 'signup_requests';
  const ACTIVITIES_COL = import.meta.env.VITE_APPWRITE_ACTIVITIES_COLLECTION_ID || 'activities';

  // Password validation
  const validatePassword = (password) => {
    if (password.length < 8) return 'Password must be at least 8 characters';
    if (!/[A-Z]/.test(password)) return 'Password must contain at least one uppercase letter';
    if (!/[a-z]/.test(password)) return 'Password must contain at least one lowercase letter';
    if (!/\d/.test(password)) return 'Password must contain at least one digit';
    return null;
  };

  // Helper function to log activities with better error handling
  const logActivity = async (userName, action, details) => {
    try {
      console.log('🔵 Attempting to log activity:', { userName, action, details });
      
      const result = await databases.createDocument(
        DB_ID,
        ACTIVITIES_COL,
        ID.unique(),
        {
          userName: userName || 'System',
          action: action,
          details: details,
          timestamp: new Date().toISOString()
        }
      );
      
      console.log('✅ Activity logged successfully:', result);
      return result;
    } catch (err) {
      console.error('❌ Error logging activity:', {
        error: err.message,
        code: err.code,
        type: err.type,
        collection: ACTIVITIES_COL,
        database: DB_ID
      });
      
      // Don't break the user flow if logging fails
      // Just log to console as fallback
      console.warn('⚠️ Activity log fallback (not saved to DB):', {
        userName: userName || 'System',
        action: action,
        details: details,
        timestamp: new Date().toISOString()
      });
      
      // Return null instead of throwing to prevent breaking the signup flow
      return null;
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
    if (error) setError('');
  };

  const handleSignupInputChange = (e) => {
    const { name, value } = e.target;
    setSignupData(prev => ({
      ...prev,
      [name]: value,
    }));
    if (signupError) setSignupError('');
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.email || !formData.password || !formData.role) {
      setError('Please fill in all fields');
      return;
    }
    if (!formData.email.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }

    setIsLoading(true);

    try {
      // Clear existing session
      try {
        await account.deleteSession('current');
      } catch {
        // ignore
      }

      // Create new session
      await account.createEmailPasswordSession(formData.email, formData.password);
      const authUser = await account.get();

      // Load user profile
      const res = await databases.listDocuments(
        DB_ID,
        USERS_COL,
        [Query.equal('email', authUser.email)]
      );

      if (!res || res.documents.length === 0) {
        try {
          await account.deleteSession('current');
        } catch {
          // ignore
        }
        setError('No profile found for this account. Contact admin.');
        return;
      }

      const profile = res.documents[0];
      const selectedRole = formData.role.trim().toLowerCase();
      const profileRole = (profile.role || '').trim().toLowerCase();

      if (selectedRole !== profileRole) {
        try {
          await account.deleteSession('current');
        } catch {
          // ignore
        }
        setError(`Role mismatch. Your account role is "${profile.role}".`);
        return;
      }

      if (profileRole === 'admin') {
        navigate('/dashboard');
      } else {
        navigate('/employee-profile');
      }

    } catch (err) {
      const msg = err?.message || String(err);
      if (msg.toLowerCase().includes('invalid credentials')) {
        setError('Invalid email or password.');
      } else {
        setError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    setSignupError('');
    setSignupSuccess('');

    // Validate all fields
    const { name, email, position, department, password, confirmPassword } = signupData;
    if (!name || !email || !position || !department || !password || !confirmPassword) {
      setSignupError('Please fill in all fields');
      return;
    }

    if (!email.includes('@')) {
      setSignupError('Please enter a valid email address');
      return;
    }

    // Validate password
    const passwordError = validatePassword(password);
    if (passwordError) {
      setSignupError(passwordError);
      return;
    }

    if (password !== confirmPassword) {
      setSignupError('Passwords do not match');
      return;
    }

    setIsSignupLoading(true);

    try {
      // 1. Check if employee exists in users collection
      const userRes = await databases.listDocuments(
        DB_ID,
        USERS_COL,
        [Query.equal('email', email)]
      );
      
      if (userRes.documents.length === 0) {
        setSignupError('No employee record found with this email. Please contact HR to add you to the system first.');
        setIsSignupLoading(false);
        return;
      }

      const existingUser = userRes.documents[0];

      // 2. Validate that details match the existing user record
      const validationErrors = [];
      
      // Check name
      const formName = name.trim().toLowerCase();
      const userName = (existingUser.fullName || '').trim().toLowerCase();
      if (formName !== userName) {
        validationErrors.push('Name does not match our records');
      }
      
      // Check position
      const formPosition = position.trim().toLowerCase();
      const userPosition = (existingUser.position || '').trim().toLowerCase();
      if (formPosition !== userPosition) {
        validationErrors.push('Position does not match our records');
      }
      
      // Check department
      const formDepartment = department.trim().toLowerCase();
      const userDepartment = (existingUser.department || '').trim().toLowerCase();
      if (formDepartment !== userDepartment) {
        validationErrors.push('Department does not match our records');
      }
      
      if (validationErrors.length > 0) {
        setSignupError(`Details do not match our records: ${validationErrors.join(', ')}`);
        setIsSignupLoading(false);
        return;
      }

      // 3. Check for duplicate pending requests
      const pendingRes = await databases.listDocuments(
        DB_ID,
        SIGNUP_REQUESTS_COL,
        [
          Query.equal('email', email),
          Query.equal('status', 'pending')
        ]
      );
      
      if (pendingRes.documents.length > 0) {
        setSignupError('A sign-up request with this email is already pending approval.');
        setIsSignupLoading(false);
        return;
      }

      // 4. Create sign-up request
      await databases.createDocument(
        DB_ID,
        SIGNUP_REQUESTS_COL,
        ID.unique(),
        {
          name,
          email,
          position,
          department,
          password, // Store temporarily for admin to create auth
          status: 'pending',
          requestedAt: new Date().toISOString(),
          existingUserId: existingUser.$id, // Link to existing user document
        }
      );

      // 5. Log activity for admin dashboard - WITH IMPROVED ERROR HANDLING
      console.log('🔵 Attempting to log signup activity...');
      const activityResult = await logActivity(
        name,
        'Sign-up request submitted',
        `${name} (${position}, ${department}) submitted a sign-up request. Email: ${email}`
      );
      
      if (activityResult) {
        console.log('✅ Signup activity logged successfully');
      } else {
        console.warn('⚠️ Signup activity was not logged to DB (but request was submitted)');
      }

      setSignupSuccess('Your access request has been submitted for admin approval. You will receive an email once approved.');
      
      // Reset form
      setTimeout(() => {
        setSignupData({
          name: '',
          email: '',
          position: '',
          department: '',
          password: '',
          confirmPassword: '',
        });
        setShowSignupModal(false);
        setSignupSuccess('');
      }, 3000);

    } catch (err) {
      console.error('Signup error:', err);
      setSignupError(err.message || 'Failed to submit access request');
    } finally {
      setIsSignupLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center relative overflow-hidden"
      style={{
        background: '#0a0a1a',
        backgroundImage: `
          radial-gradient(circle at 10% 20%, rgba(157, 78, 221, 0.1) 0%, transparent 20%),
          radial-gradient(circle at 90% 80%, rgba(0, 243, 255, 0.1) 0%, transparent 20%)
        `,
      }}
    >
      {/* Sign-up Modal - IMPROVED UI WITH SCROLL */}
      {showSignupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-md h-[90vh] max-h-[800px] flex flex-col">
            <div className="bg-gray-900/95 backdrop-blur-xl rounded-2xl border border-gray-700/50 shadow-2xl overflow-hidden flex flex-col h-full">
              <div className="h-2 bg-linear-to-r from-purple-500 to-cyan-400 flex-shrink-0"></div>
              
              {/* Modal Header - Fixed at top */}
              <div className="sticky top-0 z-10 bg-gray-900/95 backdrop-blur-sm border-b border-gray-700/50 px-6 py-4 flex-shrink-0">
                <div className="flex justify-between items-center">
                  <div className="pr-10">
                    <h2 className="text-xl font-bold text-white">Employee Sign Up</h2>
                    <p className="text-gray-400 text-sm mt-1">
                      Fill in your details to request account access
                    </p>
                  </div>
                  {/* Close button - Always accessible at top right */}
                  <button
                    onClick={() => {
                      setShowSignupModal(false);
                      setSignupError('');
                      setSignupSuccess('');
                      setSignupData({
                        name: '',
                        email: '',
                        position: '',
                        department: '',
                        password: '',
                        confirmPassword: '',
                      });
                    }}
                    className="text-gray-400 hover:text-white text-2xl bg-gray-800/50 w-8 h-8 rounded-full flex items-center justify-center hover:bg-gray-700/50 transition-colors ml-2 flex-shrink-0"
                    title="Close"
                    aria-label="Close signup modal"
                  >
                    &times;
                  </button>
                </div>
              </div>

              {/* Messages - Fixed below header */}
              <div className="px-6 pt-4 pb-2 flex-shrink-0">
                {signupError && (
                  <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg mb-2">
                    <p className="text-red-400 text-sm">{signupError}</p>
                  </div>
                )}

                {signupSuccess && (
                  <div className="p-3 bg-green-500/10 border border-green-500/20 rounded-lg">
                    <p className="text-green-400 text-sm">{signupSuccess}</p>
                  </div>
                )}
              </div>

              {/* Form Content - Scrollable area */}
              <div className="flex-1 overflow-y-auto px-6">
                <form onSubmit={handleSignupSubmit} className="space-y-4 pb-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      name="name"
                      value={signupData.name}
                      onChange={handleSignupInputChange}
                      placeholder="Enter your full name as in records"
                      className="w-full px-4 py-2.5 bg-gray-800/50 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-cyan-500 placeholder-gray-500 text-sm"
                      disabled={isSignupLoading}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      name="email"
                      value={signupData.email}
                      onChange={handleSignupInputChange}
                      placeholder="Enter your company email"
                      className="w-full px-4 py-2.5 bg-gray-800/50 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-cyan-500 placeholder-gray-500 text-sm"
                      disabled={isSignupLoading}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1">
                      Position *
                    </label>
                    <input
                      type="text"
                      name="position"
                      value={signupData.position}
                      onChange={handleSignupInputChange}
                      placeholder="Enter your position/title"
                      className="w-full px-4 py-2.5 bg-gray-800/50 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-cyan-500 placeholder-gray-500 text-sm"
                      disabled={isSignupLoading}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1">
                      Department *
                    </label>
                    <input
                      type="text"
                      name="department"
                      value={signupData.department}
                      onChange={handleSignupInputChange}
                      placeholder="Enter your department"
                      className="w-full px-4 py-2.5 bg-gray-800/50 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-cyan-500 placeholder-gray-500 text-sm"
                      disabled={isSignupLoading}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1">
                      Set Password *
                      <span className="text-xs text-gray-400 ml-2">
                        (8+ chars, upper/lowercase, digit)
                      </span>
                    </label>
                    <input
                      type="password"
                      name="password"
                      value={signupData.password}
                      onChange={handleSignupInputChange}
                      placeholder="Create a secure password"
                      className="w-full px-4 py-2.5 bg-gray-800/50 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-cyan-500 placeholder-gray-500 text-sm"
                      disabled={isSignupLoading}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1">
                      Confirm Password *
                    </label>
                    <input
                      type="password"
                      name="confirmPassword"
                      value={signupData.confirmPassword}
                      onChange={handleSignupInputChange}
                      placeholder="Re-enter your password"
                      className="w-full px-4 py-2.5 bg-gray-800/50 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-cyan-500 placeholder-gray-500 text-sm"
                      disabled={isSignupLoading}
                      required
                    />
                  </div>
                </form>
              </div>

              {/* Submit Button - Fixed at bottom */}
              <div className="sticky bottom-0 bg-gray-900/95 backdrop-blur-sm border-t border-gray-700/50 px-6 py-4 flex-shrink-0">
                <button
                  type="submit"
                  onClick={handleSignupSubmit}
                  disabled={isSignupLoading}
                  className="w-full py-3 bg-linear-to-r from-cyan-500 to-purple-600 text-white rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSignupLoading ? (
                    <div className="flex items-center justify-center">
                      <svg className="animate-spin h-5 w-5 mr-2 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Submitting Request...
                    </div>
                  ) : 'Request Access'}
                </button>
              </div>
            </div>
            
            {/* Click outside to close - Only outside the modal */}
            <div 
              className="absolute inset-0 -z-10 cursor-pointer"
              onClick={() => {
                setShowSignupModal(false);
                setSignupError('');
                setSignupSuccess('');
                setSignupData({
                  name: '',
                  email: '',
                  position: '',
                  department: '',
                  password: '',
                  confirmPassword: '',
                });
              }}
            />
          </div>
        </div>
      )}

      {/* Background elements */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-purple-500/10 rounded-full blur-3xl"></div>
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl"></div>
      </div>

      {/* Login Form */}
      <div className="relative z-10 w-full max-w-md px-4">
        <div
          className="bg-gray-900/80 backdrop-blur-xl rounded-2xl border border-gray-700/50 shadow-2xl overflow-hidden"
          style={{
            background: 'rgba(21, 21, 43, 0.9)',
            borderColor: 'rgba(0, 243, 255, 0.1)',
          }}
        >
          <div className="h-2 bg-gradient-to-r from-purple-500 to-cyan-400"></div>

          <div className="p-8">
            <div className="text-center mb-8">
              <h1 className="text-3xl font-bold text-white mb-2">Welcome Back</h1>
              <p className="text-gray-400">Log in to your account to continue</p>
            </div>

            {error && (
              <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-lg">
                <p className="text-red-400 text-sm">{error}</p>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Login As
                </label>
                <select
                  name="role"
                  value={formData.role}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 bg-gray-800/50 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  disabled={isLoading}
                >
                  <option value="">Select Role</option>
                  <option value="Admin">Admin</option>
                  <option value="Employee">Employee</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Email Address
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 bg-gray-800/50 border border-gray-700 rounded-lg text-white"
                  disabled={isLoading}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Password
                </label>
                <input
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 bg-gray-800/50 border border-gray-700 rounded-lg text-white"
                  disabled={isLoading}
                />
              </div>

              <div className="flex gap-4">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex-1 py-3 bg-gradient-to-r from-cyan-500 to-purple-600 text-white rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                  {isLoading ? (
                    <div className="flex items-center justify-center">
                      <svg className="animate-spin h-5 w-5 mr-2 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Logging In...
                    </div>
                  ) : 'Log In'}
                </button>
                
                <button
                  type="button"
                  onClick={() => setShowSignupModal(true)}
                  className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-cyan-500 text-white rounded-lg hover:opacity-90 transition-opacity"
                >
                  Sign Up
                </button>
              </div>
            </form>
          </div>
        </div>

        <div className="mt-6 text-center">
          <p className="text-gray-600 text-sm">
            Bareera Intl. - Codecraft Studios Pakistan (CSP) 2025
          </p>

         <div className="flex items-center justify-center gap-4 mt-2">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                <p className="text-sm" style={{ color: "#6c6c9c" }}>
                  System: <span className="text-green-400">Live</span>
                </p>
              </div>
            </div>  
        </div>
      </div>
    </div>
  );
};

export default Login;