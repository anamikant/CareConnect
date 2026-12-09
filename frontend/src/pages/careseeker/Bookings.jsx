// src/pages/careseeker/Bookings.jsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import CareSeekerSidebar from '../../components/careseeker/CareSeekerSidebar';
import { useAppContext } from '../../context/AppContext';
import apiService from '../../services/api';

const CareSeekerBookings = () => {
  const [activeTab, setActiveTab] = useState('upcoming');
  const [bookings, setBookings] = useState({
    upcoming: [],
    pending: [],
    completed: [],
    cancelled: []
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { user } = useAppContext();
  const navigate = useNavigate();
  
  // Use React.memo to prevent unnecessary re-renders
  const MemoizedBookingsList = useMemo(() => bookings[activeTab] || [], [bookings, activeTab]);

  // Transform backend bookings to frontend format
  const transformBackendBookings = (backendBookings) => {
    const now = new Date();
    
    const transformed = backendBookings.map(booking => {
      // Calculate duration from start and end dates
      let duration = 2; // default
      if (booking.start_date && booking.end_date) {
        const start = new Date(booking.start_date);
        const end = new Date(booking.end_date);
        duration = (end - start) / (1000 * 60 * 60); // hours
      }
      
      // Use actual total_amount or calculate from hourly_rate
      let totalAmount = booking.total_amount;
      if (!totalAmount && booking.hourly_rate && duration) {
        totalAmount = parseFloat(booking.hourly_rate) * duration;
      } else if (!totalAmount) {
        totalAmount = 50;
      }
      
      return {
        id: booking.id,
        caregiverName: booking.careprovider_name || booking.provider_name || 'Caregiver',
        serviceType: booking.category || booking.specialization || 'Care Service',
        startTime: booking.start_date || booking.booking_date,
        endTime: booking.end_date || new Date(new Date(booking.booking_date).getTime() + 2 * 60 * 60 * 1000).toISOString(),
        duration: duration,
        totalAmount: totalAmount,
        status: booking.status,
        address: booking.service_address || booking.address || 'Address not specified',
        specialRequirements: booking.special_instructions || '',
        specialInstructions: booking.special_instructions || '',
        date: (booking.start_date || booking.booking_date).split('T')[0],
        time: (() => {
          const d = new Date(booking.start_date || booking.booking_date);
          return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
        })(),
        notes: booking.special_instructions || '',
        caregiverId: booking.provider_id,
        providerId: booking.provider_id,
        canCancel: ['pending', 'confirmed'].includes(booking.status),
        canReview: booking.status === 'completed' && !booking.rating
      };
    });

    // Categorize bookings
    const upcoming = transformed.filter(booking => 
      booking.status === 'confirmed' && new Date(booking.startTime) > now
    );
    
    const pending = transformed.filter(booking => 
      booking.status === 'pending'
    );
    
    const completed = transformed.filter(booking => 
      booking.status === 'completed'
    );

    const cancelled = transformed.filter(booking => 
      booking.status === 'cancelled'
    );

    return { upcoming, pending, completed, cancelled };
  };

  // Get demo bookings fallback
  const getMockBookings = () => {
    const storedBookings = JSON.parse(localStorage.getItem('careSeekerBookings') || '[]');
    
    const now = new Date();
    
    // Categorize bookings properly
    const upcoming = storedBookings.filter(booking => 
      booking.status === 'confirmed' && new Date(booking.startTime) > now
    );
    
    const pending = storedBookings.filter(booking => 
      booking.status === 'pending'
    );
    
    const completed = storedBookings.filter(booking => 
      booking.status === 'completed'
    );
    
    const cancelled = storedBookings.filter(booking => 
      booking.status === 'cancelled'
    );

    return { upcoming, pending, completed, cancelled };
  };

  const fetchBookings = useCallback(async () => {
    if (!user) return;
    
    try {
      setLoading(true);
      
      // Try to get bookings from API first
      try {
        const response = await apiService.getSeekerBookings();
        if (response && Array.isArray(response)) {
          const categorizedBookings = transformBackendBookings(response);
          setBookings(categorizedBookings);
          setError('');
        }
      } catch (apiError) {
        console.log("Backend unavailable, using demo mode");
        // Fallback to localStorage
        const mockBookings = getMockBookings();
        setBookings(mockBookings);
      }
    } catch (err) {
      console.error("Error fetching bookings:", err);
      setError('Failed to load bookings. Please try again later.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchBookings();
    
    // Listen for storage changes to get real-time updates
    const handleStorageChange = () => {
      // Use a debounced version of fetchBookings to prevent rapid re-renders
      if (window.bookingUpdateTimeout) {
        clearTimeout(window.bookingUpdateTimeout);
      }
      window.bookingUpdateTimeout = setTimeout(() => {
        fetchBookings();
      }, 300); // 300ms debounce
    };
    
    window.addEventListener('storage', handleStorageChange);
    
    // Set up interval to check for updates with debounce to prevent screen flickering
    const interval = setInterval(() => {
      if (!document.hidden) { // Only update when tab is visible
        fetchBookings();
      }
    }, 5000); // Increased interval to reduce flickering
    
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      clearInterval(interval);
      if (window.bookingUpdateTimeout) {
        clearTimeout(window.bookingUpdateTimeout);
      }
    };
  }, [fetchBookings]);
  
  // Ensure caregiver names are displayed properly
  useEffect(() => {
    const categories = ['upcoming', 'pending', 'completed', 'cancelled'];
    let hasChanges = false;
    
    const updatedBookings = {...bookings};
    
    categories.forEach(category => {
      if (updatedBookings[category].length > 0) {
        updatedBookings[category] = updatedBookings[category].map(booking => {
          if (!booking.caregiverName && booking.providerName) {
            hasChanges = true;
            return {...booking, caregiverName: booking.providerName};
          }
          return booking;
        });
      }
    });
    
    if (hasChanges) {
      setBookings(updatedBookings);
    }
  }, [bookings]);

  // This duplicate fetchBookings function has been removed as it's redundant with the useCallback version above

  const handleViewDetails = (booking) => {
    // Convert time to HH:mm format (24-hour)
    let timeValue = '';
    if (booking.startTime) {
      const date = new Date(booking.startTime);
      const hours = date.getHours().toString().padStart(2, '0');
      const minutes = date.getMinutes().toString().padStart(2, '0');
      timeValue = `${hours}:${minutes}`;
    }
    
    // Format booking data for the booking form
    const formData = {
      date: booking.date || (booking.startTime ? new Date(booking.startTime).toISOString().split('T')[0] : ''),
      time: timeValue,
      duration: booking.duration?.toString() || '2',
      address: booking.address || booking.service_address || '',
      specialInstructions: booking.specialInstructions || booking.specialRequirements || booking.special_instructions || '',
      emergencyContact: booking.emergencyContact || '',
      id: booking.id,
      status: booking.status
    };
    
    navigate(`/booking/${booking.providerId || booking.caregiverId}`, { 
      state: { formData }
    });
  };

  const handleCancelBooking = async (bookingId) => {
    try {
      // Use backend API
      await apiService.cancelBooking(bookingId);
      fetchBookings();
      alert('Booking cancelled successfully!');
    } catch (error) {
      console.log('Backend unavailable, using demo mode');
      // Fallback to demo logic
      const seekerBookings = JSON.parse(localStorage.getItem('careSeekerBookings') || '[]');
      const providerBookings = JSON.parse(localStorage.getItem('careProviderBookings') || '[]');
      
      const updatedSeekerBookings = seekerBookings.map(booking =>
        booking.id === bookingId 
          ? { 
              ...booking, 
              status: 'cancelled', 
              cancelledBy: 'careseeker',
              cancellationReason: 'Changed plans',
              canCancel: false
            } 
          : booking
      );
      localStorage.setItem('careSeekerBookings', JSON.stringify(updatedSeekerBookings));
      
      const updatedProviderBookings = providerBookings.map(booking =>
        booking.id === bookingId 
          ? { 
              ...booking, 
              status: 'cancelled', 
              cancelledBy: 'careseeker',
              cancellationReason: 'Changed plans'
            } 
          : booking
      );
      localStorage.setItem('careProviderBookings', JSON.stringify(updatedProviderBookings));
      
      fetchBookings();
      window.dispatchEvent(new Event('storage'));
      alert('Booking cancelled successfully!');
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getTimeUntilBooking = (dateString) => {
    const now = new Date();
    const bookingDate = new Date(dateString);
    const diffTime = bookingDate - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Tomorrow';
    if (diffDays > 1 && diffDays < 7) return `${diffDays} days from now`;
    return formatDate(dateString);
  };

  // Refresh bookings when tab changes to show latest data
  useEffect(() => {
    fetchBookings();
  }, [activeTab]);

  // Loading state is now handled inline in the main return statement

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-white">
      <div className="flex">
        <CareSeekerSidebar />
         
        <div className="flex-1 p-6 lg:p-8" style={{ 
          transition: 'all 0.3s ease-in-out',
          willChange: 'contents',
          backfaceVisibility: 'hidden'
        }}>
          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">My Bookings</h1>
            <p className="text-gray-600 mt-2">Manage your appointments and schedules</p>
          </div>

          {error && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          {/* Demo Mode Indicator */}
          <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 px-4 py-3 rounded-lg mb-6">
            <div className="flex items-center">
              <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Integrated Mode: Using backend API with demo fallback</span>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex space-x-4 mb-6 border-b border-gray-200 overflow-x-auto">
            {[
              { key: 'upcoming', label: 'Upcoming', count: bookings.upcoming.length },
              { key: 'pending', label: 'Pending', count: bookings.pending.length },
              { key: 'completed', label: 'Completed', count: bookings.completed.length },
              { key: 'cancelled', label: 'Cancelled', count: bookings.cancelled.length }
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`pb-4 px-4 font-medium transition-colors whitespace-nowrap ${
                  activeTab === tab.key
                    ? 'text-blue-600 border-b-2 border-blue-600'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          {/* Bookings List */}
          <div className="space-y-6">
            {MemoizedBookingsList.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-10 h-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">No {activeTab} bookings</h3>
                <p className="text-gray-600">You don't have any {activeTab} bookings at the moment.</p>
                {activeTab === 'upcoming' && (
                  <button 
                    onClick={() => navigate('/search')}
                    className="mt-4 bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    Find Caregivers
                  </button>
                )}
              </div>
            ) : (
              MemoizedBookingsList.map((booking) => (
                <div key={booking.id} 
                  className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200 hover:shadow-md transition-shadow"
                  style={{ 
                    transform: 'translateZ(0)',  /* Force GPU acceleration */
                    transition: 'opacity 0.2s ease-in-out',
                    opacity: 1
                  }}
                >
                  <div className="flex flex-col lg:flex-row justify-between items-start gap-6">
                    <div className="flex-1">
                      <div className="flex items-center space-x-4 mb-4">
                        <div className="w-12 h-12 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center text-white font-bold">
                          {(booking.caregiverName || booking.providerName)?.substring(0, 2).toUpperCase() || 'CG'}
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900">{booking.caregiverName || booking.providerName || 'Caregiver'}</h3>
                          <p className="text-gray-600 capitalize">{booking.serviceType?.toLowerCase() || 'care service'}</p>
                          {booking.cancelledBy && (
                            <p className="text-sm text-red-600">
                              Cancelled by: {booking.cancelledBy === 'careprovider' ? 'Caregiver' : 'You'}
                            </p>
                          )}
                          {booking.cancellationReason && (
                            <p className="text-sm text-gray-600">Reason: {booking.cancellationReason}</p>
                          )}
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                        <div>
                          <p className="text-sm text-gray-500">Date & Time</p>
                          <p className="font-medium">{getTimeUntilBooking(booking.startTime)}</p>
                          <p className="text-sm text-gray-600">{formatDate(booking.startTime)}</p>
                        </div>
                        <div>
                          <p className="text-sm text-gray-500">Duration & Amount</p>
                          <p className="font-medium">{booking.duration} hours • ${booking.totalAmount}</p>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-gray-500">Address</p>
                          <p className="text-sm text-gray-600">{booking.address || 'Address not specified'}</p>
                        </div>
                        {(booking.specialRequirements || booking.specialInstructions) && (
                          <div>
                            <p className="text-sm text-gray-500">Special Instructions</p>
                            <p className="text-sm text-gray-600">{booking.specialRequirements || booking.specialInstructions}</p>
                          </div>
                        )}
                      </div>

                      {/* Rating for completed bookings */}
                      {activeTab === 'completed' && booking.rating && (
                        <div className="mt-4">
                          <div className="flex items-center space-x-2 mb-2">
                            <div className="flex">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <svg 
                                  key={star} 
                                  className={`w-4 h-4 ${star <= booking.rating ? 'text-yellow-400' : 'text-gray-300'}`} 
                                  fill="currentColor" 
                                  viewBox="0 0 20 20"
                                >
                                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
                                </svg>
                              ))}
                            </div>
                            <span className="text-sm text-gray-600">Your rating: {booking.rating}/5</span>
                          </div>
                          {booking.review && (
                            <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded-lg">
                              "{booking.review}"
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                    
                    <div className="flex flex-col items-end space-y-3 w-full lg:w-auto">
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                        booking.status === 'confirmed' ? 'bg-green-100 text-green-800' :
                        booking.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                        booking.status === 'completed' ? 'bg-blue-100 text-blue-800' :
                        booking.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                        'bg-gray-100 text-gray-800'
                      } capitalize`}>
                        {booking.status}
                      </span>
                      
                      <div className="flex flex-col space-y-2 w-full lg:w-auto">
                        <button 
                          onClick={() => {
                            const caregiverId = booking.providerId || booking.caregiverId || booking.provider_id;
                            console.log('Navigating to caregiver:', caregiverId, 'from booking:', booking);
                            if (caregiverId) {
                              navigate(`/caregivers/${caregiverId}`);
                            } else {
                              alert('Caregiver information not available');
                            }
                          }}
                          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700 transition-colors w-full lg:w-auto"
                        >
                          View Caregiver
                        </button>
                        
                        <button 
                          onClick={() => {
                            console.log('View details for booking:', booking);
                            const caregiverId = booking.providerId || booking.caregiverId || booking.provider_id;
                            if (caregiverId) {
                              navigate(`/booking/${caregiverId}`, { state: booking });
                            } else {
                              alert('Booking details not available');
                            }
                          }}
                          className="bg-gray-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-gray-700 transition-colors w-full lg:w-auto"
                        >
                          View Details
                        </button>
                        
                        {/* REMOVED: Contact Now button - redundant with View Caregiver */}
                        
                        {/* Cancel button - Only for pending and upcoming bookings */}
                        {(activeTab === 'pending' || activeTab === 'upcoming') && booking.canCancel !== false && (
                          <button 
                            onClick={() => handleCancelBooking(booking.id)}
                            className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-red-700 transition-colors w-full lg:w-auto"
                          >
                            Cancel Booking
                          </button>
                        )}
                        
                        {/* Leave Review button - Only for completed bookings without review */}
                        {activeTab === 'completed' && booking.canReview && !booking.rating && (
                          <button 
                            onClick={() => navigate('/careseeker/review', { state: { booking } })}
                            className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-700 transition-colors w-full lg:w-auto"
                          >
                            Leave Review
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

export default CareSeekerBookings;