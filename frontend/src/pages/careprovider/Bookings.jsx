import React, { useState, useEffect } from "react";
import CareProviderSidebar from "../../components/careprovider/CareProviderSidebar";
import { useAppContext } from "../../context/AppContext";
import apiService from "../../services/api";

const Bookings = () => {
  const [activeTab, setActiveTab] = useState("upcoming");
  const [bookings, setBookings] = useState({
    upcoming: [],
    pending: [],
    completed: [],
    cancelled: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { user } = useAppContext();

  // Transform backend bookings to frontend format
  const transformBackendBookings = (backendBookings) => {
    const now = new Date();

    const transformed = backendBookings.map((booking) => ({
      id: booking.id,
      clientName: booking.seeker_name || "Care Seeker",
      clientEmail: "", // Backend doesn't provide this
      serviceType: booking.careprovider_name || "Care Service",
      startTime: booking.booking_date,
      endTime: new Date(
        new Date(booking.booking_date).getTime() + 2 * 60 * 60 * 1000,
      ).toISOString(),
      duration: 2,
      totalAmount: 50,
      status: booking.status,
      address: "Address not specified",
      specialRequirements: "",
      date: booking.booking_date.split("T")[0],
      time: new Date(booking.booking_date).toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      notes: "",
      clientId: booking.seeker_id,
      caregiverId: booking.provider_id,
      caregiverName: booking.careprovider_name,
      canCancel: ["pending", "confirmed"].includes(booking.status),
    }));

    // Categorize bookings
    const upcoming = transformed.filter(
      (booking) =>
        booking.status === "confirmed" && new Date(booking.startTime) > now,
    );

    const pending = transformed.filter(
      (booking) => booking.status === "pending",
    );

    const completed = transformed.filter(
      (booking) => booking.status === "completed",
    );

    const cancelled = transformed.filter(
      (booking) => booking.status === "cancelled",
    );

    return { upcoming, pending, completed, cancelled };
  };

  useEffect(() => {
    const fetchBookingsData = async () => {
      try {
        // Get bookings from API service
        const data = await apiService.getProviderBookings();
        
        // Transform and set bookings
        const transformedBookings = transformBackendBookings(data);
        setBookings(transformedBookings);
        
        // Log for debugging
        console.log('Provider bookings fetched:', data);
        console.log('Transformed bookings:', transformedBookings);
      } catch (error) {
        console.error('Error fetching bookings:', error);
      }
    };

    fetchBookingsData();
    
    // Listen for storage events to update bookings
    const handleStorageChange = () => {
      fetchBookings();
    };
    
    window.addEventListener("storage", handleStorageChange);
    const interval = setInterval(fetchBookings, 5000);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      clearInterval(interval);
    };
  }, []);

  const fetchBookings = async () => {
    try {
      setLoading(true);
      setError("");
      console.log("🔄 CareProvider Bookings: Starting data fetch...");
      console.log("👤 Logged in user:", user);

      try {
        console.log("📡 Fetching provider bookings from backend...");
        const response = await apiService.getProviderBookings();
        console.log("✅ Backend bookings data received:", response);
        console.log("📊 Number of bookings:", response?.length || 0);

        if (response && Array.isArray(response)) {
          if (response.length > 0) {
            const categorizedBookings = transformBackendBookings(response);
            setBookings(categorizedBookings);
            console.log("✅ Successfully loaded backend booking data");
          } else {
            console.log(
              "ℹ️ No bookings found yet - this is normal for new providers",
            );
            setBookings({
              upcoming: [],
              pending: [],
              completed: [],
              cancelled: [],
            });
            // Clear any previous errors since this is a valid state
            setError("");
          }
        } else {
          throw new Error("Invalid response format from backend");
        }
      } catch (apiError) {
        console.error("❌ Backend API error:", apiError.message);

        setBookings({
          upcoming: [],
          pending: [],
          completed: [],
          cancelled: [],
        });

        if (
          apiError.message.includes("401") ||
          apiError.message.includes("authorization")
        ) {
          setError("Authentication required. Please login as a care provider.");
        } else if (apiError.message.includes("fetch")) {
          setError(
            "Unable to connect to backend server. Please ensure the backend is running.",
          );
        } else {
          setError("Failed to load bookings from backend.");
        }
      }
    } catch (err) {
      console.error("❌ Critical error in fetchBookings:", err);
      setError("Failed to load bookings. Please try again.");
      setBookings({ upcoming: [], pending: [], completed: [], cancelled: [] });
    } finally {
      setLoading(false);
      console.log("✅ CareProvider Bookings: Data fetch completed");
    }
  };

  const handleAcceptBooking = async (bookingId) => {
    try {
      // Use backend API
      await apiService.confirmBooking(bookingId);
      // Refresh bookings after confirmation
      fetchBookings();
      // Show success message
      alert("Booking accepted successfully!");
    } catch (error) {
      console.log("Backend unavailable, using demo mode");
      // Fallback to demo logic
      const providerBookings = JSON.parse(
        localStorage.getItem("careProviderBookings") || "[]",
      );
      const seekerBookings = JSON.parse(
        localStorage.getItem("careSeekerBookings") || "[]",
      );

      const updatedProviderBookings = providerBookings.map((booking) =>
        booking.id === bookingId
          ? { ...booking, status: "confirmed" }
          : booking,
      );
      localStorage.setItem(
        "careProviderBookings",
        JSON.stringify(updatedProviderBookings),
      );

      const updatedSeekerBookings = seekerBookings.map((booking) =>
        booking.id === bookingId
          ? { ...booking, status: "confirmed" }
          : booking,
      );
      localStorage.setItem(
        "careSeekerBookings",
        JSON.stringify(updatedSeekerBookings),
      );

      fetchBookings();
      window.dispatchEvent(new Event("storage"));
      alert("Booking accepted successfully!");
    }
  };

  const handleDeclineBooking = async (bookingId) => {
    try {
      // Use backend API - cancel instead of decline
      await apiService.cancelBooking(bookingId);
      fetchBookings();
      alert("Booking declined successfully!");
    } catch (error) {
      console.log("Backend unavailable, using demo mode");
      // Fallback to demo logic
      const providerBookings = JSON.parse(
        localStorage.getItem("careProviderBookings") || "[]",
      );
      const seekerBookings = JSON.parse(
        localStorage.getItem("careSeekerBookings") || "[]",
      );

      const updatedProviderBookings = providerBookings.map((booking) =>
        booking.id === bookingId
          ? {
              ...booking,
              status: "cancelled",
              cancelledBy: "careprovider",
              cancellationReason: "Not available",
            }
          : booking,
      );
      localStorage.setItem(
        "careProviderBookings",
        JSON.stringify(updatedProviderBookings),
      );

      const updatedSeekerBookings = seekerBookings.map((booking) =>
        booking.id === bookingId
          ? {
              ...booking,
              status: "cancelled",
              cancelledBy: "careprovider",
              cancellationReason: "Not available",
              canCancel: false,
            }
          : booking,
      );
      localStorage.setItem(
        "careSeekerBookings",
        JSON.stringify(updatedSeekerBookings),
      );

      fetchBookings();
      window.dispatchEvent(new Event("storage"));
      alert("Booking declined successfully!");
    }
  };

  const handleCompleteBooking = async (bookingId) => {
    try {
      // Use backend API
      await apiService.completeBooking(bookingId);
      fetchBookings();
      alert("Booking marked as completed!");
    } catch (error) {
      console.log("Backend unavailable, using demo mode");
      // Fallback to demo logic
      const providerBookings = JSON.parse(
        localStorage.getItem("careProviderBookings") || "[]",
      );
      const seekerBookings = JSON.parse(
        localStorage.getItem("careSeekerBookings") || "[]",
      );

      const updatedProviderBookings = providerBookings.map((booking) =>
        booking.id === bookingId
          ? { ...booking, status: "completed" }
          : booking,
      );
      localStorage.setItem(
        "careProviderBookings",
        JSON.stringify(updatedProviderBookings),
      );

      const updatedSeekerBookings = seekerBookings.map((booking) =>
        booking.id === bookingId
          ? {
              ...booking,
              status: "completed",
              canReview: true,
            }
          : booking,
      );
      localStorage.setItem(
        "careSeekerBookings",
        JSON.stringify(updatedSeekerBookings),
      );

      fetchBookings();
      window.dispatchEvent(new Event("storage"));
      alert("Booking marked as completed! Care seeker can now leave a review.");
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getTimeUntilBooking = (dateString) => {
    const now = new Date();
    const bookingDate = new Date(dateString);
    const diffTime = bookingDate - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Tomorrow";
    if (diffDays > 1 && diffDays < 7) return `${diffDays} days from now`;
    return formatDate(dateString);
  };

  useEffect(() => {
    fetchBookings();
  }, [activeTab]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-white">
        <div className="flex">
          <CareProviderSidebar />
          <div className="flex-1 p-6 lg:p-8 flex items-center justify-center">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="mt-4 text-gray-600">Loading bookings...</p>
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
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">Bookings</h1>
            <p className="text-gray-600 mt-2">
              Manage your appointments and schedules
            </p>
          </div>

          {error && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg">
              <div className="flex items-center justify-between">
                <span>{error}</span>
                <button
                  onClick={fetchBookings}
                  className="ml-4 bg-red-600 text-white px-3 py-2 rounded hover:bg-red-700 transition-colors text-sm"
                >
                  Retry
                </button>
              </div>
            </div>
          )}

          {!error && bookings.pending.length > 0 && (
            <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 px-4 py-3 rounded-lg mb-6">
              <div className="flex items-center">
                <svg
                  className="w-5 h-5 mr-2"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <span>
                  You have {bookings.pending.length} pending booking(s)
                  requiring your attention
                </span>
              </div>
            </div>
          )}

          <div className="flex space-x-4 mb-6 border-b border-gray-200 overflow-x-auto">
            {[
              {
                key: "upcoming",
                label: "Upcoming",
                count: bookings.upcoming.length,
              },
              {
                key: "pending",
                label: "Pending",
                count: bookings.pending.length,
              },
              {
                key: "completed",
                label: "Completed",
                count: bookings.completed.length,
              },
              {
                key: "cancelled",
                label: "Cancelled",
                count: bookings.cancelled.length,
              },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`pb-4 px-4 font-medium transition-colors whitespace-nowrap ${
                  activeTab === tab.key
                    ? "text-blue-600 border-b-2 border-blue-600"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          <div className="space-y-6">
            {bookings[activeTab].length === 0 ? (
              <div className="text-center py-12">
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
                      d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                </div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  No {activeTab} bookings
                </h3>
                <p className="text-gray-600">
                  {activeTab === "pending" &&
                    "Great! No bookings waiting for your approval."}
                  {activeTab === "upcoming" &&
                    "You don't have any upcoming bookings scheduled yet."}
                  {activeTab === "completed" &&
                    "Your completed bookings will appear here."}
                  {activeTab === "cancelled" &&
                    "No cancelled bookings to display."}
                </p>
                {activeTab === "upcoming" && (
                  <p className="text-sm text-gray-500 mt-2">
                    New bookings will appear here once care seekers book your
                    services.
                  </p>
                )}
                {error && (
                  <button
                    onClick={fetchBookings}
                    className="mt-4 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    Retry Loading Bookings
                  </button>
                )}
              </div>
            ) : (
              bookings[activeTab]?.map((booking) => (
                <div
                  key={booking.id}
                  className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200 hover:shadow-md transition-shadow"
                >
                  <div className="flex flex-col lg:flex-row justify-between items-start gap-6">
                    <div className="flex-1">
                      <div className="flex items-center space-x-4 mb-4">
                        <div className="w-12 h-12 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center text-white font-bold">
                          {booking.clientName
                            ?.split(" ")
                            .map((n) => n[0])
                            .join("") || "CS"}
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900">
                            {booking.clientName}
                          </h3>
                          <p className="text-gray-600">{booking.clientEmail}</p>
                          <p className="text-gray-500 text-sm capitalize">
                            {booking.serviceType?.toLowerCase()}
                          </p>
                          {booking.cancelledBy && (
                            <p className="text-sm text-red-600">
                              Cancelled by:{" "}
                              {booking.cancelledBy === "careprovider"
                                ? "You"
                                : "Client"}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                        <div>
                          <p className="text-sm text-gray-500">Date & Time</p>
                          <p className="font-medium">
                            {getTimeUntilBooking(booking.startTime)}
                          </p>
                          <p className="text-sm text-gray-600">
                            {formatDate(booking.startTime)}
                          </p>
                        </div>
                        <div>
                          <p className="text-sm text-gray-500">
                            Duration & Amount
                          </p>
                          <p className="font-medium">
                            {booking.duration} hours • ${booking.totalAmount}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-gray-500">Address</p>
                          <p className="text-sm text-gray-600">
                            {booking.address}
                          </p>
                        </div>
                        {booking.specialRequirements && (
                          <div>
                            <p className="text-sm text-gray-500">
                              Special Requirements
                            </p>
                            <p className="text-sm text-gray-600">
                              {booking.specialRequirements}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end space-y-3 w-full lg:w-auto">
                      <span
                        className={`px-3 py-1 rounded-full text-sm font-medium ${
                          booking.status === "confirmed"
                            ? "bg-green-100 text-green-800"
                            : booking.status === "pending"
                              ? "bg-yellow-100 text-yellow-800"
                              : booking.status === "completed"
                                ? "bg-blue-100 text-blue-800"
                                : booking.status === "cancelled"
                                  ? "bg-red-100 text-red-800"
                                  : "bg-gray-100 text-gray-800"
                        } capitalize`}
                      >
                        {booking.status}
                      </span>

                      <div className="flex flex-col space-y-2 w-full lg:w-auto">
                        {activeTab === "pending" && (
                          <>
                            <button
                              onClick={() => handleAcceptBooking(booking.id)}
                              className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-700 transition-colors w-full lg:w-auto"
                            >
                              Accept Booking
                            </button>
                            <button
                              onClick={() => handleDeclineBooking(booking.id)}
                              className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-red-700 transition-colors w-full lg:w-auto"
                            >
                              Decline
                            </button>
                          </>
                        )}

                        {activeTab === "upcoming" &&
                          booking.status === "confirmed" && (
                            <button
                              onClick={() => handleCompleteBooking(booking.id)}
                              className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700 transition-colors w-full lg:w-auto"
                            >
                              Mark Complete
                            </button>
                          )}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Bookings;
