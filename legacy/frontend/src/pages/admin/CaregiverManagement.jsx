// src/pages/admin/CaregiverManagement.jsx
import React, { useState, useEffect } from "react";
import AdminSidebar from "../../components/admin/AdminSidebar";
import { useAppContext } from "../../context/AppContext";
import apiService from "../../services/api";

const CaregiverManagement = () => {
  const { user } = useAppContext();
  const [caregivers, setCaregivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [debugMode, setDebugMode] = useState(false);
  const [rawData, setRawData] = useState(null);

  useEffect(() => {
    fetchCaregivers();
  }, []);

  const fetchCaregivers = async () => {
    try {
      setLoading(true);
      setError("");
      console.log("🔄 CaregiverManagement: Starting data fetch...");

      try {
        console.log("📡 Fetching all caregivers from backend...");
        const data = await apiService.getAllCaregivers();
        console.log("✅ Backend caregivers data received:", data);
        setRawData(data); // Store raw data for debugging

        if (Array.isArray(data)) {
          // Transform backend data to match component's expected structure
          const transformedData = data.map((caregiver) => ({
            ...caregiver,
            status: caregiver.is_verified ? "verified" : "pending",
            rating: 0, // Default rating since backend doesn't provide it
            experience: caregiver.experience_years
              ? `${caregiver.experience_years} years`
              : "N/A",
            bookings: 0, // Default bookings count
            responseRate: 95, // Default response rate
            specialties: caregiver.specialization
              ? [caregiver.specialization]
              : [],
            flagged: false, // Default flagged status
          }));
          setCaregivers(transformedData);
          console.log(
            "✅ Successfully loaded and transformed backend caregiver data",
          );
        } else {
          console.log("⚠️ Invalid caregiver data format:", data);
          throw new Error("Invalid data format from backend");
        }
      } catch (apiError) {
        console.error("❌ Backend API error:", apiError.message);
        console.log("📦 Backend unavailable, using demo data");

        // Fallback to demo data
        setCaregivers([
          {
            id: 1,
            name: "Maria Garcia",
            email: "maria@example.com",
            specialization: "Elderly Care",
            hourly_rate: "28.00",
            is_verified: 1,
            created_at: new Date().toISOString(),
          },
          {
            id: 2,
            name: "David Chen",
            email: "david@example.com",
            specialization: "Child Care",
            hourly_rate: "30.00",
            is_verified: 0,
            created_at: new Date().toISOString(),
          },
        ]);
      }
    } catch (error) {
      console.error("❌ Critical error in fetchCaregivers:", error);
      setError("Failed to load caregivers. Please try again.");
      setCaregivers([]);
    } finally {
      setLoading(false);
      console.log("✅ CaregiverManagement: Data fetch completed");
    }
  };

  const verifyCaregiver = async (caregiverId) => {
    try {
      console.log("🔄 Verifying caregiver:", caregiverId);
      await apiService.verifyCaregiver(caregiverId);
      console.log("✅ Caregiver verified successfully");

      // Refresh the list after successful verification
      await fetchCaregivers();
      alert("Caregiver verified successfully!");
    } catch (err) {
      setError("Failed to verify caregiver. Please try again.");
      console.error("Error verifying caregiver:", err);
    }
  };

  const flagCaregiver = async (caregiverId) => {
    try {
      const caregiverToUpdate = caregivers.find((cg) => cg.id === caregiverId);
      const updatedFlagStatus = !caregiverToUpdate.flagged;

      const response = await fetch(`/api/caregivers/${caregiverId}/flag`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ flagged: updatedFlagStatus }),
      });

      if (!response.ok) {
        throw new Error(
          `Failed to update caregiver flag status: ${response.status}`,
        );
      }

      // Refresh the list after successful flag update
      await fetchCaregivers();
      alert(
        `Caregiver ${updatedFlagStatus ? "flagged" : "unflagged"} successfully!`,
      );
    } catch (err) {
      setError(
        "Failed to update caregiver flag status. Please ensure the backend server is running.",
      );
      console.error("Error flagging caregiver:", err);
    }
  };

  const getStatusBadgeColor = (status) => {
    switch (status) {
      case "verified":
        return "bg-green-100 text-green-800";
      case "pending":
        return "bg-yellow-100 text-yellow-800";
      case "flagged":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const StarRating = ({ rating }) => {
    return (
      <div className="flex items-center space-x-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <svg
            key={star}
            className={`w-4 h-4 ${star <= (rating || 0) ? "text-yellow-400" : "text-gray-300"}`}
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
          </svg>
        ))}
        <span className="text-sm text-gray-600 ml-1">
          {(rating || 0) > 0 ? (rating || 0).toFixed(1) : "No ratings"}
        </span>
      </div>
    );
  };

  // Filter caregivers based on search and filters
  const filteredCaregivers = caregivers.filter((caregiver) => {
    const searchLower = searchTerm.toLowerCase();
    const matchesSearch =
      caregiver.name?.toLowerCase().includes(searchLower) ||
      caregiver.email?.toLowerCase().includes(searchLower) ||
      caregiver.mail?.toLowerCase().includes(searchLower) ||
      caregiver.specialization?.toLowerCase().includes(searchLower);
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "verified" && caregiver.is_verified) ||
      (statusFilter === "pending" && !caregiver.is_verified) ||
      caregiver.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  console.log("📊 Caregiver filtering results:", {
    totalCaregivers: caregivers.length,
    filteredCount: filteredCaregivers.length,
    searchTerm,
    statusFilter,
    sampleCaregiver: caregivers[0],
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-50 to-white">
        <div className="flex">
          <AdminSidebar />
          <div className="flex-1 p-6 lg:p-8 flex items-center justify-center">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="mt-4 text-gray-600">Loading caregivers...</p>
              <p className="mt-2 text-sm text-gray-500">
                Fetching all caregiver profiles...
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-60 to-blue-100">
      <div className="flex">
        <AdminSidebar />

        <div className="flex-1 p-6 lg:p-8">
          {/* Header */}
          <div className="mb-8">
            <div className="flex justify-between items-start">
              <div>
                <h1 className="text-3xl font-bold text-gray-900">
                  Caregiver Management
                </h1>
                <p className="text-gray-600 mt-2">
                  Manage all care providers on the platform
                </p>
              </div>
              <button
                onClick={() => setDebugMode(!debugMode)}
                className="bg-gray-600 text-white px-3 py-1 rounded text-sm"
              >
                {debugMode ? "Hide" : "Show"} Debug Info
              </button>
            </div>
          </div>

          {debugMode && (
            <div className="mb-6 bg-gray-900 text-white p-4 rounded-lg overflow-x-auto">
              <h3 className="text-sm font-bold mb-2">🔍 Debug Information</h3>
              <div className="text-xs font-mono space-y-2">
                <div>Total Caregivers Loaded: {caregivers.length}</div>
                <div>Filtered Caregivers: {filteredCaregivers.length}</div>
                <div>Search Term: "{searchTerm}"</div>
                <div>Status Filter: {statusFilter}</div>
                <div>Loading: {loading ? "true" : "false"}</div>
                <div>Error: {error || "none"}</div>
                {caregivers.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer">
                      First Caregiver Data
                    </summary>
                    <pre className="mt-2 text-xs">
                      {JSON.stringify(caregivers[0], null, 2)}
                    </pre>
                  </details>
                )}
                {rawData && (
                  <details className="mt-2">
                    <summary className="cursor-pointer">
                      Raw Backend Data (first item)
                    </summary>
                    <pre className="mt-2 text-xs">
                      {JSON.stringify(rawData[0], null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          {/* Filters and Search */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200 mb-6">
            <div className="flex flex-col lg:flex-row gap-4">
              <div className="flex-1">
                <input
                  type="text"
                  placeholder="Search caregivers by name or email..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full p-3 border border-gray-300 rounded-xl focus:border-purple-500 focus:ring-2 focus:ring-purple-200 transition-all"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="p-3 border border-gray-300 rounded-xl focus:border-purple-500 focus:ring-2 focus:ring-purple-200 transition-all"
              >
                <option value="all">All Status</option>
                <option value="verified">Verified</option>
                <option value="pending">Pending</option>
                <option value="flagged">Flagged</option>
              </select>
            </div>
          </div>

          {/* Caregivers Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {!loading && caregivers.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-2xl">
                <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg
                    className="w-10 h-10 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                    />
                  </svg>
                </div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  No caregivers in database
                </h3>
                <p className="text-gray-600 mb-4">
                  There are no caregivers registered yet.
                </p>
                <button
                  onClick={fetchCaregivers}
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Retry Loading
                </button>
              </div>
            ) : filteredCaregivers.length === 0 ? (
              <div className="col-span-full text-center py-12">
                <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg
                    className="w-10 h-10 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z"
                    />
                  </svg>
                </div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  No caregivers found
                </h3>
                <p className="text-gray-600">
                  {searchTerm
                    ? `No caregivers found matching "${searchTerm}"`
                    : statusFilter !== "all"
                      ? `No ${statusFilter} caregivers found`
                      : "No caregivers match your search criteria."}
                </p>
                <p className="text-sm text-gray-500 mt-2">
                  Total caregivers available: {caregivers.length}
                </p>
              </div>
            ) : (
              filteredCaregivers.map((caregiver) => {
                // Ensure caregiver has required properties with defaults
                const safeCaregiver = {
                  id: caregiver.id || Math.random(),
                  name: caregiver.name || "Unknown Caregiver",
                  email: caregiver.email || caregiver.mail || "",
                  specialization: caregiver.specialization || "General Care",
                  hourly_rate: caregiver.hourly_rate || "N/A",
                  is_verified: caregiver.is_verified || false,
                  status: caregiver.status || "pending",
                  experience_years: caregiver.experience_years || 0,
                  address: caregiver.address || "",
                  phone: caregiver.phone || "",
                  flagged: caregiver.flagged || false,
                };

                return (
                  <div
                    key={safeCaregiver.id}
                    className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200 hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center space-x-3">
                        <div className="w-12 h-12 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center text-white font-semibold">
                          {safeCaregiver.name
                            .split(" ")
                            .map((n) => n[0])
                            .join("") || "?"}
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900">
                            {safeCaregiver.name}
                          </h3>
                          <p className="text-sm text-gray-600">
                            {safeCaregiver.email || "No email"}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex px-3 py-1 rounded-full text-xs font-medium capitalize ${getStatusBadgeColor(safeCaregiver.status)}`}
                      >
                        {safeCaregiver.status}
                      </span>
                    </div>

                    <div className="space-y-3 mb-4">
                      <div className="flex justify-between text-sm text-gray-600">
                        <span>Specialization</span>
                        <span className="font-medium">
                          {safeCaregiver.specialization}
                        </span>
                      </div>

                      <div className="flex justify-between text-sm text-gray-600">
                        <span>Hourly Rate</span>
                        <span className="font-medium">
                          {typeof safeCaregiver.hourly_rate === "number"
                            ? `$${safeCaregiver.hourly_rate}`
                            : safeCaregiver.hourly_rate}
                        </span>
                      </div>

                      <div className="flex justify-between text-sm text-gray-600">
                        <span>Experience</span>
                        <span className="font-medium">
                          {safeCaregiver.experience_years > 0
                            ? `${safeCaregiver.experience_years} years`
                            : "N/A"}
                        </span>
                      </div>

                      {safeCaregiver.address && (
                        <div className="flex justify-between text-sm text-gray-600">
                          <span>Location</span>
                          <span className="font-medium">
                            {safeCaregiver.address}
                          </span>
                        </div>
                      )}

                      {safeCaregiver.phone && (
                        <div className="flex justify-between text-sm text-gray-600">
                          <span>Phone</span>
                          <span className="font-medium">
                            {safeCaregiver.phone}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex space-x-2">
                      {!safeCaregiver.is_verified && (
                        <button
                          onClick={() => verifyCaregiver(safeCaregiver.id)}
                          className="flex-1 bg-green-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-green-700 transition-colors"
                        >
                          Verify
                        </button>
                      )}
                      <button
                        onClick={() => flagCaregiver(safeCaregiver.id)}
                        className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                          safeCaregiver.flagged
                            ? "bg-green-100 text-green-700 hover:bg-green-200"
                            : "bg-red-100 text-red-700 hover:bg-red-200"
                        }`}
                      >
                        {safeCaregiver.flagged ? "Unflag" : "Flag"}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Summary */}
          <div className="mt-6 text-sm text-gray-600">
            Showing {filteredCaregivers.length} of {caregivers.length}{" "}
            caregivers
          </div>
        </div>
      </div>
    </div>
  );
};

export default CaregiverManagement;
