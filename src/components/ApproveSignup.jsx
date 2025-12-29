// src/components/ApproveSignup.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar'; 
import { databases, Query, ID } from '../lib/appwrite';
import { useCurrentUser } from '../hooks/useCurrentUser';

// ENV
const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const USERS_COL = import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID;
const SIGNUP_REQUESTS_COL = import.meta.env.VITE_APPWRITE_SIGNUP_REQUESTS_COLLECTION_ID || 'signup_requests';
const ACTIVITIES_COL = import.meta.env.VITE_APPWRITE_ACTIVITIES_COLLECTION_ID;

// Helper function to create user via API
const createUserViaAPI = async (email, password, name) => {
  try {
    console.log('Creating user via API...');
    
    const endpoint = import.meta.env.VITE_APPWRITE_ENDPOINT || 'https://cloud.appwrite.io/v1';
    const url = `${endpoint}/users`;
    
    console.log('Full URL:', url);
    
    const response = await fetch(
      url,
      {
        method: 'POST',
        mode: 'cors',
        headers: {
          'Content-Type': 'application/json',
          'X-Appwrite-Project': import.meta.env.VITE_APPWRITE_PROJECT_ID,
          'X-Appwrite-Key': import.meta.env.VITE_APPWRITE_API_KEY,
        },
        body: JSON.stringify({
          userId: ID.unique(),
          email: email.toLowerCase(),
          password: password,
          name: name,
        }),
      }
    );

    console.log('Response status:', response.status);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('API Error response:', errorText);
      let errorData;
      try {
        errorData = JSON.parse(errorText);
      } catch {
        errorData = { message: errorText };
      }
      throw new Error(errorData.message || `HTTP ${response.status}: Failed to create user`);
    }

    const result = await response.json();
    console.log('✅ User created successfully:', result);
    return result;
    
  } catch (error) {
    console.error('❌ API create user error:', error);
    throw error;
  }
};

const ApproveSignup = () => {
  const navigate = useNavigate();
  const { profile } = useCurrentUser();

  /* ================= SIDEBAR ================= */
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const toggleSidebar = () => setIsSidebarOpen(p => !p);
  const closeSidebar = () => setIsSidebarOpen(false);
  const handleNavigation = (path) => {
    navigate(path);
    closeSidebar();
  };

  /* ================= STATE ================= */
  const [signupRequests, setSignupRequests] = useState([]);
  const [allProcessedRequests, setAllProcessedRequests] = useState([]);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  /* ================= MODAL STATES ================= */
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [modalMessage, setModalMessage] = useState('');
  const [modalType, setModalType] = useState(''); // 'success' or 'error'

  /* ================= HELPERS ================= */
  const formatDate = (date) =>
    date ? new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-';

  const formatDateTime = (date) =>
    date ? new Date(date).toLocaleString('en-US', { 
      month: 'short', 
      day: 'numeric', 
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }) : '-';

  const getStatusColor = (status) => {
    const statusLower = status?.toLowerCase();
    switch (statusLower) {
      case 'approved': return 'bg-green-900/30 text-green-400';
      case 'rejected': return 'bg-red-900/30 text-red-400';
      default: return 'bg-yellow-900/30 text-yellow-400';
    }
  };

  const getStatusText = (s) => {
    if (!s) return 'Pending';
    return s.charAt(0).toUpperCase() + s.slice(1);
  };

  /* ================= MODAL FUNCTIONS ================= */
  const showModal = (type, message) => {
    setModalType(type);
    setModalMessage(message);
    if (type === 'success') {
      setShowSuccessModal(true);
    } else {
      setShowErrorModal(true);
    }
  };

  const closeModal = () => {
    setShowSuccessModal(false);
    setShowErrorModal(false);
    setModalMessage('');
    setModalType('');
  };

  /* ================= LOAD DATA ================= */
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        
        // Load existing users for comparison
        const usersRes = await databases.listDocuments(DB_ID, USERS_COL);
        const usersMap = {};
        usersRes.documents.forEach(u => usersMap[u.email] = u);

        // Load ALL signup requests
        const allSignupRes = await databases.listDocuments(DB_ID, SIGNUP_REQUESTS_COL);
        
        // Separate pending and processed requests
        const pendingRequests = [];
        const processedRequests = [];

        allSignupRes.documents.forEach(doc => {
          const existingUser = usersMap[doc.email];
          const requestData = {
            id: doc.$id,
            name: doc.name,
            email: doc.email,
            position: doc.position,
            department: doc.department,
            requestedDate: doc.requestedAt,
            status: doc.status || 'pending',
            approvedBy: doc.approvedBy || '',
            approvedAt: doc.approvedAt || '',
            existingUserId: existingUser?.$id || null,
            existingUserStatus: existingUser?.status || 'none',
            daysSinceRequest: doc.requestedAt ? 
              Math.ceil((new Date() - new Date(doc.requestedAt)) / (1000 * 60 * 60 * 24)) : 0
          };

          if (doc.status === 'pending') {
            pendingRequests.push(requestData);
          } else {
            processedRequests.push(requestData);
          }
        });

        // Sort processed requests by approvedAt date (newest first)
        const sortedProcessed = processedRequests.sort((a, b) => 
          new Date(b.approvedAt) - new Date(a.approvedAt)
        );

        // Sort pending requests by date (oldest first)
        const sortedPending = pendingRequests.sort((a, b) => 
          new Date(a.requestedDate) - new Date(b.requestedDate)
        );

        setSignupRequests(sortedPending);
        setAllProcessedRequests(sortedProcessed);
      } catch (err) {
        console.error('Error loading data:', err);
        showModal('error', 'Failed to load signup requests: ' + err.message);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  /* ================= ACTIONS ================= */
  const handleSelectRequest = (request) => {
    setSelectedRequest(request);
  };

  const updateStatus = async (status) => {
    if (!selectedRequest) {
      showModal('error', 'Please select a request first');
      return;
    }

    setProcessing(true);

    try {
      // =====================
      // 1️⃣ UPDATE SIGNUP REQUEST (ADMIN LOGGED IN)
      // =====================
      await databases.updateDocument(
        DB_ID,
        SIGNUP_REQUESTS_COL,
        selectedRequest.id,
        {
          status: status,
          approvedBy: profile.$id,
          approvedAt: new Date().toISOString(),
        }
      );

      // =====================
      // 2️⃣ LOG ACTIVITY (ADMIN LOGGED IN)
      // =====================
      await databases.createDocument(
        DB_ID,
        ACTIVITIES_COL,
        ID.unique(),
        {
          userId: profile.$id,
          userName: profile.fullName,
          action: 'Signup ' + status + ' – ' + selectedRequest.name,
          timestamp: new Date().toISOString(),
        }
      );

      // =====================
      // 3️⃣ IF APPROVED → CREATE AUTH USER VIA API
      // =====================
      if (status === 'approved') {
        const requestDoc = await databases.getDocument(
          DB_ID,
          SIGNUP_REQUESTS_COL,
          selectedRequest.id
        );

        const userPassword = requestDoc.password;

        try {
          // 🔐 CREATE AUTH USER VIA API (NO LOGOUT NEEDED)
          await createUserViaAPI(
            selectedRequest.email.toLowerCase(),
            userPassword,
            selectedRequest.name
          );

          // Update user status in users collection if needed
          if (selectedRequest.existingUserId) {
            try {
              await databases.updateDocument(
                DB_ID,
                USERS_COL,
                selectedRequest.existingUserId,
                {
                  status: 'active',
                }
              );
            } catch (updateError) {
              console.warn('Could not update user status:', updateError.message);
            }
          }

        } catch (apiError) {
          console.error('API Error:', apiError);
          // Revert the status update if API fails
          await databases.updateDocument(
            DB_ID,
            SIGNUP_REQUESTS_COL,
            selectedRequest.id,
            {
              status: 'pending',
              approvedBy: null,
              approvedAt: null,
            }
          );
          throw new Error('Failed to create user account: ' + apiError.message);
        }
      }

      // =====================
      // 4️⃣ UPDATE UI IMMEDIATELY
      // =====================
      const updatedRequest = {
        ...selectedRequest,
        status: status,
        approvedBy: profile.$id,
        approvedAt: new Date().toISOString(),
      };

      // Remove from pending requests
      setSignupRequests(prev => prev.filter(r => r.id !== selectedRequest.id));
      
      // Add to processed requests
      const newProcessedList = [updatedRequest, ...allProcessedRequests];
      setAllProcessedRequests(newProcessedList);

      // Clear selection
      setSelectedRequest(null);
      
      // =====================
      // 5️⃣ SHOW MODAL (NON-BLOCKING)
      // =====================
      if (status === 'approved') {
        showModal(
          'success', 
          `Account created successfully for ${selectedRequest.name}!\n\nEmail: ${selectedRequest.email}\n\nThey can now log in to the system.`
        );
      } else {
        showModal(
          'success',
          `Signup request rejected for ${selectedRequest.name}.`
        );
      }

    } catch (err) {
      console.error('Error updating status:', err);
      showModal('error', `Failed to ${status} request: ${err.message}`);
    } finally {
      setProcessing(false);
    }
  };

  /* ================= STATS ================= */
  const stats = {
    pending: signupRequests.length,
    approved: allProcessedRequests.filter(h => h.status?.toLowerCase() === 'approved').length,
    rejected: allProcessedRequests.filter(h => h.status?.toLowerCase() === 'rejected').length,
    total: signupRequests.length + allProcessedRequests.length
  };

  /* ================= ACTION WRAPPERS ================= */
  const handleApprove = () => updateStatus('approved');
  const handleReject = () => updateStatus('rejected');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white" style={{ background: '#0a0a1a' }}>
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-cyan-500 mx-auto mb-4"></div>
          <p>Loading signup requests...</p>
        </div>
      </div>
    );
  }

  // Get the 3 most recent processed requests for display
  const recentProcessedRequests = allProcessedRequests.slice(0, 3);

  return (
    <div
      className="min-h-screen relative"
      style={{
        background: '#0a0a1a',
        backgroundImage: 'radial-gradient(circle at 10% 20%, rgba(157, 78, 221, 0.1) 0%, transparent 20%), radial-gradient(circle at 90% 80%, rgba(0, 243, 255, 0.1) 0%, transparent 20%)'
      }}
    >
      {/* Success Modal */}
      {showSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-md">
            <div className="bg-gray-900/95 backdrop-blur-xl rounded-2xl border border-gray-700/50 shadow-2xl overflow-hidden">
              <div className={`h-2 ${modalType === 'success' ? 'bg-linear-to-r from-green-500 to-emerald-600' : 'bg-linear-to-r from-cyan-500 to-blue-600'}`}></div>
              
              <div className="p-6">
                <div className="text-center mb-6">
                  <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${
                    modalType === 'success' 
                      ? 'bg-linear-to-r from-green-500 to-emerald-600' 
                      : 'bg-linear-to-r from-cyan-500 to-blue-600'
                  }`}>
                    {modalType === 'success' ? (
                      <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
                      </svg>
                    ) : (
                      <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                      </svg>
                    )}
                  </div>
                  
                  <h3 className="text-2xl font-bold text-white mb-2">
                    {modalType === 'success' ? '✅ Success!' : '📋 Notification'}
                  </h3>
                  
                  <div className="text-gray-300 whitespace-pre-line text-left bg-gray-800/50 p-4 rounded-lg">
                    {modalMessage.split('\n').map((line, index) => (
                      <p key={index} className="mb-2 last:mb-0">{line}</p>
                    ))}
                  </div>
                </div>

                <div className="flex justify-center">
                  <button
                    onClick={closeModal}
                    className={`px-8 py-3 rounded-lg font-medium hover:opacity-90 transition-opacity ${
                      modalType === 'success'
                        ? 'bg-linear-to-r from-green-500 to-emerald-600 text-white'
                        : 'bg-linear-to-r from-cyan-500 to-blue-600 text-white'
                    }`}
                  >
                    Continue
                  </button>
                </div>
              </div>
            </div>
            
            {/* Click outside to close */}
            <div 
              className="absolute inset-0 -z-10"
              onClick={closeModal}
            />
          </div>
        </div>
      )}

      {/* Error Modal */}
      {showErrorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-md">
            <div className="bg-gray-900/95 backdrop-blur-xl rounded-2xl border border-red-500/30 shadow-2xl overflow-hidden">
              <div className="h-2 bg-linear-to-r from-red-500 to-pink-600"></div>
              
              <div className="p-6">
                <div className="text-center mb-6">
                  <div className="w-16 h-16 rounded-full bg-linear-to-r from-red-500 to-pink-600 flex items-center justify-center mx-auto mb-4">
                    <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                    </svg>
                  </div>
                  
                  <h3 className="text-2xl font-bold text-white mb-2">❌ Error</h3>
                  
                  <div className="text-gray-300 whitespace-pre-line text-left bg-gray-800/50 p-4 rounded-lg">
                    {modalMessage.split('\n').map((line, index) => (
                      <p key={index} className="mb-2 last:mb-0">{line}</p>
                    ))}
                  </div>
                </div>

                <div className="flex justify-center">
                  <button
                    onClick={closeModal}
                    className="px-8 py-3 bg-linear-to-r from-red-500 to-pink-600 text-white rounded-lg font-medium hover:opacity-90 transition-opacity"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sidebar Drawer */}
      <div
        className={`fixed top-0 left-0 h-full z-40 transform transition-transform duration-300 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <Sidebar onNavigate={handleNavigation} onClose={closeSidebar} />
      </div>

      {/* Dark overlay behind sidebar */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-30"
          style={{ background: 'rgba(0, 0, 0, 0.5)' }}
          onClick={closeSidebar}
        />
      )}

      {/* Main Content */}
      <div className="relative z-20 p-6">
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
                <p className="text-gray-400 mt-1">Approve Sign-up Requests</p>
              </div>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            {[
              { label: "Pending Review", value: stats.pending, color: "from-yellow-500 to-orange-600" },
              { label: "Approved", value: stats.approved, color: "from-green-500 to-emerald-600" },
              { label: "Rejected", value: stats.rejected, color: "from-red-500 to-pink-600" },
              { label: "Total Requests", value: stats.total, color: "from-cyan-500 to-blue-600" }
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
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Pending Requests List */}
          <div className="lg:col-span-2">
            <div className="rounded-2xl overflow-hidden mb-8"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <div className="px-6 py-4"
                style={{
                  background: 'rgba(21, 21, 43, 0.9)',
                  borderBottom: '1px solid rgba(0, 243, 255, 0.1)'
                }}
              >
                <h3 className="text-lg font-bold text-white">
                  Pending Sign-up Requests ({signupRequests.length})
                </h3>
                <p className="text-sm text-gray-400">Click any request to review details</p>
              </div>

              <div className="overflow-y-auto max-h-[600px]">
                {signupRequests.map((request) => (
                  <div
                    key={request.id}
                    onClick={() => handleSelectRequest(request)}
                    className={`p-6 border-b cursor-pointer transition-all hover:bg-gray-800/30 ${
                      selectedRequest?.id === request.id ? 'bg-gray-800/50 ring-2 ring-cyan-500' : ''
                    }`}
                    style={{
                      borderColor: 'rgba(0, 243, 255, 0.1)'
                    }}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-linear-to-r from-cyan-500 to-purple-600 flex items-center justify-center text-white font-bold">
                          {request.name.charAt(0)}
                        </div>
                        <div>
                          <h4 className="font-bold text-white">{request.name}</h4>
                          <p className="text-sm" style={{ color: '#6c6c9c' }}>
                            {request.email}
                          </p>
                        </div>
                      </div>
                      
                      <div className="text-right">
                        <p className="text-white font-medium">{request.position}</p>
                        <p className="text-sm" style={{ color: '#6c6c9c' }}>
                          {request.department}
                        </p>
                      </div>
                    </div>
                    
                    <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <p className="text-sm text-gray-400">User Status</p>
                        <p className={`font-medium ${
                          request.existingUserId ? 'text-green-400' : 'text-yellow-400'
                        }`}>
                          {request.existingUserId ? 'Exists in DB' : 'New User'}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-400">Days Since Request</p>
                        <p className={`font-medium ${
                          request.daysSinceRequest > 3 ? 'text-red-400' : 'text-yellow-400'
                        }`}>
                          {request.daysSinceRequest} days
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-400">Current Status</p>
                        <p className="text-white font-medium">
                          {request.existingUserStatus === 'active' ? 'Active' : 'No Auth'}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-400">Requested</p>
                        <p className="text-white font-medium">{formatDate(request.requestedDate)}</p>
                      </div>
                    </div>
                    
                    <div className="mt-4">
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(request.status)}`}>
                        {getStatusText(request.status)}
                      </span>
                    </div>
                  </div>
                ))}

                {signupRequests.length === 0 && (
                  <div className="py-12 text-center">
                    <div className="text-4xl mb-4">🎉</div>
                    <p className="text-xl text-white mb-2">No pending requests</p>
                    <p className="text-gray-400">All sign-up requests have been reviewed</p>
                  </div>
                )}
              </div>
            </div>

            {/* Sign-up Requests History */}
            <div className="rounded-2xl p-6"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <h3 className="text-lg font-bold text-white mb-6">Sign-up Requests History</h3>
              <div className="space-y-4">
                {recentProcessedRequests.map((history) => (
                  <div key={history.id} className="p-4 rounded-xl"
                    style={{
                      background: 'rgba(21, 21, 43, 0.5)',
                      border: '1px solid rgba(0, 243, 255, 0.1)'
                    }}
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <p className="font-medium text-white">{history.name}</p>
                        <p className="text-sm" style={{ color: '#6c6c9c' }}>
                          {history.email}
                        </p>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(history.status)}`}>
                        {getStatusText(history.status)}
                      </span>
                    </div>
                    <div className="text-sm text-white mb-2">
                      <p><span style={{ color: '#6c6c9c' }}>Position:</span> {history.position}</p>
                      <p><span style={{ color: '#6c6c9c' }}>Department:</span> {history.department}</p>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span style={{ color: '#6c6c9c' }}>
                       Approved on {formatDate(history.approvedAt || history.requestedDate)}
                      </span>
                      <span className="text-cyan-400">
                        {history.existingUserId ? 'Existing User' : 'New User'}
                      </span>
                    </div>
                  </div>
                ))}

                {recentProcessedRequests.length === 0 && (
                  <div className="text-center py-8">
                    <div className="text-4xl mb-4">📊</div>
                    <p className="text-lg text-white mb-2">No processed requests yet</p>
                    <p className="text-sm" style={{ color: '#6c6c9c' }}>
                      Once you approve or reject requests, they will appear here
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Review Panel */}
          <div>
            <div className="rounded-2xl p-6 mb-8"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl"
                  style={{
                    background: 'rgba(0, 243, 255, 0.1)',
                    color: '#00f3ff'
                  }}
                >
                  📋
                </div>
                <h3 className="text-xl font-bold text-white">Review Panel</h3>
              </div>

              {selectedRequest ? (
                <div>
                  {/* Selected Request Details */}
                  <div className="mb-6">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-16 h-16 rounded-full bg-linear-to-r from-cyan-500 to-purple-600 flex items-center justify-center text-white text-2xl font-bold">
                        {selectedRequest.name.charAt(0)}
                      </div>
                      <div>
                        <h4 className="text-lg font-bold text-white">{selectedRequest.name}</h4>
                        <p className="text-sm" style={{ color: '#6c6c9c' }}>
                          {selectedRequest.email}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-gray-400">Position</p>
                          <p className="text-white font-medium">{selectedRequest.position}</p>
                        </div>
                        <div>
                          <p className="text-sm text-gray-400">Department</p>
                          <p className="text-white font-medium">{selectedRequest.department}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-gray-400">User Status</p>
                          <p className={`font-medium ${
                            selectedRequest.existingUserId ? 'text-green-400' : 'text-yellow-400'
                          }`}>
                            {selectedRequest.existingUserId ? 'Exists in DB' : 'New User'}
                          </p>
                        </div>
                        <div>
                          <p className="text-sm text-gray-400">Requested On</p>
                          <p className="text-white font-medium">{formatDateTime(selectedRequest.requestedDate)}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-gray-400">Current Status</p>
                          <p className="text-white font-medium">
                            {selectedRequest.existingUserStatus === 'active' ? 'Active' : 'No Auth Account'}
                          </p>
                        </div>
                        <div>
                          <p className="text-sm text-gray-400">Days Since Request</p>
                          <p className={`font-medium ${
                            selectedRequest.daysSinceRequest > 3 ? 'text-red-400' : 'text-yellow-400'
                          }`}>
                            {selectedRequest.daysSinceRequest} days
                          </p>
                        </div>
                      </div>

                      <div className="bg-gray-800/30 p-3 rounded-lg">
                        <p className="text-sm text-gray-400 mb-1">Request Summary</p>
                        <p className="text-white text-sm">
                          {selectedRequest.name} is requesting access to the system as {
                            selectedRequest.position
                          } in {selectedRequest.department} department.
                        </p>
                        {selectedRequest.existingUserId ? (
                          <p className="text-green-400 text-sm mt-2">
                            ✓ User already exists in database. This will create their auth account only.
                          </p>
                        ) : (
                          <p className="text-yellow-400 text-sm mt-2">
                            ⚠️ This is a new user. A new database record and auth account will be created.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="space-y-3">
                    <button
                      onClick={handleApprove}
                      disabled={processing}
                      className="w-full py-3 rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                      style={{
                        background: 'linear-gradient(to right, #00ff9d, #00cc7a)',
                        color: 'white'
                      }}
                    >
                      {processing ? (
                        <div className="flex items-center justify-center">
                          <svg className="animate-spin h-5 w-5 mr-2 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Processing...
                        </div>
                      ) : 'Approve & Create Account'}
                    </button>
                    
                    <button
                      onClick={handleReject}
                      disabled={processing}
                      className="w-full py-3 rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                      style={{
                        background: 'linear-gradient(to right, #ff2a6d, #cc2257)',
                        color: 'white'
                      }}
                    >
                      {processing ? (
                        <div className="flex items-center justify-center">
                          <svg className="animate-spin h-5 w-5 mr-2 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Processing...
                        </div>
                      ) : 'Reject Sign-up Request'}
                    </button>
                    
                    <button
                      onClick={() => setSelectedRequest(null)}
                      disabled={processing}
                      className="w-full py-3 rounded-lg border font-medium hover:bg-gray-800/50 transition-colors disabled:opacity-50"
                      style={{
                        borderColor: 'rgba(0, 243, 255, 0.1)',
                        color: '#b0b0ff',
                        background: 'rgba(30, 30, 58, 0.3)'
                      }}
                    >
                      Cancel Review
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8">
                  <div className="text-4xl mb-4">👈</div>
                  <p className="text-lg text-white mb-2">Select a request</p>
                  <p className="text-sm" style={{ color: '#6c6c9c' }}>
                    Click on any pending request from the list to review it
                  </p>
                </div>
              )}
            </div>

            {/* Quick Stats */}
            <div className="rounded-2xl p-6"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <h3 className="text-lg font-bold text-white mb-4">📊 Quick Stats</h3>
              <div className="space-y-4">
                {[
                  { 
                    label: "Avg. Response Time", 
                    value: allProcessedRequests.length > 0 
                      ? Math.round(allProcessedRequests.reduce((acc, req) => {
                          const reqDate = new Date(req.requestedDate);
                          const revDate = new Date(req.approvedAt || req.requestedDate);
                          return acc + Math.ceil((revDate - reqDate) / (1000 * 60 * 60 * 24));
                        }, 0) / allProcessedRequests.length) + " days" 
                      : "0 days", 
                    color: "#00f3ff" 
                  },
                  { 
                    label: "Approval Rate", 
                    value: allProcessedRequests.length > 0 
                      ? Math.round((stats.approved / allProcessedRequests.length) * 100) + "%" 
                      : "0%", 
                    color: "#00ff9d" 
                  },
                  { 
                    label: "Pending > 3 days", 
                    value: signupRequests.filter(r => r.daysSinceRequest > 3).length + " requests", 
                    color: "#ffcc00" 
                  },
                  { 
                    label: "Existing Users", 
                    value: signupRequests.filter(r => r.existingUserId).length + " of " + signupRequests.length, 
                    color: "#9d4edd" 
                  }
                ].map((stat, index) => (
                  <div key={index} className="flex justify-between items-center">
                    <span className="text-sm" style={{ color: '#b0b0ff' }}>{stat.label}</span>
                    <span className="font-bold" style={{ color: stat.color }}>{stat.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="mt-8 pt-6 border-t text-center"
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

export default ApproveSignup;