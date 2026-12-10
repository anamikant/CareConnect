import React, { useState, useEffect } from 'react';
import CareProviderSidebar from '../../components/careprovider/CareProviderSidebar';
import { useAppContext } from '../../context/AppContext';
import apiService from '../../services/api';

const Reviews = () => {
  const [reviews, setReviews] = useState([]);
  const [stats, setStats] = useState({
    averageRating: 0,
    totalReviews: 0,
    ratingBreakdown: {5: 0, 4: 0, 3: 0, 2: 0, 1: 0}
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { user } = useAppContext();

  // Transform backend reviews to frontend format
  const transformBackendReviews = (backendReviews) => {
    return backendReviews.map(review => ({
      id: review.id,
      bookingId: review.booking_id,
      client: { name: review.seeker_name || 'Client' },
      caregiverId: review.resource_id,
      serviceType: 'Care Service',
      rating: review.rating,
      comment: review.comment || 'No comment provided',
      createdAt: review.created_at,
      recommend: review.rating >= 4
    }));
  };

  // Get demo reviews fallback
  const getDemoReviews = () => {
    const storedReviews = JSON.parse(localStorage.getItem('caregiverReviews') || '[]');
    const storedBookings = JSON.parse(localStorage.getItem('careProviderBookings') || '[]');
    const bookingsWithRatings = storedBookings.filter(booking => 
      booking.status === 'completed' && booking.rating
    );

    let allReviews = [...storedReviews];
    
    bookingsWithRatings.forEach(booking => {
      if (!allReviews.find(r => r.bookingId === booking.id)) {
        allReviews.push({
          id: `booking-${booking.id}`,
          bookingId: booking.id,
          client: { name: booking.clientName || 'Client' },
          caregiverId: booking.caregiverId,
          caregiverName: booking.caregiverName,
          serviceType: booking.serviceType,
          rating: booking.rating,
          comment: booking.review || 'No comment provided',
          createdAt: booking.startTime || new Date().toISOString(),
          recommend: true
        });
      }
    });

    const caregiverReviews = allReviews;

    const totalReviews = caregiverReviews.length;
    const averageRating = totalReviews > 0 
      ? caregiverReviews.reduce((sum, review) => sum + review.rating, 0) / totalReviews
      : 4.8;

    const ratingBreakdown = {5: 0, 4: 0, 3: 0, 2: 0, 1: 0};
    caregiverReviews.forEach(review => {
      if (review.rating >= 1 && review.rating <= 5) {
        ratingBreakdown[review.rating]++;
      }
    });

    if (caregiverReviews.length === 0) {
      const demoReviews = [
        {
          id: 1,
          bookingId: 'demo-1',
          client: { name: 'Emily Johnson' },
          caregiverId: user?.id,
          caregiverName: user?.name || 'Maria Caregiver',
          serviceType: 'Elderly Care',
          rating: 5,
          comment: 'Maria was absolutely wonderful with my elderly mother. She was patient, professional, and went above and beyond her duties.',
          createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
          recommend: true
        },
        {
          id: 2,
          bookingId: 'demo-2',
          client: { name: 'Robert Chen' },
          caregiverId: user?.id,
          caregiverName: user?.name || 'Maria Caregiver',
          serviceType: 'Child Care',
          rating: 4,
          comment: 'Great with kids! My children really enjoyed their time. Very reliable and professional.',
          createdAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
          recommend: true
        }
      ];
      
      localStorage.setItem('caregiverReviews', JSON.stringify([...storedReviews, ...demoReviews]));
      return {
        reviews: demoReviews,
        stats: {
          averageRating: 4.5,
          totalReviews: 2,
          ratingBreakdown: {5: 1, 4: 1, 3: 0, 2: 0, 1: 0}
        }
      };
    }

    return {
      reviews: caregiverReviews,
      stats: {
        averageRating,
        totalReviews,
        ratingBreakdown
      }
    };
  };

  useEffect(() => {
    fetchReviews();
    
    const handleStorageChange = () => {
      fetchReviews();
    };
    
    const handleReviewUpdate = () => {
      console.log('✅ Review update detected, refreshing...');
      fetchReviews();
    };
    
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('reviewUpdated', handleReviewUpdate);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('reviewUpdated', handleReviewUpdate);
    };
  }, []);

  const fetchReviews = async () => {
    try {
      setLoading(true);
      setError('');
      
      try {
        // Get caregiver ID - for providers, need to fetch from careproviders table
        let caregiverId = user?.id;
        
        // If user is a provider, get their caregiver profile ID
        if (user?.role === 'provider' || user?.frontendRole === 'careprovider') {
          const caregivers = await apiService.getCaregivers();
          const myCaregiver = caregivers.find(c => c.provider_user_id === user.id || c.created_by === user.id);
          caregiverId = myCaregiver?.id || user?.id;
        }
        
        const [reviewsResponse, statsResponse] = await Promise.all([
          apiService.getReviews(caregiverId),
          apiService.getAverageRating(caregiverId)
        ]);

        const transformedReviews = transformBackendReviews(reviewsResponse);
        setReviews(transformedReviews);
        
        const ratingBreakdown = {5: 0, 4: 0, 3: 0, 2: 0, 1: 0};
        transformedReviews.forEach(review => {
          if (review.rating >= 1 && review.rating <= 5) {
            ratingBreakdown[review.rating]++;
          }
        });

        setStats({
          averageRating: statsResponse.averageRating || 0,
          totalReviews: transformedReviews.length,
          ratingBreakdown
        });

      } catch (apiError) {
        console.log('Backend unavailable, using demo mode');
        const demoData = getDemoReviews();
        setReviews(demoData.reviews);
        setStats(demoData.stats);
      }
    } catch (err) {
      setError('Failed to load reviews');
      console.error('Error fetching reviews:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString) => {
    const now = new Date();
    const reviewDate = new Date(dateString);
    const diffTime = now - reviewDate;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    
    return reviewDate.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  const StarRating = ({ rating, size = 'sm' }) => {
    const sizeClasses = {
      sm: 'w-4 h-4',
      md: 'w-5 h-5',
      lg: 'w-6 h-6'
    };
    
    return (
      <div className="flex items-center space-x-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <svg 
            key={star} 
            className={`${sizeClasses[size]} ${star <= rating ? 'text-yellow-400' : 'text-gray-300'}`} 
            fill="currentColor" 
            viewBox="0 0 20 20"
          >
            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
          </svg>
        ))}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-white">
        <div className="flex">
          <CareProviderSidebar />
          <div className="flex-1 p-6 lg:p-8 flex items-center justify-center">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="mt-4 text-gray-600">Loading reviews...</p>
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
            <h1 className="text-3xl font-bold text-gray-900">Reviews & Ratings</h1>
            <p className="text-gray-600 mt-2">What clients say about your service</p>
          </div>

          {error && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg">
              {error}
              <button 
                onClick={fetchReviews}
                className="ml-4 text-red-700 underline hover:text-red-800"
              >
                Try Again
              </button>
            </div>
          )}

          <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 px-4 py-3 rounded-lg mb-6">
            <div className="flex items-center">
              <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Integrated Mode: Using backend API with demo fallback</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            <div className="lg:col-span-1">
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200 sticky top-6">
                <div className="text-center mb-6">
                  <div className="text-5xl font-bold text-gray-900 mb-2">
                    {stats.averageRating > 0 ? stats.averageRating.toFixed(1) : '0.0'}
                  </div>
                  <StarRating rating={Math.round(stats.averageRating)} size="md" />
                  <p className="text-gray-600 mt-2">{stats.totalReviews} reviews</p>
                </div>

                <div className="space-y-3">
                  <h4 className="font-semibold text-gray-900 text-sm uppercase tracking-wide">
                    Rating Breakdown
                  </h4>
                  {[5, 4, 3, 2, 1].map((rating) => {
                    const percentage = stats.totalReviews > 0 
                      ? (stats.ratingBreakdown[rating] / stats.totalReviews) * 100 
                      : 0;
                    
                    return (
                      <div key={rating} className="flex items-center space-x-3">
                        <div className="flex items-center space-x-1 w-12">
                          <span className="text-sm text-gray-600">{rating}</span>
                          <svg className="w-4 h-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
                          </svg>
                        </div>
                        <div className="flex-1 bg-gray-200 rounded-full h-2">
                          <div 
                            className="bg-yellow-400 h-2 rounded-full transition-all duration-300" 
                            style={{ width: `${percentage}%` }}
                          ></div>
                        </div>
                        <span className="text-sm text-gray-600 w-8 text-right">
                          ({stats.ratingBreakdown[rating]})
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-6 pt-6 border-t border-gray-200">
                  <div className="grid grid-cols-2 gap-4 text-center">
                    <div>
                      <div className="text-2xl font-bold text-gray-900">{stats.totalReviews}</div>
                      <div className="text-xs text-gray-600 uppercase tracking-wide">Total Reviews</div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-green-600">
                        {stats.totalReviews > 0 
                          ? Math.round((stats.ratingBreakdown[4] + stats.ratingBreakdown[5]) / stats.totalReviews * 100)
                          : 0
                        }%
                      </div>
                      <div className="text-xs text-gray-600 uppercase tracking-wide">Positive</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-3">
              {reviews.length === 0 ? (
                <div className="bg-white rounded-2xl p-12 text-center shadow-sm border border-gray-200">
                  <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg className="w-10 h-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                    </svg>
                  </div>
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No reviews yet</h3>
                  <p className="text-gray-600 mb-4">You haven't received any reviews from clients yet.</p>
                  <p className="text-sm text-gray-500">Reviews will appear here after clients rate your services.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {reviews.map((review) => (
                    <div key={review.id} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200 hover:shadow-md transition-shadow">
                      <div className="flex justify-between items-start mb-4">
                        <div className="flex items-center space-x-3">
                          <div className="w-12 h-12 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center text-white font-bold">
                            {review.client?.name?.split(' ').map(n => n[0]).join('') || 'CC'}
                          </div>
                          <div>
                            <h3 className="font-semibold text-gray-900">{review.client?.name || 'Anonymous Client'}</h3>
                            <p className="text-sm text-gray-600 capitalize">
                              {review.serviceType?.toLowerCase() || 'Care Service'}
                            </p>
                            {review.bookingId && (
                              <p className="text-xs text-gray-500">Booking #{review.bookingId}</p>
                            )}
                          </div>
                        </div>
                        <span className="text-sm text-gray-500">{formatDate(review.createdAt)}</span>
                      </div>
                      
                      <div className="flex items-center space-x-4 mb-3">
                        <StarRating rating={review.rating} size="md" />
                        <span className="text-sm font-medium text-gray-700">
                          {review.rating}.0 out of 5
                        </span>
                      </div>
                      
                      <p className="text-gray-700 leading-relaxed">{review.comment}</p>
                      
                      {review.recommend && (
                        <div className="mt-3 flex items-center space-x-2 text-sm text-green-600">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905a3.61 3.61 0 01-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" />
                          </svg>
                          <span>Recommends this caregiver</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Reviews;