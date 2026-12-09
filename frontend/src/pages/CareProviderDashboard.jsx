// src/pages/CareProviderDashboard.jsx
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import CareProviderSidebar from "../components/careprovider/CareProviderSidebar";
import { useAppContext } from "../context/AppContext";
import apiService from "../services/api";

const CareProviderDashboard = () => {
  const { user } = useAppContext();
  const navigate = useNavigate();
  const [dashboardStats, setDashboardStats] = useState({
    totalBookings: 0,
    pendingBookings: 0,
    completedBookings: 0,
    totalEarnings: 0,
    averageRating: 0,
  });
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      setError("");
      console.log("🔄 CareProviderDashboard: Starting data fetch...");

      // Try to get provider bookings from backend
      try {
        console.log("📡 Fetching provider bookings from backend...");
        const bookings = await apiService.getProviderBookings();
        console.log("✅ Backend bookings data received:", bookings);

        // Check if we got data from backend
        if (bookings && Array.isArray(bookings) && bookings.length > 0) {
          // Calculate stats from backend data
          const totalBookings = bookings.length;
          const pendingBookings = bookings.filter(
            (b) => b.status === "pending",
          ).length;
          const completedBookings = bookings.filter(
            (b) => b.status === "completed",
          ).length;

          setDashboardStats({
            totalBookings,
            pendingBookings,
            completedBookings,
            totalEarnings: completedBookings * 50, // Simple calculation
            averageRating: 4.8, // Default for now
          });

          setRecentActivity(bookings.slice(0, 5)); // Show recent 5 bookings
          console.log("✅ Successfully loaded backend data");
        } else {
          console.log("⚠️ No bookings found in backend:", bookings);
          setDashboardStats({
            totalBookings: 0,
            pendingBookings: 0,
            completedBookings: 0,
            totalEarnings: 0,
            averageRating: 0,
          });
          setRecentActivity([]);
        }
      } catch (apiError) {
        console.error("❌ Backend API error:", apiError.message);

        // Check if it's a network error
        if (apiError.message.includes("fetch")) {
          console.log(
            "🔌 Network connection issue - check if backend is running on port 5000",
          );
          setError(
            "Unable to connect to backend server. Please ensure the backend is running.",
          );
        } else if (
          apiError.message.includes("401") ||
          apiError.message.includes("authorization")
        ) {
          setError("Authentication required. Please login as a care provider.");
        } else {
          setError("Failed to load booking data from backend.");
        }

        setDashboardStats({
          totalBookings: 0,
          pendingBookings: 0,
          completedBookings: 0,
          totalEarnings: 0,
          averageRating: 0,
        });
        setRecentActivity([]);
      }
    } catch (error) {
      console.error("❌ Critical error in fetchDashboardData:", error);
      setError("Failed to load dashboard data. Please try again.");

      // Set default state to prevent crashes
      setDashboardStats({
        totalBookings: 0,
        pendingBookings: 0,
        completedBookings: 0,
        totalEarnings: 0,
        averageRating: 0,
      });
      setRecentActivity([]);
    } finally {
      setLoading(false);
      console.log("✅ CareProviderDashboard: Data fetch completed");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-white">
        <div className="flex">
          <CareProviderSidebar />
          <div className="flex-1 p-6 lg:p-8 flex items-center justify-center">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="mt-4 text-gray-600">Loading dashboard...</p>
              <p className="mt-2 text-sm text-gray-500">
                Fetching your bookings and statistics...
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-white">
      <div className="flex">
        <CareProviderSidebar />

        <div className="flex-1 p-6 lg:p-8">
          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">
              Welcome back, {user?.name || "Care Provider"}!
            </h1>
            <p className="text-gray-600 mt-2">
              Here's your care service overview for today.
            </p>
            {error && (
              <div className="mt-4 p-4 bg-yellow-100 border border-yellow-400 rounded-lg">
                <p className="text-yellow-800">⚠️ {error}</p>
                <button
                  onClick={fetchDashboardData}
                  className="mt-2 text-sm bg-yellow-600 text-white px-3 py-1 rounded hover:bg-yellow-700"
                >
                  Retry Loading
                </button>
              </div>
            )}
          </div>

          {/* Stats Overview */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Total Bookings</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {dashboardStats.totalBookings}
                  </p>
                </div>
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                  <svg
                    className="w-6 h-6 text-blue-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Pending Requests</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {dashboardStats.pendingBookings}
                  </p>
                </div>
                <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center">
                  <svg
                    className="w-6 h-6 text-yellow-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Completed Jobs</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {dashboardStats.completedBookings}
                  </p>
                </div>
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                  <svg
                    className="w-6 h-6 text-green-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Total Earnings</p>
                  <p className="text-2xl font-bold text-gray-900">
                    ${dashboardStats.totalEarnings}
                  </p>
                </div>
                <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center">
                  <svg
                    className="w-6 h-6 text-purple-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1"
                    />
                  </svg>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
            <h2 className="text-xl font-bold text-gray-900 mb-6">
              Recent Activity
            </h2>

            {recentActivity.length > 0 ? (
              <div className="space-y-4">
                {recentActivity.map((activity) => (
                  <div
                    key={activity.id}
                    className="flex items-center justify-between p-4 border border-gray-200 rounded-lg"
                  >
                    <div className="flex items-center space-x-4">
                      <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                        <svg
                          className="w-5 h-5 text-blue-600"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                          />
                        </svg>
                      </div>
                      <div>
                        <h3 className="font-semibold text-gray-900">
                          {activity.seeker_name ||
                            activity.clientName ||
                            "Client"}
                        </h3>
                        <p className="text-sm text-gray-600">
                          {activity.careprovider_name || activity.serviceType} •{" "}
                          {new Date(
                            activity.booking_date || activity.date,
                          ).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-4">
                      <span
                        className={`px-3 py-1 rounded-full text-sm font-medium ${
                          activity.status === "confirmed"
                            ? "bg-green-100 text-green-800"
                            : activity.status === "completed"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-yellow-100 text-yellow-800"
                        }`}
                      >
                        {activity.status}
                      </span>
                      <span className="font-semibold text-gray-900">
                        ${activity.amount || "50"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <p className="mb-2">No recent bookings</p>
                <p className="text-sm">
                  Your booking activity will appear here
                </p>
                {error && (
                  <button
                    onClick={fetchDashboardData}
                    className="mt-3 text-sm bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
                  >
                    Retry Loading
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CareProviderDashboard;
