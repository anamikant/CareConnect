import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import CaregiverCard from './CaregiverCard';
import { assets } from '../assets/assets';
import apiService from '../services/api';

const SearchCaregivers = () => {
  const navigate = useNavigate();
  const { user } = useAppContext();
  
  const [filters, setFilters] = useState({
    careType: '',
    specialization: '',
    location: '',
    maxRate: ''
  });

  const [caregivers, setCaregivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Fetch caregivers from API
  useEffect(() => {
    const fetchCaregivers = async () => {
      try {
        setLoading(true);
        setError(null);
        
        // Fetch caregivers from backend
        const caregiversData = await apiService.getCaregivers();
        console.log('SearchCaregivers: Backend caregivers data:', caregiversData);
        
        if (caregiversData && caregiversData.length > 0) {
          // Transform backend data to frontend format
          const transformedCaregivers = caregiversData.map(caregiver => ({
            id: caregiver.id,
            name: caregiver.name,
            careType: caregiver.category || 'General Care',
            specialization: caregiver.specialization || 'Care Specialist',
            rate: caregiver.hourly_rate || 25,
            rating: 4.8, // Default rating since not in backend
            reviews: 24, // Default reviews since not in backend
            experience: caregiver.experience_years ? `${caregiver.experience_years} years experience` : '5 years experience',
            location: caregiver.address ? caregiver.address.split(',')[0] : 'Boston, MA',
            availability: caregiver.available_at || 'Full-time',
            verified: caregiver.is_verified || false,
            image: caregiver.image || null,
            description: caregiver.description || 'Experienced caregiver providing quality care services.',
            hourly_rate: caregiver.hourly_rate || 25,
            experience_years: caregiver.experience_years || 5
          }));
          setCaregivers(transformedCaregivers);
        } else {
          console.log('No caregivers found in backend, using fallback data');
          // Fallback to demo data if no backend data
          setCaregivers([
            {
              id: 'caregiver1',
              name: "Sarah Johnson",
              careType: "Childcare",
              specialization: "Infant Care Specialist",
              rate: 18,
              rating: 4.8,
              reviews: 42,
              experience: "5 years experience",
              location: "Downtown, NY",
              availability: "Full-time",
              image: assets.profile_icon,
              verified: true
            },
            {
              id: 'caregiver2',
              name: "Maria Garcia",
              careType: "Elderly Care", 
              specialization: "Senior Companion",
              rate: 22,
              rating: 4.9,
              reviews: 56,
              experience: "8 years experience",
              location: "North District, CHI",
              availability: "Part-time",
              image: assets.profile_icon,
              verified: true
            }
          ]);
        }
      } catch (apiError) {
        console.error('Error fetching caregivers:', apiError);
        setError('Failed to load caregivers');
        // Fallback to demo data on error
        setCaregivers([
          {
            id: 'caregiver1',
            name: "Sarah Johnson",
            careType: "Childcare",
            specialization: "Infant Care Specialist",
            rate: 18,
            rating: 4.8,
            reviews: 42,
            experience: "5 years experience",
            location: "Downtown, NY",
            availability: "Full-time",
            image: assets.profile_icon,
            verified: true
          },
          {
            id: 'caregiver2',
            name: "Maria Garcia",
            careType: "Elderly Care", 
            specialization: "Senior Companion",
            rate: 22,
            rating: 4.9,
            reviews: 56,
            experience: "8 years experience",
            location: "North District, CHI",
            availability: "Part-time",
            image: assets.profile_icon,
            verified: true
          }
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchCaregivers();
  }, []);

  const specializationOptions = {
    'Childcare': ['Infant Care Specialist', 'Toddler Care Expert', 'After School Care', 'Special Needs'],
    'Elderly Care': ['Senior Companion', 'Dementia Care Specialist', 'Mobility Assistance', 'Medical Care'],
    '': []
  };

  const filteredCaregivers = useMemo(() => {
    console.log('Filtering with:', filters);
    console.log('Total caregivers:', caregivers.length);
    
    const hasActiveFilters = filters.careType || filters.specialization || filters.location || filters.maxRate;
    if (!hasActiveFilters) {
      console.log('No active filters, showing all caregivers');
      return caregivers;
    }

    const filtered = caregivers.filter(caregiver => {
      const matchesCareType = !filters.careType || 
        caregiver.careType?.toLowerCase() === filters.careType?.toLowerCase();
      const matchesSpecialization = !filters.specialization || 
        caregiver.specialization?.toLowerCase() === filters.specialization?.toLowerCase();
      const matchesLocation = !filters.location || 
        caregiver.location?.toLowerCase().includes(filters.location.toLowerCase());
      const matchesRate = !filters.maxRate || 
        (caregiver.rate && caregiver.rate <= parseInt(filters.maxRate));
      
      const matches = matchesCareType && matchesSpecialization && matchesLocation && matchesRate;
      
      if (!matches) {
        console.log(`Filtered out ${caregiver.name}:`, {
          careType: matchesCareType,
          specialization: matchesSpecialization,
          location: matchesLocation,
          rate: matchesRate
        });
      }
      
      return matches;
    });
    
    console.log('Filtered caregivers:', filtered.length);
    return filtered;
  }, [filters, caregivers]);

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({
      ...prev,
      [key]: value,
      ...(key === 'careType' && { specialization: '' })
    }));
  };

  const clearFilters = () => {
    setFilters({
      careType: '',
      specialization: '',
      location: '',
      maxRate: ''
    });
  };

  // Loading state
  if (loading) {
    return (
      <section id="search-caregivers" className="py-20 bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 min-h-screen">
        <div className="container mx-auto px-6">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto mb-4"></div>
            <p className="text-white text-lg">Loading caregivers...</p>
          </div>
        </div>
      </section>
    );
  }

  // Non-user view
  if (!user) {
    return (
      <section id="search-caregivers" className="py-20 bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800">
        <div className="container mx-auto px-6">
          <div className="text-center max-w-4xl mx-auto">
            <h2 className="text-5xl font-bold text-white mb-6">
              Meet Our Caregivers
            </h2>
            <p className="text-xl text-blue-200 mb-12">
              Browse through our verified caregivers and find the perfect match
            </p>

            {/* Premium Preview Cards */}
            {caregivers.length > 0 ? (
              <div className="grid md:grid-cols-2 gap-8 mb-12">
                {caregivers.slice(0, 2).map(caregiver => (
                  <CaregiverCard key={caregiver.id} caregiver={caregiver} />
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <p className="text-blue-200 text-lg">No caregivers available at the moment.</p>
              </div>
            )}
            
            <button
              onClick={() => navigate('/login', { state: { from: '/caregivers' } })}
              className="bg-white text-blue-900 hover:bg-blue-50 px-12 py-4 rounded-full font-bold text-lg transition-all duration-300 transform hover:scale-105 shadow-xl"
            >
              Login to View All Profiles
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Logged-in user view
  return (
    <section id="search-caregivers" className="py-20 bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 min-h-screen">
      <div className="container mx-auto px-6">
        <div className="text-center mb-12">
          <h2 className="text-5xl font-bold text-white mb-4">
            Find Your Perfect Caregiver
          </h2>
          <p className="text-xl text-blue-200">
            Use filters to narrow down your search
          </p>
        </div>

        {/* Premium Filter Section */}
        <div className="bg-white/10 backdrop-blur-sm rounded-2xl shadow-xl p-8 mb-12 max-w-4xl mx-auto border border-white/20">
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
            {/* Care Type */}
            <div>
              <label className="block text-sm font-semibold text-blue-200 mb-2">Care Type</label>
              <select 
                value={filters.careType}
                onChange={(e) => handleFilterChange('careType', e.target.value)}
                className="w-full border border-white/30 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white/10 text-white"
              >
                <option value="" className="text-gray-700">Select Type</option>
                <option value="Child Care" className="text-gray-700">Child Care</option>
                <option value="Elderly Care" className="text-gray-700">Elderly Care</option>
                <option value="General Care" className="text-gray-700">General Care</option>
              </select>
            </div>

            {/* Specialization */}
            <div>
              <label className="block text-sm font-semibold text-blue-200 mb-2">Specialization</label>
              <select 
                value={filters.specialization}
                onChange={(e) => handleFilterChange('specialization', e.target.value)}
                disabled={!filters.careType}
                className="w-full border border-white/30 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white/10 text-white disabled:bg-white/5"
              >
                <option value="" className="text-gray-700">All Specialties</option>
                {specializationOptions[filters.careType]?.map(option => (
                  <option key={option} value={option} className="text-gray-700">{option}</option>
                ))}
              </select>
            </div>

            {/* Location */}
            <div>
              <label className="block text-sm font-semibold text-blue-200 mb-2">Location</label>
              <input 
                type="text"
                placeholder="City or area..."
                value={filters.location}
                onChange={(e) => handleFilterChange('location', e.target.value)}
                className="w-full border border-white/30 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white/10 text-white placeholder-blue-200"
              />
            </div>

            {/* Max Rate */}
            <div>
              <label className="block text-sm font-semibold text-blue-200 mb-2">Max Rate</label>
              <input 
                type="number"
                placeholder="$ per hour"
                value={filters.maxRate}
                onChange={(e) => handleFilterChange('maxRate', e.target.value)}
                className="w-full border border-white/30 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white/10 text-white placeholder-blue-200"
              />
            </div>
          </div>

          <div className="flex gap-4 justify-center">
            <button 
              onClick={clearFilters}
              className="px-6 py-2 border border-white/30 text-white rounded-xl hover:bg-white/10 transition-colors"
            >
              Clear Filters
            </button>
          </div>
        </div>

        {/* Results Section */}
        <div className="max-w-7xl mx-auto">
          <div className="flex justify-between items-center mb-8">
            <h3 className="text-2xl font-bold text-white">
              {filteredCaregivers.length > 0 
                ? `Found ${filteredCaregivers.length} caregivers` 
                : 'Browse our caregivers'
              }
            </h3>
            {error && (
              <div className="text-yellow-300 text-sm">
                ⚠️ {error} - Showing fallback data
              </div>
            )}
          </div>

          {filteredCaregivers.length > 0 ? (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-8">
              {filteredCaregivers.map(caregiver => (
                <CaregiverCard key={caregiver.id} caregiver={caregiver} />
              ))}
            </div>
          ) : (
            <div className="text-center py-20">
              <h3 className="text-3xl font-bold text-white mb-4">
                No caregivers match your current filters
              </h3>
              <p className="text-blue-200 text-lg">
                Adjust your filters to see more results
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default SearchCaregivers;