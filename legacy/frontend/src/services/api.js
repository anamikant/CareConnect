// src/services/api.js
const API_BASE =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

class ApiService {
  constructor() {
    this.token = localStorage.getItem("token");
  }

  isDemoMode() {
    return !this.getToken();
  }

  // Helper method to format booking data consistently
  formatBookingData(booking) {
    if (!booking) return null;
    
    // Ensure we have a caregiver name
    const caregiverName = booking.caregiverName || booking.careprovider_name || booking.providerName || "Caregiver";
    const providerName = booking.providerName || booking.careprovider_name || booking.caregiverName || "Caregiver";
    
    return {
      id: booking.id || booking.bookingId || String(Date.now()),
      bookingId: booking.bookingId || booking.id || String(Date.now()),
      providerId: booking.providerId || booking.provider_id || "",
      providerName: providerName,
      caregiverName: caregiverName,
      date: booking.date || (booking.bookingDate ? new Date(booking.bookingDate).toISOString().split('T')[0] : ""),
      time: booking.time || (booking.startTime ? new Date(booking.startTime).toTimeString().slice(0, 5) : ""),
      duration: booking.duration || "2",
      address: booking.address || "",
      specialInstructions: booking.specialInstructions || booking.specialRequirements || "",
      emergencyContact: booking.emergencyContact || "",
      status: booking.status || "pending",
      totalAmount: booking.totalAmount || 0,
      serviceType: booking.serviceType || ""
    };
  }

  getToken() {
    return localStorage.getItem("token");
  }

  setToken(token) {
    this.token = token;
    localStorage.setItem("token", token);
  }

  async request(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`;
    console.log("API: Making request to:", url);

    // Get fresh token for each request
    const currentToken = this.getToken();

    const config = {
      headers: {
        "Content-Type": "application/json",
        ...(currentToken && { Authorization: `Bearer ${currentToken}` }),
        ...options.headers,
      },
      ...options,
    };

    if (options.body && typeof options.body === "object") {
      config.body = JSON.stringify(options.body);
    }

    try {
      const response = await fetch(url, config);
      console.log("API: Response status:", response.status);

      // Handle unauthorized (token expired)
      if (response.status === 401) {
        console.log("API: Unauthorized - clearing tokens");
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        this.token = null;
        window.location.href = "/login";
        return null;
      }

      // For 404 errors, throw specific error
      if (response.status === 404) {
        throw new Error("Endpoint not found");
      }

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `HTTP error! status: ${response.status}, message: ${errorText}`,
        );
      }

      const contentLength = response.headers.get("content-length");
      if (contentLength === "0") {
        return null;
      }

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        const result = await response.json();
        console.log("API: Response data:", result);
        return result;
      } else {
        return await response.text();
      }
    } catch (error) {
      console.error("API request failed:", error);
      throw error;
    }
  }

  // ================================
  // AUTH METHODS
  // ================================
  async login(email, password) {
    try {
      const response = await this.request("/auth/login", {
        method: "POST",
        body: { email, password },
      });

      if (response && response.token) {
        this.setToken(response.token);

        if (response.user) {
          localStorage.setItem("user", JSON.stringify(response.user));
        }
      }

      return response;
    } catch (error) {
      console.error("Login failed:", error);
      throw error;
    }
  }

  async register(userData) {
    return this.request("/auth/register", {
      method: "POST",
      body: userData,
    });
  }

  async getMe() {
    try {
      return await this.request("/auth/me");
    } catch (error) {
      console.error("Failed to get user info:", error);
      throw error;
    }
  }

  // ================================
  // PROFILE METHODS
  // ================================
  async getProfile() {
    return this.request("/profile/me");
  }

  async updateProfile(profileData) {
    return this.request("/profile/me", {
      method: "PUT",
      body: profileData,
    });
  }

  // ================================
  // CAREGIVER METHODS
  // ================================
  async getCaregivers() {
    try {
      console.log("API: Getting caregivers from /caregivers");
      const result = await this.request("/caregivers");
      console.log("API: Received caregivers data:", result);
      return result || [];
    } catch (error) {
      console.error("Failed to fetch caregivers:", error);
      throw error;
    }
  }

  async getCaregiver(id) {
    try {
      return await this.request(`/caregivers/${id}`);
    } catch (error) {
      console.error(`Failed to fetch caregiver ${id}:`, error);
      throw error;
    }
  }

  async addCaregiver(caregiverData) {
    return this.request("/caregivers", {
      method: "POST",
      body: caregiverData,
    });
  }

  async uploadVerificationDoc(caregiverId, docUrl) {
    return this.request(`/caregivers/${caregiverId}/upload-doc`, {
      method: "PATCH",
      body: { docUrl },
    });
  }

  async verifyCaregiver(caregiverId) {
    return this.request(`/caregivers/${caregiverId}/verify`, {
      method: "PATCH",
    });
  }

  async flagCaregiver(caregiverId) {
    return this.request(`/caregivers/${caregiverId}/flag`, {
      method: "PATCH",
    });
  }

  // ================================
  // BOOKING METHODS
  // ================================
  // Create a new booking
  async createBooking(bookingData) {
    console.log('📝 Creating booking with data:', bookingData);
    console.log('🔑 Token exists:', !!this.getToken());
    console.log('🎯 Demo mode:', this.isDemoMode());
    
    if (this.isDemoMode()) {
      // For demo mode, save to localStorage
      const bookingId = Date.now().toString();
      const newBooking = {
        ...bookingData,
        id: bookingId,
        bookingId: bookingId,
        status: 'pending',
        createdAt: new Date().toISOString()
      };
      
      // Save to client bookings
      const clientBookings = JSON.parse(localStorage.getItem('clientBookings') || '[]');
      clientBookings.push(newBooking);
      localStorage.setItem('clientBookings', JSON.stringify(clientBookings));
      
      // Save to provider bookings - ensure it's saved with the same ID and data
      const providerBookings = JSON.parse(localStorage.getItem('providerBookings') || '[]');
      providerBookings.push({...newBooking}); // Use spread to ensure it's a new object reference
      localStorage.setItem('providerBookings', JSON.stringify(providerBookings));
      
      console.log('✅ New booking created and saved to both client and provider storage:', newBooking);
      
      // Trigger storage event for other components to update
      window.dispatchEvent(new Event('storage'));
      
      return Promise.resolve({ success: true, bookingId: bookingId });
    }
    
    try {
      console.log('🌐 Sending booking to backend API...');
      const response = await this.request('/bookings', {
        method: 'POST',
        body: bookingData
      });
      console.log('✅ Booking created successfully:', response);
      return response;
    } catch (error) {
      console.error('❌ Error creating booking:', error);
      console.error('Error details:', error.message);
      throw error;
    }
  }

  async getSeekerBookings() {
    try {
      const result = await this.request("/bookings/my");
      return result;
    } catch (error) {
      console.error("Error fetching seeker bookings:", error);
      // Return mock data from localStorage for demo mode
      return this.getMockSeekerBookings();
    }
  }

  async getProviderBookings() {
    try {
      const result = await this.request("/bookings/provider");
      return result;
    } catch (error) {
      console.error("Error fetching provider bookings:", error);
      // In demo mode, also get client bookings to ensure they appear in provider dashboard
      const clientBookings = JSON.parse(localStorage.getItem('clientBookings') || '[]');
      // Add these to localStorage for provider bookings if they don't exist there
      if (clientBookings.length > 0) {
        const providerBookings = JSON.parse(localStorage.getItem('careProviderBookings') || '[]');
        const combinedBookings = [...providerBookings, ...clientBookings];
        localStorage.setItem('careProviderBookings', JSON.stringify(combinedBookings));
      }
      // Return formatted bookings
      return this.getMockProviderBookings().map(booking => this.formatBookingData(booking));
    }
  }

  async getBookingDetails(bookingId) {
    try {
      const result = await this.request(`/bookings/${bookingId}`);
      return result;
    } catch (error) {
      console.error("Error fetching booking details:", error);
      // Return mock data from localStorage for demo mode
      const mockBookings = this.getMockSeekerBookings();
      return mockBookings.find(booking => booking.id === bookingId) || null;
    }
  }

  // Helper methods for demo mode
  getMockSeekerBookings() {
    return JSON.parse(localStorage.getItem('careSeekerBookings') || '[]');
  }

  getMockProviderBookings() {
    // Get bookings from localStorage for demo mode - check all possible keys
    const providerBookings = JSON.parse(localStorage.getItem('providerBookings') || '[]');
    const careProviderBookings = JSON.parse(localStorage.getItem('careProviderBookings') || '[]');
    const clientBookings = JSON.parse(localStorage.getItem('clientBookings') || '[]');
    
    // Combine all bookings
    const allBookings = [...providerBookings, ...careProviderBookings, ...clientBookings];
    
    // Save to consistent key
    localStorage.setItem('providerBookings', JSON.stringify(allBookings));
    
    return Promise.resolve(allBookings);
  }

  async confirmBooking(bookingId) {
    if (this.isDemoMode()) {
      // For demo mode, update in localStorage for both client and provider
      
      // Update client bookings
      const clientBookings = JSON.parse(localStorage.getItem('clientBookings') || '[]');
      const updatedClientBookings = clientBookings.map(booking => {
        if (booking.id === bookingId || booking.bookingId === bookingId) {
          return { ...booking, status: 'confirmed' };
        }
        return booking;
      });
      localStorage.setItem('clientBookings', JSON.stringify(updatedClientBookings));
      
      // Update provider bookings
      const providerBookings = JSON.parse(localStorage.getItem('providerBookings') || '[]');
      const updatedProviderBookings = providerBookings.map(booking => {
        if (booking.id === bookingId || booking.bookingId === bookingId) {
          return { ...booking, status: 'confirmed' };
        }
        return booking;
      });
      localStorage.setItem('providerBookings', JSON.stringify(updatedProviderBookings));
      
      // Trigger storage event for other components to update
      window.dispatchEvent(new Event('storage'));
      
      console.log('Booking confirmed:', bookingId);
      return Promise.resolve({ success: true, bookingId });
    }
    
    try {
      return await this.request(`/bookings/${bookingId}/confirm`, {
        method: "PATCH",
      });
    } catch (error) {
      console.error("Error confirming booking:", error);
      // Update localStorage for demo mode
      this.updateBookingStatus(bookingId, 'confirmed');
      return { success: true, message: "Booking confirmed successfully (demo mode)" };
    }
  }

  async cancelBooking(bookingId) {
    try {
      return await this.request(`/bookings/${bookingId}/cancel`, {
        method: "PATCH",
      });
    } catch (error) {
      console.error("Error cancelling booking:", error);
      // Update localStorage for demo mode
      this.updateBookingStatus(bookingId, 'cancelled');
      return { success: true, message: "Booking cancelled successfully (demo mode)" };
    }
  }

  async completeBooking(bookingId) {
    try {
      return await this.request(`/bookings/${bookingId}/complete`, {
        method: "PATCH",
      });
    } catch (error) {
      console.error("Error completing booking:", error);
      // Update localStorage for demo mode
      this.updateBookingStatus(bookingId, 'completed');
      return { success: true, message: "Booking completed successfully (demo mode)" };
    }
  }

  // Helper method to update booking status in localStorage for demo mode
  updateBookingStatus(bookingId, status) {
    // Update seeker bookings
    const seekerBookings = JSON.parse(localStorage.getItem('careSeekerBookings') || '[]');
    const updatedSeekerBookings = seekerBookings.map(booking => {
      if (booking.id === bookingId || booking.bookingId === bookingId) {
        return { ...booking, status };
      }
      return booking;
    });
    localStorage.setItem('careSeekerBookings', JSON.stringify(updatedSeekerBookings));

    // Update provider bookings
    const providerBookings = JSON.parse(localStorage.getItem('careProviderBookings') || '[]');
    const updatedProviderBookings = providerBookings.map(booking => {
      if (booking.id === bookingId || booking.bookingId === bookingId) {
        return { ...booking, status };
      }
      return booking;
    });
    localStorage.setItem('careProviderBookings', JSON.stringify(updatedProviderBookings));

    // Trigger storage event for real-time updates
    window.dispatchEvent(new Event('storage'));
  }

  // ================================
  // REVIEW METHODS
  // ================================
  async createReview(reviewData) {
    return this.request("/reviews", {
      method: "POST",
      body: reviewData,
    });
  }

  async getReviews(resourceId) {
    return this.request(`/reviews/${resourceId}`);
  }

  async getAverageRating(resourceId) {
    return this.request(`/reviews/${resourceId}/average`);
  }

  async getMyReviews() {
    return this.request("/reviews/my");
  }

  // ================================
  // ADMIN METHODS
  // ================================
  async getAdminDashboard() {
    try {
      return await this.request("/admin/dashboard");
    } catch (error) {
      console.error("Failed to fetch admin dashboard:", error);
      throw error;
    }
  }

  async getAdminUsers() {
    return this.request("/admin/users");
  }

  async getAdminBookings() {
    return this.request("/admin/bookings");
  }

  async getUnverifiedCaregivers() {
    return this.request("/admin/caregivers/unverified");
  }

  async getAllCaregivers() {
    return this.request("/admin/caregivers");
  }

  async getAdminReports() {
    return this.request("/admin/reports");
  }

  async deleteUser(userId) {
    return this.request(`/admin/users/${userId}`, {
      method: "DELETE",
    });
  }

  async flagUser(userId, flagged) {
    return this.request(`/admin/users/${userId}/flag`, {
      method: "PATCH",
      body: { flagged },
    });
  }
}

export default new ApiService();
