// src/components/ApproveLeave.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import { databases, Query, ID,} from '../lib/appwrite';
import { useCurrentUser } from '../hooks/useCurrentUser';

// ENV
const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const USERS_COL = import.meta.env.VITE_APPWRITE_USERS_COLLECTION_ID;
const LEAVE_COL = import.meta.env.VITE_APPWRITE_LEAVEREQUESTS_COLLECTION_ID;
const ACTIVITIES_COL = import.meta.env.VITE_APPWRITE_ACTIVITIES_COLLECTION_ID;

const ApproveLeave = () => {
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
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [allProcessedRequests, setAllProcessedRequests] = useState([]);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(true);

  /* ================= HELPERS ================= */
  const formatDate = (date) =>
    date ? new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-';

  const calculateDuration = (start, end) =>
    `${Math.ceil((new Date(end) - new Date(start)) / (1000 * 60 * 60 * 24)) + 1} days`;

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

  /* ================= LOAD DATA ================= */
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        
        // Load users
        const usersRes = await databases.listDocuments(DB_ID, USERS_COL);
        const usersMap = {};
        usersRes.documents.forEach(u => usersMap[u.$id] = u);

        // Load ALL leave requests (both pending and processed)
        const allLeaveRes = await databases.listDocuments(DB_ID, LEAVE_COL);
        
        // Separate pending and processed requests
        const pendingRequests = [];
        const processedRequests = [];

        allLeaveRes.documents.forEach(doc => {
          const u = usersMap[doc.userId];
          const requestData = {
            id: doc.$id,
            employeeName: u?.fullName || 'Unknown',
            employeeId: u?.$id || '-',
            department: u?.department || '-',
            leaveType: doc.leaveType,
            startDate: doc.startDate,
            endDate: doc.endDate,
            duration: calculateDuration(doc.startDate, doc.endDate),
            reason: doc.reason,
            submittedDate: doc.appliedAt,
            remainingLeaves: 10,
            previousLeaves: 0,
            status: doc.status || 'pending',
            remarks: doc.remarks || '',
            reviewedBy: doc.reviewedBy || '',
            reviewedAt: doc.reviewedAt || doc.appliedAt,
            dates: `${formatDate(doc.startDate)} - ${formatDate(doc.endDate)}`,
            days: calculateDuration(doc.startDate, doc.endDate)
          };

          if (doc.status === 'Pending') {
            pendingRequests.push(requestData);
          } else {
            processedRequests.push(requestData);
          }
        });

        // Sort processed requests by reviewedAt date (newest first)
        const sortedProcessed = processedRequests.sort((a, b) => 
          new Date(b.reviewedAt) - new Date(a.reviewedAt)
        );

        setLeaveRequests(pendingRequests);
        setAllProcessedRequests(sortedProcessed);
      } catch (err) {
        console.error('Error loading data:', err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  /* ================= ACTIONS ================= */
  const handleSelectRequest = (request) => {
    setSelectedRequest(request);
    setRemarks('');
  };

  const updateStatus = async (status) => {
    if (!selectedRequest || !remarks.trim()) {
      alert('Remarks are required');
      return;
    }

    try {
      // Update leave request status
      await databases.updateDocument(
        DB_ID,
        LEAVE_COL,
        selectedRequest.id,
        {
          status,
          reviewedBy: profile.fullName,
          reviewedAt: new Date().toISOString(),
          remarks
        }
      );

      // Log activity
      await databases.createDocument(
        DB_ID,
        ACTIVITIES_COL,
        ID.unique(),
        {
          userId: profile.$id,
          userName: profile.fullName,
          action: `Leave ${getStatusText(status)} – ${selectedRequest.employeeName} (by ${profile.fullName})`,
          details: selectedRequest.leaveType,
          timestamp: new Date().toISOString()
        }
      );

      // Create the updated request object
      const updatedRequest = {
        ...selectedRequest,
        status,
        reviewedBy: profile.fullName,
        reviewedAt: new Date().toISOString(),
        remarks,
        dates: `${formatDate(selectedRequest.startDate)} - ${formatDate(selectedRequest.endDate)}`,
        days: selectedRequest.duration
      };

      // Remove from pending requests and add to processed
      setLeaveRequests(prev => prev.filter(r => r.id !== selectedRequest.id));
      
      // Update processed requests list with the new one at the beginning
      const newProcessedList = [updatedRequest, ...allProcessedRequests];
      setAllProcessedRequests(newProcessedList);

      setSelectedRequest(null);
      setRemarks('');
    } catch (err) {
      console.error('Error updating status:', err);
      alert('Failed to update leave status');
    }
  };

  /* ================= STATS ================= */
  const stats = {
    pending: leaveRequests.length,
    approved: allProcessedRequests.filter(h => h.status?.toLowerCase() === 'approved').length,
    rejected: allProcessedRequests.filter(h => h.status?.toLowerCase() === 'rejected').length,
    total: leaveRequests.length + allProcessedRequests.length
  };

  /* ================= HELPERS ================= */
  const calculateDaysRemaining = (startDate) => {
    const start = new Date(startDate);
    const today = new Date();
    start.setHours(0,0,0,0);
    today.setHours(0,0,0,0);
    const diff = Math.ceil((start - today) / (1000 * 60 * 60 * 24));
    return diff > 0 ? diff : 0;
  };

  /* ================= ACTION WRAPPERS ================= */
  const handleApprove = () => updateStatus('approved');
  const handleReject = () => updateStatus('rejected');

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-white">Loading...</div>;
  }

  // Get the 3 most recent processed requests for display
  const recentProcessedRequests = allProcessedRequests.slice(0, 3);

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
                <p className="text-gray-400 mt-1">Approve Leave Requests</p>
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
                  Pending Leave Requests ({leaveRequests.length})
                </h3>
                <p className="text-sm text-gray-400">Click any request to review details</p>
              </div>

              <div className="overflow-y-auto max-h-[600px]">
                {leaveRequests.map((request) => (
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
                          {request.employeeName.charAt(0)}
                        </div>
                        <div>
                          <h4 className="font-bold text-white">{request.employeeName}</h4>
                          <p className="text-sm" style={{ color: '#6c6c9c' }}>
                            {request.employeeId} • {request.department}
                          </p>
                        </div>
                      </div>
                      
                      <div className="text-right">
                        <p className="text-white font-medium">{request.leaveType}</p>
                        <p className="text-sm" style={{ color: '#6c6c9c' }}>
                          {formatDate(request.startDate)} - {formatDate(request.endDate)}
                        </p>
                      </div>
                    </div>
                    
                    <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <p className="text-sm text-gray-400">Duration</p>
                        <p className="text-white font-medium">{request.duration}</p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-400">Days Left</p>
                        <p className={`font-medium ${
                          calculateDaysRemaining(request.startDate) < 3 ? 'text-red-400' : 'text-yellow-400'
                        }`}>
                          {calculateDaysRemaining(request.startDate)} days
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-400">Remaining Leaves</p>
                        <p className="text-white font-medium">{request.remainingLeaves}</p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-400">Submitted</p>
                        <p className="text-white font-medium">{formatDate(request.submittedDate)}</p>
                      </div>
                    </div>
                    
                    <p className="mt-4 text-sm text-gray-400 line-clamp-2">
                      <span className="font-medium text-white">Reason:</span> {request.reason}
                    </p>
                  </div>
                ))}

                {leaveRequests.length === 0 && (
                  <div className="py-12 text-center">
                    <div className="text-4xl mb-4">🎉</div>
                    <p className="text-xl text-white mb-2">No pending requests</p>
                    <p className="text-gray-400">All leave requests have been reviewed</p>
                  </div>
                )}
              </div>
            </div>

            {/* Leave Requests History */}
            <div className="rounded-2xl p-6"
              style={{
                background: '#1e1e3a',
                border: '1px solid rgba(0, 243, 255, 0.1)'
              }}
            >
              <h3 className="text-lg font-bold text-white mb-6">Leave Requests History</h3>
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
                        <p className="font-medium text-white">{history.employeeName}</p>
                        <p className="text-sm" style={{ color: '#6c6c9c' }}>
                          {history.leaveType} • {history.dates}
                        </p>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(history.status)}`}>
                        {getStatusText(history.status)}
                      </span>
                    </div>
                    <p className="text-sm text-white mb-2">{history.reason}</p>
                    <div className="flex justify-between text-sm">
                      <span style={{ color: '#6c6c9c' }}>
                        By {history.reviewedBy || 'System'} on {formatDate(history.reviewedAt || history.submittedDate)}
                      </span>
                      <span className="text-cyan-400">{history.days}</span>
                    </div>
                    {history.remarks && (
                      <div className="mt-3 p-3 rounded-lg"
                        style={{
                          background: 'rgba(0, 243, 255, 0.05)',
                          border: '1px solid rgba(0, 243, 255, 0.1)'
                        }}
                      >
                        <p className="text-sm font-medium text-white mb-1">Remarks:</p>
                        <p className="text-sm" style={{ color: '#6c6c9c' }}>{history.remarks}</p>
                      </div>
                    )}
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
                        {selectedRequest.employeeName.charAt(0)}
                      </div>
                      <div>
                        <h4 className="text-lg font-bold text-white">{selectedRequest.employeeName}</h4>
                        <p className="text-sm" style={{ color: '#6c6c9c' }}>
                          {selectedRequest.employeeId} • {selectedRequest.department}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-gray-400">Leave Type</p>
                          <p className="text-white font-medium">{selectedRequest.leaveType}</p>
                        </div>
                        <div>
                          <p className="text-sm text-gray-400">Duration</p>
                          <p className="text-white font-medium">{selectedRequest.duration}</p>
                        </div>
                      </div>

                      <div>
                        <p className="text-sm text-gray-400">Dates</p>
                        <p className="text-white font-medium">
                          {formatDate(selectedRequest.startDate)} - {formatDate(selectedRequest.endDate)}
                        </p>
                      </div>

                      <div>
                        <p className="text-sm text-gray-400">Reason</p>
                        <p className="text-white">{selectedRequest.reason}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-gray-400">Remaining Leaves</p>
                          <p className="text-white font-medium">{selectedRequest.remainingLeaves}</p>
                        </div>
                        <div>
                          <p className="text-sm text-gray-400">Previous Leaves</p>
                          <p className="text-white font-medium">{selectedRequest.previousLeaves}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Remarks Input */}
                  <div className="mb-6">
                    <label className="block text-sm font-medium mb-2"
                      style={{ color: '#b0b0ff' }}
                    >
                      Your Remarks <span className="text-red-400">*</span>
                    </label>
                    <textarea
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Enter your remarks or comments..."
                      rows="4"
                      className="w-full px-4 py-3 rounded-lg resize-none"
                      style={{
                        background: 'rgba(30, 30, 58, 0.5)',
                        border: '1px solid rgba(0, 243, 255, 0.1)',
                        color: 'white'
                      }}
                    />
                    <p className="text-sm mt-2" style={{ color: '#6c6c9c' }}>
                      Required for approval or rejection
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="space-y-3">
                    <button
                      onClick={handleApprove}
                      disabled={!remarks.trim()}
                      className="w-full py-3 rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                      style={{
                        background: 'linear-gradient(to right, #00ff9d, #00cc7a)',
                        color: 'white'
                      }}
                    >
                      Approve Leave Request
                    </button>
                    
                    <button
                      onClick={handleReject}
                      disabled={!remarks.trim()}
                      className="w-full py-3 rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                      style={{
                        background: 'linear-gradient(to right, #ff2a6d, #cc2257)',
                        color: 'white'
                      }}
                    >
                      Reject Leave Request
                    </button>
                    
                    <button
                      onClick={() => setSelectedRequest(null)}
                      className="w-full py-3 rounded-lg border font-medium hover:bg-gray-800/50 transition-colors"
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
                  { label: "Avg. Response Time", value: "1 day", color: "#00f3ff" },
                  { label: "Approval Rate", value: `${allProcessedRequests.length > 0 ? Math.round((stats.approved / allProcessedRequests.length) * 100) : 0}%`, color: "#00ff9d" },
                  { label: "Pending > 3 days", value: `${leaveRequests.filter(r => calculateDaysRemaining(r.startDate) > 3).length} requests`, color: "#ffcc00" },
                  { label: "Team Coverage", value: "92%", color: "#9d4edd" }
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

export default ApproveLeave;