// src/App.jsx
import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

// Components
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import ApproveSignup from './components/ApproveSignup';
import EmployeesList from './components/EmployeesList';
import AddEmployee from './components/AddEmployee';
import EmployeeProfile from './components/EmployeeProfile';
import Attendance from './components/Attendance';
import LeaveRequests from './components/LeaveRequests';
import ApplyLeave from './components/ApplyLeave';
import ApproveLeave from './components/ApproveLeave';
import ProfileSettings from './components/ProfileSettings';
import Payroll from './components/Payroll';
import AddPayroll from './components/AddPayroll';
import AccountManagement from './components/AccountManagemant';

// Protected Route & Utility Pages
import ProtectedRoute from './components/ProtectedRoute';
import NotAuthorized from './pages/NotAuthorized';

const App = () => {
  return (
    <div className="min-h-screen">

      <Routes>

        {/* Default route */}
        <Route path="/" element={<Navigate to="/login" replace />} />

        {/* PUBLIC ROUTE */}
        <Route path="/login" element={<Login />} />

        {/* UNAUTHORIZED PAGE */}
        <Route path="/not-authorized" element={<NotAuthorized />} />

        {/* ------------------------------------------------ */}
        {/*                    ADMIN ROUTES                 */}
        {/* ------------------------------------------------ */}

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
  path="/approve-signup"
  element={
    <ProtectedRoute allowedRoles={['admin']}>
      <ApproveSignup />
    </ProtectedRoute>
  }
/>
        <Route
          path="/employees-list"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <EmployeesList />
            </ProtectedRoute>
          }
        />

        <Route
          path="/add-employee"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AddEmployee />
            </ProtectedRoute>
          }
        />

        <Route
          path="/approve-leave"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <ApproveLeave />
            </ProtectedRoute>
          }
        />

       <Route
          path="/add-payroll"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AddPayroll />
            </ProtectedRoute>
          }  
        />

        <Route
        path="/account-management"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AccountManagement />
          </ProtectedRoute>
        }
        />


        {/*          SHARED ROUTES (Admin + Employee)        */}

        
        <Route
          path="/attendance"
          element={
            <ProtectedRoute allowedRoles={['admin', 'employee']}>
              <Attendance />
            </ProtectedRoute>
          }
        />

        <Route
          path="/leave-requests"
          element={
            <ProtectedRoute allowedRoles={['admin', 'employee']}>
              <LeaveRequests />
            </ProtectedRoute>
          }
        />
         <Route
          path="/payroll"
          element={
            <ProtectedRoute allowedRoles={['admin', 'employee']}>
              <Payroll />
            </ProtectedRoute>
          }
        />
       <Route
  path="/profile-settings"
  element={
    <ProtectedRoute allowedRoles={['admin', 'employee']}>
      <ProfileSettings />
    </ProtectedRoute>
  }
/>
        
        {/* ------------------------------------------------ */}
        {/*                  EMPLOYEE ROUTES                 */}
        {/* ------------------------------------------------ */}

        

        <Route
          path="/apply-leave"
          element={
            <ProtectedRoute allowedRoles={['employee']}>
              <ApplyLeave />
            </ProtectedRoute>
          }
        />

        <Route
          path="/employee-profile"
          element={
            <ProtectedRoute allowedRoles={['employee']}>
              <EmployeeProfile/>
            </ProtectedRoute>
          }
        />

        {/* FALLBACK */}
        <Route path="*" element={<Navigate to="/login" replace />} />

      </Routes>
    </div>
  );
};

export default App;
